import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Video,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RotateCcw,
  Upload,
  X,
  Clock
} from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { storage } from '../../lib/firebase';

interface VideoCaptureModalProps {
  isOpen: boolean;
  orderId: string;
  step: 'arrival' | 'completion';
  onClose: () => void;
  onUploaded: (videoUrl: string) => Promise<void> | void;
}

const REQUIRED_DURATION_SEC = 10;

export const VideoCaptureModal: React.FC<VideoCaptureModalProps> = ({
  isOpen,
  orderId,
  step,
  onClose,
  onUploaded
}) => {
  const liveVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [cameraState, setCameraState] = useState<'initializing' | 'ready' | 'recording' | 'recorded' | 'error'>(
    'initializing'
  );
  const [secondsLeft, setSecondsLeft] = useState<number>(REQUIRED_DURATION_SEC);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [recordedUrl, setRecordedUrl] = useState<string | null>(null);
  const [recordedMime, setRecordedMime] = useState<string>('video/webm');
  const [uploading, setUploading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopCamera = () => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (recorderRef.current && recorderRef.current.state === 'recording') {
      try {
        recorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  };

  const initCamera = async () => {
    stopCamera();
    setCameraState('initializing');
    setErrorMsg(null);
    setSecondsLeft(REQUIRED_DURATION_SEC);
    if (recordedUrl) {
      URL.revokeObjectURL(recordedUrl);
      setRecordedUrl(null);
    }
    setRecordedBlob(null);

    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setErrorMsg('Votre navigateur ne supporte pas l’accès direct à la caméra.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 480 } },
          audio: true
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false
        });
      }

      streamRef.current = stream;
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        await liveVideoRef.current.play().catch(() => {});
      }
      setCameraState('ready');
    } catch (err: any) {
      setCameraState('error');
      setErrorMsg(
        err?.name === 'NotAllowedError'
          ? 'Accès caméra refusé. Autorisez la caméra dans votre navigateur puis réessayez.'
          : 'Aucune caméra détectée ou caméra occupée par une autre application.'
      );
    }
  };

  useEffect(() => {
    if (isOpen) {
      initCamera();
    } else {
      stopCamera();
    }
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (recordedUrl) URL.revokeObjectURL(recordedUrl);
    };
  }, [recordedUrl]);

  if (!isOpen) return null;

  const handleStartRecording = () => {
    if (!streamRef.current) {
      setErrorMsg('Flux caméra indisponible.');
      return;
    }

    setErrorMsg(null);
    chunksRef.current = [];

    const mimeCandidates = [
      'video/webm;codecs=vp8,opus',
      'video/webm;codecs=vp9,opus',
      'video/webm',
      'video/mp4'
    ];
    const selectedMime = mimeCandidates.find(
      (m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)
    );

    try {
      const recorder = new MediaRecorder(streamRef.current, {
        ...(selectedMime ? { mimeType: selectedMime } : {}),
        videoBitsPerSecond: 600000
      });
      recorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunksRef.current.push(e.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || selectedMime || 'video/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        if (blob.size < 100) {
          setCameraState('ready');
          setErrorMsg('Enregistrement vidéo vide. Veuillez filmer 10 secondes complètes.');
          return;
        }
        const url = URL.createObjectURL(blob);
        setRecordedBlob(blob);
        setRecordedMime(finalMime);
        setRecordedUrl(url);
        setCameraState('recorded');
      };

      recorder.start(250);
      setCameraState('recording');
      setSecondsLeft(REQUIRED_DURATION_SEC);

      let remaining = REQUIRED_DURATION_SEC;
      timerRef.current = window.setInterval(() => {
        remaining -= 1;
        setSecondsLeft(Math.max(0, remaining));
        if (remaining <= 0) {
          if (timerRef.current) {
            window.clearInterval(timerRef.current);
            timerRef.current = null;
          }
          if (recorderRef.current && recorderRef.current.state === 'recording') {
            recorderRef.current.stop();
          }
        }
      }, 1000);
    } catch (err: any) {
      setCameraState('error');
      setErrorMsg(err?.message || 'Impossible de démarrer l’enregistrement vidéo.');
    }
  };

  const handleUploadAndProceed = async () => {
    if (!recordedBlob) return;
    setUploading(true);
    setErrorMsg(null);
    try {
      const safeOrderId = orderId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
      if (!safeOrderId) {
        throw new Error('Identifiant de réservation invalide pour le stockage vidéo.');
      }

      const fileName = step === 'arrival' ? 'arrival.webm' : 'completion.webm';
      const storageRef = ref(storage, `videos/${safeOrderId}/${fileName}`);

      await uploadBytes(storageRef, recordedBlob, {
        contentType: recordedMime || 'video/webm'
      });

      const downloadUrl = await getDownloadURL(storageRef);
      if (!downloadUrl) {
        throw new Error('Impossible de récupérer le lien public de la vidéo.');
      }

      stopCamera();
      await onUploaded(downloadUrl);
    } catch (err: any) {
      const code = err?.code || '';
      if (code === 'storage/unauthorized') {
        setErrorMsg(
          'Accès refusé à Firebase Storage. Vérifiez que les règles Storage autorisent l’écriture dans videos/{bookingId}/.'
        );
      } else if (code === 'storage/quota-exceeded') {
        setErrorMsg('Quota Firebase Storage dépassé.');
      } else {
        setErrorMsg(err?.message || 'Impossible d’envoyer la vidéo vers Firebase Storage.');
      }
    } finally {
      setUploading(false);
    }
  };

  const title =
    step === 'arrival'
      ? 'Preuve initiale obligatoire (10s)'
      : 'Vidéo de fin envoyée au client (10s)';
  const subtitle =
    step === 'arrival'
      ? 'Filmez clairement le véhicule ou le logement pendant 10 secondes avant de démarrer l’intervention.'
      : 'Filmez le résultat final pendant 10 secondes pour l’envoyer au client et débloquer la clôture.';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-fadeIn">
      <div className="relative w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200 flex items-center gap-1.5">
              <Video className="w-3.5 h-3.5" />
              <span>Validation Caméra · {orderId}</span>
            </p>
            <h3 className="text-lg font-extrabold mt-0.5">{title}</h3>
          </div>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            disabled={uploading}
            aria-label="Fermer"
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          <p className="text-xs text-slate-600 leading-relaxed">{subtitle}</p>

          {/* Video Viewport */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-950 aspect-video flex items-center justify-center border border-slate-200">
            {cameraState === 'recorded' && recordedUrl ? (
              <video
                src={recordedUrl}
                controls
                playsInline
                className="w-full h-full object-cover"
              />
            ) : (
              <video
                ref={liveVideoRef}
                autoPlay
                muted
                playsInline
                className="w-full h-full object-cover"
              />
            )}

            {cameraState === 'initializing' && (
              <div className="absolute inset-0 bg-slate-950/80 text-white flex flex-col items-center justify-center gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-emerald-400" />
                <span className="text-xs font-semibold">Ouverture de la caméra…</span>
              </div>
            )}

            {cameraState === 'recording' && (
              <div className="absolute top-3 inset-x-3 flex items-center justify-between">
                <span className="px-3 py-1 rounded-full bg-rose-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md">
                  <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                  <span>ENREGISTREMENT</span>
                </span>
                <span className="px-3 py-1 rounded-full bg-slate-900/85 text-white font-mono text-sm font-extrabold tabular-nums">
                  {secondsLeft}s / {REQUIRED_DURATION_SEC}s
                </span>
              </div>
            )}

            {cameraState === 'recorded' && (
              <div className="absolute top-3 left-3 px-3 py-1 rounded-full bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shadow-md">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Vidéo de 10s prête</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-medium text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action Controls */}
          <div className="space-y-2.5">
            {cameraState === 'error' && (
              <button
                type="button"
                onClick={initCamera}
                className="w-full min-h-[48px] rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Réessayer l’accès caméra</span>
              </button>
            )}

            {cameraState === 'ready' && (
              <button
                type="button"
                onClick={handleStartRecording}
                className="w-full min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Video className="w-4 h-4" />
                <span>Démarrer la capture obligatoire (10 secondes)</span>
              </button>
            )}

            {cameraState === 'recording' && (
              <div className="w-full min-h-[50px] rounded-xl bg-orange-50 border border-orange-200 text-orange-800 text-xs font-bold flex items-center justify-center gap-2 px-4">
                <Clock className="w-4 h-4 animate-spin" />
                <span>Capture en cours… Maintenez la caméra stable ({secondsLeft}s restantes)</span>
              </div>
            )}

            {cameraState === 'recorded' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={initCamera}
                  disabled={uploading}
                  className="min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Recommencer (10s)</span>
                </button>
                <button
                  type="button"
                  onClick={handleUploadAndProceed}
                  disabled={uploading}
                  className="min-h-[48px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {uploading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Envoi Firebase…</span>
                    </>
                  ) : (
                    <>
                      <Upload className="w-4 h-4" />
                      <span>
                        {step === 'arrival' ? 'Valider l’arrivée' : 'Envoyer au client'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
