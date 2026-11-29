import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Upload,
  X,
  AlertCircle,
  Image as ImageIcon
} from 'lucide-react';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '../../lib/firebase';

interface PhotoCaptureModalProps {
  isOpen: boolean;
  orderId: string;
  step: 'before' | 'after';
  initialFile?: File | null;
  onClose: () => void;
  onUploaded: (photoUrl: string) => Promise<void> | void;
}

const MAX_DIMENSION = 1024;
const JPEG_QUALITY = 0.72;

async function compressImageToJpeg(file: File): Promise<{ blob: Blob; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de lire l'image sélectionnée."));
      el.src = objectUrl;
    });

    const ratio = Math.min(1, MAX_DIMENSION / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error("Votre navigateur ne supporte pas la compression d'image.");
    }
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => {
          if (!result || result.size === 0) {
            reject(new Error('Échec de la compression JPEG.'));
            return;
          }
          resolve(result);
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    });

    const previewUrl = URL.createObjectURL(blob);
    return { blob, previewUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const PhotoCaptureModal: React.FC<PhotoCaptureModalProps> = ({
  isOpen,
  orderId,
  step,
  initialFile,
  onClose,
  onUploaded
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const processedFileRef = useRef<File | null>(null);
  const isMountedRef = useRef(true);

  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isBefore = step === 'before';
  const title = isBefore ? 'Photo AVANT le service' : 'Photo APRÈS le service';
  const subtitle = isBefore
    ? 'La photo prise est enregistrée automatiquement dès la capture pour débloquer le démarrage du service.'
    : 'La photo finale prise est enregistrée automatiquement dès la capture pour clôturer le service.';

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  const resetPreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setCompressedBlob(null);
    setSavedSuccess(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const uploadBlobToFirebase = async (blobToUpload: Blob) => {
    if (!isMountedRef.current) return;
    setUploading(true);
    setErrorMsg(null);
    setSavedSuccess(false);

    try {
      if (!auth.currentUser) {
        if (isMountedRef.current) {
          setErrorMsg('Session expirée. Veuillez vous reconnecter avant d’envoyer la photo.');
        }
        return;
      }

      const rawBookingId = typeof orderId === 'string' ? orderId.trim() : '';
      const cleanBookingId = rawBookingId.replace(/[^a-zA-Z0-9_-]/g, '_');
      if (
        !cleanBookingId ||
        cleanBookingId === 'undefined' ||
        cleanBookingId === 'null'
      ) {
        if (isMountedRef.current) {
          setErrorMsg("Identifiant de réservation invalide. Impossible d'envoyer la photo.");
        }
        return;
      }

      const fileName = isBefore ? 'before.jpg' : 'after.jpg';
      const photoRef = ref(storage, `photos/${cleanBookingId}/${fileName}`);

      await uploadBytes(photoRef, blobToUpload, {
        contentType: 'image/jpeg'
      });

      const downloadUrl = await getDownloadURL(photoRef);
      await onUploaded(downloadUrl);
      if (isMountedRef.current) {
        setSavedSuccess(true);
      }
    } catch (err: any) {
      console.error('[Firebase Storage Upload Error]', {
        code: err?.code,
        message: err?.message,
        serverResponse: err?.serverResponse
      });
      if (!isMountedRef.current) return;
      const code = String(err?.code || '');
      if (code === 'storage/unauthorized' || code === 'storage/unauthenticated') {
        setErrorMsg(
          'Accès refusé par Firebase Storage. Vérifiez votre session et les règles de sécurité Storage.'
        );
      } else if (
        code === 'storage/unknown' ||
        code === 'storage/retry-limit-exceeded' ||
        code === 'storage/canceled'
      ) {
        setErrorMsg(
          "Erreur lors de l'envoi de la photo. Vérifiez votre connexion (ou l'activation/règles Firebase Storage)."
        );
      } else {
        setErrorMsg(
          err?.message || "Erreur lors de l'envoi de la photo. Vérifiez votre connexion."
        );
      }
    } finally {
      if (isMountedRef.current) {
        setUploading(false);
      }
    }
  };

  const processAndAutoSaveFile = async (file: File) => {
    setErrorMsg(null);
    setCompressing(true);
    resetPreview();

    try {
      const { blob, previewUrl: nextPreview } = await compressImageToJpeg(file);
      if (!isMountedRef.current) {
        URL.revokeObjectURL(nextPreview);
        return;
      }
      previewUrlRef.current = nextPreview;
      setCompressedBlob(blob);
      setPreviewUrl(nextPreview);
      setCompressing(false);

      // Enregistrement automatique immédiat dès que la photo est prise
      await uploadBlobToFirebase(blob);
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setCompressing(false);
      setErrorMsg(err?.message || 'Impossible de traiter cette photo.');
    }
  };

  useEffect(() => {
    if (!isOpen) {
      processedFileRef.current = null;
      resetPreview();
      setErrorMsg(null);
      setCompressing(false);
      setUploading(false);
      return;
    }
    if (initialFile && processedFileRef.current !== initialFile) {
      processedFileRef.current = initialFile;
      void processAndAutoSaveFile(initialFile);
    }
  }, [isOpen, initialFile]);

  if (!isOpen) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    processedFileRef.current = file;
    void processAndAutoSaveFile(file);
  };

  const handleRetryUpload = () => {
    if (!compressedBlob || uploading || compressing) return;
    void uploadBlobToFirebase(compressedBlob);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white px-5 py-4 flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-mono uppercase tracking-wider text-blue-200">
              Preuve photo obligatoire · {orderId}
            </p>
            <h3 className="text-base sm:text-lg font-extrabold mt-0.5">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={uploading || compressing}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white cursor-pointer disabled:opacity-50"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-slate-600">{subtitle}</p>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-semibold text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {savedSuccess && !errorMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Photo enregistrée avec succès dans la mission !</span>
            </div>
          )}

          {/* Preview Box */}
          <div className="relative rounded-2xl overflow-hidden bg-slate-900 aspect-[4/3] flex items-center justify-center border border-slate-200">
            {compressing ? (
              <div className="text-center text-white space-y-2 p-6">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-blue-400" />
                <p className="text-xs font-bold">Préparation et compression de la photo...</p>
              </div>
            ) : previewUrl ? (
              <>
                <img
                  src={previewUrl}
                  alt={title}
                  className="w-full h-full object-cover"
                />
                {uploading && (
                  <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2 text-white p-4">
                    <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
                    <p className="text-sm font-extrabold">Enregistrement automatique...</p>
                    <p className="text-xs text-slate-200">Sauvegarde de la photo en cours</p>
                  </div>
                )}
              </>
            ) : (
              <label className="relative overflow-hidden w-full h-full flex flex-col items-center justify-center gap-3 text-slate-200 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer p-6">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploading || compressing}
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="w-16 h-16 rounded-full bg-[#0052D4] text-white flex items-center justify-center shadow-lg">
                  <Camera className="w-8 h-8" />
                </div>
                <div className="text-center">
                  <p className="text-sm font-extrabold">Ouvrir la caméra du téléphone</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Enregistrement automatique dès la prise de photo
                  </p>
                </div>
              </label>
            )}

            {previewUrl && compressedBlob && (
              <span className="absolute bottom-3 left-3 px-2.5 py-1 rounded-full bg-slate-950/80 text-white text-[11px] font-mono font-bold flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-emerald-400" />
                <span>
                  {Math.max(1, Math.round(compressedBlob.size / 1024))} Ko ·{' '}
                  {uploading ? 'Envoi...' : savedSuccess ? 'Enregistrée' : errorMsg ? 'Échec' : 'Prête'}
                </span>
              </span>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            {!previewUrl ? (
              <label
                className={`relative overflow-hidden w-full min-h-[50px] rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  compressing ? 'opacity-60 pointer-events-none' : ''
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={uploading || compressing}
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Camera className="w-5 h-5" />
                <span>Ouvrir la caméra</span>
              </label>
            ) : (
              <>
                <label
                  className={`relative overflow-hidden ${errorMsg ? 'sm:w-1/3' : 'w-full'} min-h-[50px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer ${
                    uploading || compressing ? 'opacity-50 pointer-events-none' : ''
                  }`}
                >
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploading || compressing}
                    onChange={handleFileChange}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                  />
                  <RotateCcw className="w-4 h-4" />
                  <span>Reprendre une photo</span>
                </label>

                {errorMsg && (
                  <button
                    type="button"
                    onClick={handleRetryUpload}
                    disabled={uploading || compressing}
                    className="sm:w-2/3 min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {uploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Nouvel essai...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>Réessayer l'enregistrement</span>
                      </>
                    )}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
