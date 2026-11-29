import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  Map as GoogleMap,
  AdvancedMarker,
  Pin,
  useMap,
  useMapsLibrary
} from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  Navigation,
  PhoneCall,
  MapPin,
  ShieldCheck,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Car,
  Sparkles,
  Play,
  Timer,
  ExternalLink,
  Lock,
  RotateCcw
} from 'lucide-react';
import {
  HomeUserAccount,
  ServiceOrder,
  formatDurationHMS,
  formatFCFA
} from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import {
  completeMissionAndReleaseEscrow,
  markProviderArrived,
  saveProviderAfterPhoto,
  saveProviderBeforePhoto,
  startProviderService
} from '../../lib/homeServicesDb';
import { PhotoCaptureModal } from './PhotoCaptureModal';

interface ProviderNavigationViewProps {
  mission: ServiceOrder;
  account: HomeUserAccount;
  onBack: () => void;
  onMissionCompleted: (creditedAmount: number, isPaidOnline: boolean, missionShare: number) => void;
}

interface LatLngPoint {
  lat: number;
  lng: number;
}

interface RouteOverlayProps {
  origin: LatLngPoint;
  destination: LatLngPoint;
  onRouteSummary: (summary: { distanceText: string; durationText: string } | null) => void;
}

const DEFAULT_DAKAR_CENTER: LatLngPoint = { lat: 14.7167, lng: -17.4677 };

const RouteOverlay: React.FC<RouteOverlayProps> = ({ origin, destination, onRouteSummary }) => {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  useEffect(() => {
    if (!map || !routesLib) return;

    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    let cancelled = false;

    const request = {
      origin,
      destination,
      travelMode: 'DRIVING',
      fields: ['path', 'distanceMeters', 'durationMillis', 'viewport']
    };

    (routesLib.Route as any)
      .computeRoutes(request)
      .then((response: { routes?: any[] }) => {
        if (cancelled) return;
        const primaryRoute = response?.routes?.[0];
        if (!primaryRoute) {
          onRouteSummary(null);
          return;
        }

        const newPolylines: google.maps.Polyline[] = primaryRoute.createPolylines?.() || [];
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#0052D4',
            strokeOpacity: 0.92,
            strokeWeight: 6
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport);
        }

        const km = ((primaryRoute.distanceMeters || 0) / 1000).toFixed(1);
        const mins = Math.max(1, Math.round((primaryRoute.durationMillis || 0) / 60000));
        onRouteSummary({
          distanceText: `${km} km`,
          durationText: `${mins} min`
        });
      })
      .catch((err: any) => {
        const msg = String(err?.message || err || '');
        if (
          msg.includes('RESOURCE_EXHAUSTED') ||
          msg.includes('OVER_QUERY_LIMIT') ||
          msg.includes('429') ||
          msg.includes('quota')
        ) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        onRouteSummary(null);
      });

    return () => {
      cancelled = true;
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, [map, routesLib, origin.lat, origin.lng, destination.lat, destination.lng]);

  return null;
};

export const ProviderNavigationView: React.FC<ProviderNavigationViewProps> = ({
  mission,
  account,
  onBack,
  onMissionCompleted
}) => {
  const { catalog: dynamicCatalog } = useDynamicPricing();
  const catalog = dynamicCatalog[mission.serviceType];
  const ServiceIcon = mission.serviceType === 'car_wash' ? Car : Sparkles;

  const isPrivacyLocked =
    mission.status === 'completed' ||
    mission.status === 'cancelled_refunded' ||
    mission.payoutDone === true;

  const [mapsApiKey, setMapsApiKey] = useState<string>(() => {
    return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  });
  const [providerPos, setProviderPos] = useState<LatLngPoint>({
    lat: 14.6928,
    lng: -17.4467
  });
  const [clientPos, setClientPos] = useState<LatLngPoint>(() => {
    if (!isPrivacyLocked && typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number') {
      return { lat: mission.clientLat, lng: mission.clientLng };
    }
    return DEFAULT_DAKAR_CENTER;
  });
  const [routeSummary, setRouteSummary] = useState<{
    distanceText: string;
    durationText: string;
  } | null>(null);

  const [photoModalState, setPhotoModalState] = useState<{
    step: 'before' | 'after';
    file: File | null;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (mission.status === 'in_progress' && mission.startedAt) {
      const startMs = new Date(mission.startedAt).getTime();
      return Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
    }
    return mission.durationSeconds || 0;
  });

  // Live stopwatch ticking every second during Step 3/4 (in_progress)
  useEffect(() => {
    if (mission.status !== 'in_progress' || !mission.startedAt) {
      if (typeof mission.durationSeconds === 'number') {
        setElapsedSeconds(mission.durationSeconds);
      } else {
        setElapsedSeconds(0);
      }
      return;
    }

    const startMs = new Date(mission.startedAt).getTime();
    const updateTimer = () => {
      if (!Number.isFinite(startMs)) return;
      setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    };
    updateTimer();
    const timerId = window.setInterval(updateTimer, 1000);
    return () => window.clearInterval(timerId);
  }, [mission.status, mission.startedAt, mission.durationSeconds]);

  // Load Maps API key fallback from backend config if Vite build env was empty
  useEffect(() => {
    if (mapsApiKey || isPrivacyLocked) return;
    fetch('/api/home-services/maps-config')
      .then(async (r) => {
        const text = await r.text();
        return text ? JSON.parse(text) : {};
      })
      .then((d) => {
        if (d?.apiKey) setMapsApiKey(String(d.apiKey).trim());
      })
      .catch(() => {});
  }, [mapsApiKey, isPrivacyLocked]);

  // Geocode client destination only while mission is not yet completed/closed
  useEffect(() => {
    if (isPrivacyLocked) return;
    if (typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number') {
      setClientPos({ lat: mission.clientLat, lng: mission.clientLng });
      return;
    }
    if (!mission.address && !mission.neighborhood) return;

    let active = true;
    fetch('/api/home-services/geocode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        address: mission.address,
        neighborhood: mission.neighborhood
      })
    })
      .then(async (res) => {
        const text = await res.text();
        let data: any = {};
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          data = {};
        }
        if (res.status === 429 || data?.error?.status === 'RESOURCE_EXHAUSTED') {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        if (active && typeof data?.lat === 'number' && typeof data?.lng === 'number') {
          setClientPos({ lat: data.lat, lng: data.lng });
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [isPrivacyLocked, mission.id, mission.address, mission.neighborhood, mission.clientLat, mission.clientLng]);

  // Live provider GPS tracking while mission is active
  useEffect(() => {
    if (isPrivacyLocked || typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setProviderPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
      },
      () => {},
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [isPrivacyLocked]);

  const externalGoogleMapsUrl = useMemo(() => {
    if (isPrivacyLocked) return '';
    const destQuery =
      typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number'
        ? `${mission.clientLat},${mission.clientLng}`
        : `${mission.address}, ${mission.neighborhood}, Sénégal`;
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destQuery)}&travelmode=driving`;
  }, [isPrivacyLocked, mission.address, mission.neighborhood, mission.clientLat, mission.clientLng]);

  const isPaidOnline =
    mission.paymentStatus === 'paid' ||
    (mission.hasPaidOnline !== false && mission.paymentStatus !== 'pending');

  const hasBeforePhoto = Boolean(mission.beforePhotoUrl && mission.beforePhotoUrl.length >= 10);
  const hasAfterPhoto = Boolean(mission.afterPhotoUrl && mission.afterPhotoUrl.length >= 10);

  const currentStepNumber =
    mission.status === 'accepted'
      ? 1
      : mission.status === 'arrived' && !hasBeforePhoto
        ? 2
        : mission.status === 'arrived' && hasBeforePhoto
          ? 3
          : mission.status === 'in_progress'
            ? 4
            : 4;

  // ÉTAPE 1 : Confirmer l'arrivée
  const handleConfirmArrival = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await markProviderArrived(mission.id);
    } catch (err: any) {
      setErrorMsg(err?.message || "Impossible d'enregistrer votre arrivée.");
    } finally {
      setSubmitting(false);
    }
  };

  // ÉTAPE 2 : Photo Avant sauvegardée immédiatement dans Firestore
  const handleBeforePhotoUploaded = async (photoUrl: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await saveProviderBeforePhoto(mission.id, photoUrl);
      setPhotoModalState(null);
    } catch (err: any) {
      const msg = err?.message || 'Impossible de sauvegarder la photo avant.';
      setErrorMsg(msg);
      throw new Error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ÉTAPE 3 : Démarrer le service + Chronomètre
  const handleStartService = async () => {
    if (!hasBeforePhoto) {
      setErrorMsg('Prenez et validez d’abord la photo avant le début du travail.');
      return;
    }
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await startProviderService(mission.id);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de démarrer le service.');
    } finally {
      setSubmitting(false);
    }
  };

  // ÉTAPE 4a : Photo Après sauvegardée immédiatement dans Firestore
  const handleAfterPhotoUploaded = async (photoUrl: string) => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await saveProviderAfterPhoto(mission.id, photoUrl);
      setPhotoModalState(null);
    } catch (err: any) {
      const msg = err?.message || 'Erreur lors de la sauvegarde de la photo finale.';
      setErrorMsg(msg);
      throw new Error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  // ÉTAPE 4b : Terminer le service + arrêter chronomètre
  const handleFinishWork = async () => {
    setErrorMsg(null);
    if (!hasAfterPhoto) {
      setErrorMsg('Prenez d’abord la photo après service avec votre caméra.');
      return;
    }
    setSubmitting(true);
    try {
      const { creditedAmount, isPaidOnline: paid } = await completeMissionAndReleaseEscrow(
        mission.id,
        account.uid,
        mission.afterPhotoUrl
      );
      onMissionCompleted(creditedAmount, paid, mission.providerShare);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de clôturer la mission pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDirectCameraCapture = (
    step: 'before' | 'after',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setPhotoModalState({ step, file });
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      {/* LIVE PAYMENT STATUS BAR */}
      {isPaidOnline ? (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm z-20">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Paiement en ligne validé (Séquestre OK) · +{formatFCFA(mission.providerShare)}</span>
        </div>
      ) : (
        <div className="bg-orange-500 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm z-20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Paiement en attente du client · Gain +{formatFCFA(mission.providerShare)} crédité dès confirmation</span>
        </div>
      )}

      {/* TOP CLIENT COORDINATES BANNER (Visible immediately upon acceptance, hidden once payoutDone === true) */}
      <div className="bg-white border-b border-slate-200 px-4 py-3.5 shadow-xs z-20">
        <div className="max-w-3xl mx-auto flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[40px] px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Tableau de bord</span>
            </button>

            <div className="px-3 py-1.5 rounded-xl bg-slate-900 text-white text-xs font-bold flex items-center gap-2">
              <span className="font-mono text-emerald-400">{mission.id}</span>
              {!isPrivacyLocked && routeSummary && (
                <>
                  <span className="text-slate-400">·</span>
                  <span className="font-mono">{routeSummary.durationText} ({routeSummary.distanceText})</span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-2xl bg-blue-50 text-[#0052D4] flex items-center justify-center shrink-0">
                <ServiceIcon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  {mission.status === 'accepted'
                    ? 'Étape 1 · En route vers le client'
                    : mission.status === 'arrived'
                      ? 'Étape 2 & 3 · Sur place'
                      : 'Étape 4 · Service en cours'}
                </p>
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                  {mission.clientName}
                </h1>
                <p className="text-xs text-slate-600 truncate">
                  {catalog.name} · {mission.serviceDetail || 'Standard'}
                </p>
              </div>
            </div>

            {!isPrivacyLocked && mission.clientPhone && (
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`tel:${mission.clientPhone}`}
                  className="min-h-[44px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm shrink-0"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span className="font-mono">{mission.clientPhone}</span>
                </a>
                <a
                  href={externalGoogleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs shrink-0"
                >
                  <Navigation className="w-4 h-4 text-[#0052D4]" />
                  <span>Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              </div>
            )}
          </div>

          {!isPrivacyLocked && (mission.neighborhood || mission.address) && (
            <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-start gap-2 min-w-0">
                <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <span className="font-bold text-slate-900">{mission.neighborhood}</span>
                  {mission.address && <span className="text-slate-600"> — {mission.address}</span>}
                  {typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number' && (
                    <span className="block font-mono text-[11px] text-slate-500 mt-0.5">
                      GPS : {mission.clientLat.toFixed(5)}, {mission.clientLng.toFixed(5)}
                    </span>
                  )}
                </div>
              </div>
              <span className="font-mono font-extrabold text-emerald-600 shrink-0">
                +{formatFCFA(mission.providerShare)}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* LIVE MAP VIEWPORT (Hidden once mission is completed to protect client privacy) */}
      {!isPrivacyLocked && (
        <div className="relative w-full h-[38vh] min-h-[240px] bg-slate-200 overflow-hidden">
          {mapsApiKey ? (
            <APIProvider apiKey={mapsApiKey} language="fr" region="SN">
              <GoogleMap
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                defaultCenter={clientPos}
                defaultZoom={14}
                gestureHandling="greedy"
                disableDefaultUI={true}
                className="w-full h-full"
              >
                <AdvancedMarker position={providerPos} title="Votre position">
                  <Pin background="#0052D4" glyphColor="#FFFFFF" borderColor="#1E3A8A" />
                </AdvancedMarker>
                <AdvancedMarker position={clientPos} title={mission.clientName}>
                  <Pin background="#EA580C" glyphColor="#FFFFFF" borderColor="#9A3412" />
                </AdvancedMarker>
                <RouteOverlay
                  origin={providerPos}
                  destination={clientPos}
                  onRouteSummary={setRouteSummary}
                />
              </GoogleMap>
            </APIProvider>
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-[#0F2758] text-white flex flex-col items-center justify-center p-6 text-center">
              <MapPin className="w-9 h-9 text-orange-400 mb-2.5" />
              <p className="text-sm sm:text-base font-extrabold">
                Destination : {mission.neighborhood} — {mission.address}
              </p>
              <p className="text-xs text-slate-300 mt-1 max-w-sm">
                Appuyez sur « Google Maps » ci-dessus pour lancer le guidage GPS direct vers le client.
              </p>
            </div>
          )}
        </div>
      )}

      {/* STRICT 4-STEP EXECUTION COCKPIT */}
      <div className="flex-1 bg-white rounded-t-3xl -mt-3 relative z-10 border-t border-slate-200 shadow-2xl">
        <div className="max-w-3xl mx-auto p-5 sm:p-6 space-y-5">
          <div className="w-12 h-1.5 rounded-full bg-slate-200 mx-auto" />

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* 4-STEP PROGRESS INDICATOR */}
          <div className="grid grid-cols-4 gap-2 text-center">
            {[
              { step: 1, label: 'Arrivée', done: mission.status !== 'accepted' },
              { step: 2, label: 'Photo Avant', done: hasBeforePhoto },
              { step: 3, label: 'Service', done: mission.status === 'in_progress' || mission.status === 'completed' },
              { step: 4, label: 'Photo Après', done: hasAfterPhoto && mission.status === 'completed' }
            ].map((item) => {
              const active = currentStepNumber === item.step && !item.done;
              return (
                <div
                  key={item.step}
                  className={`rounded-xl border px-2 py-2.5 transition-colors ${
                    item.done
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : active
                        ? 'border-[#0052D4] bg-blue-50 text-[#0052D4]'
                        : 'border-slate-200 bg-slate-50 text-slate-400'
                  }`}
                >
                  <p className="font-mono text-[11px] font-extrabold">0{item.step}</p>
                  <p className="text-[11px] font-bold truncate mt-0.5">{item.label}</p>
                </div>
              );
            })}
          </div>

          {/* LIVE STOPWATCH WHEN SERVICE IS IN PROGRESS */}
          {mission.status === 'in_progress' && (
            <div className="rounded-2xl bg-gradient-to-r from-[#0F2758] to-[#1E3A8A] text-white p-5 flex items-center justify-between gap-4 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-emerald-300 shrink-0">
                  <Timer className="w-6 h-6 animate-pulse" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                    Chronomètre d’intervention
                  </p>
                  <p className="text-xs text-blue-100 mt-0.5">
                    Service en cours · Enregistré automatiquement à la clôture
                  </p>
                </div>
              </div>
              <span className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-emerald-300">
                {formatDurationHMS(elapsedSeconds)}
              </span>
            </div>
          )}

          {/* PHOTO PROOFS PREVIEW STRIP */}
          {(hasBeforePhoto || hasAfterPhoto) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {hasBeforePhoto && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-center gap-3">
                  <img
                    src={mission.beforePhotoUrl}
                    alt="Photo avant service"
                    className="w-16 h-16 rounded-xl object-cover border border-emerald-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Photo Avant validée</span>
                    </p>
                    {mission.status === 'arrived' && (
                      <label className="relative overflow-hidden mt-1 text-[11px] font-bold text-[#0052D4] hover:underline inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          disabled={submitting}
                          onChange={(e) => handleDirectCameraCapture('before', e)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <RotateCcw className="w-3 h-3" />
                        <span>Reprendre</span>
                      </label>
                    )}
                  </div>
                </div>
              )}

              {hasAfterPhoto && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-center gap-3">
                  <img
                    src={mission.afterPhotoUrl}
                    alt="Photo après service"
                    className="w-16 h-16 rounded-xl object-cover border border-emerald-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>Photo Après validée</span>
                    </p>
                    {mission.status === 'in_progress' && (
                      <label className="relative overflow-hidden mt-1 text-[11px] font-bold text-[#0052D4] hover:underline inline-flex items-center gap-1 cursor-pointer">
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          disabled={submitting}
                          onChange={(e) => handleDirectCameraCapture('after', e)}
                          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                        />
                        <RotateCcw className="w-3 h-3" />
                        <span>Reprendre</span>
                      </label>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* STEP 1 ACTION: JE SUIS ARRIVÉ */}
          {mission.status === 'accepted' && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-600">
                Étape 1 : Une fois arrivé devant le client, validez votre arrivée avant de prendre la photo initiale.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmArrival}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <MapPin className="w-5 h-5" />
                    <span>Je suis arrivé</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STEP 2 & 3 ACTIONS: PHOTO AVANT -> DÉMARRER LE SERVICE + CHRONOMÈTRE */}
          {mission.status === 'arrived' && (
            <div className="space-y-3">
              {!hasBeforePhoto && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-900 flex items-start gap-2.5">
                  <Camera className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    Étape 2 obligatoire : prenez 1 photo avec la caméra de votre téléphone avant le début du travail pour débloquer le démarrage du service.
                  </span>
                </div>
              )}

              <label
                className={`relative overflow-hidden w-full min-h-[52px] rounded-2xl text-sm sm:text-base font-extrabold flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                  submitting ? 'opacity-60 pointer-events-none' : ''
                } ${
                  hasBeforePhoto
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300'
                    : 'bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white shadow-md'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={submitting}
                  onChange={(e) => handleDirectCameraCapture('before', e)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Camera className="w-5 h-5" />
                <span>
                  {hasBeforePhoto ? 'Photo avant enregistrée (Reprendre)' : 'Prendre la photo avant'}
                </span>
              </label>

              <button
                type="button"
                disabled={submitting || !hasBeforePhoto}
                onClick={handleStartService}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : !hasBeforePhoto ? (
                  <>
                    <Lock className="w-5 h-5" />
                    <span>Démarrer le service (Photo avant requise)</span>
                  </>
                ) : (
                  <>
                    <Play className="w-5 h-5" />
                    <span>Démarrer le service</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STEP 4 ACTIONS: PHOTO APRÈS -> TERMINER LE SERVICE */}
          {mission.status === 'in_progress' && (
            <div className="space-y-3">
              {!hasAfterPhoto && (
                <div className="rounded-xl bg-blue-50 border border-blue-200 p-3.5 text-xs font-semibold text-blue-900 flex items-start gap-2.5">
                  <Camera className="w-4 h-4 text-[#0052D4] shrink-0 mt-0.5" />
                  <span>
                    Étape 4 : lorsque votre travail est terminé, prenez 1 photo après le service avec la caméra de votre téléphone pour clôturer et recevoir vos gains.
                  </span>
                </div>
              )}

              {hasAfterPhoto && !isPaidOnline && (
                <div className="rounded-xl bg-orange-50 border border-orange-300 p-3.5 text-xs font-semibold text-orange-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                  <span>
                    Photo finale enregistrée ! Paiement en attente du client : vos{' '}
                    <strong className="font-mono">+{formatFCFA(mission.providerShare)}</strong> seront crédités automatiquement dès validation du paiement client.
                  </span>
                </div>
              )}

              <label
                className={`relative overflow-hidden w-full min-h-[52px] rounded-2xl text-sm sm:text-base font-extrabold flex items-center justify-center gap-2.5 transition-colors cursor-pointer ${
                  submitting ? 'opacity-60 pointer-events-none' : ''
                } ${
                  hasAfterPhoto
                    ? 'bg-slate-100 hover:bg-slate-200 text-slate-900 border border-slate-300'
                    : 'bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white shadow-md'
                }`}
              >
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  disabled={submitting}
                  onChange={(e) => handleDirectCameraCapture('after', e)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Camera className="w-5 h-5" />
                <span>
                  {hasAfterPhoto ? 'Photo après enregistrée (Reprendre)' : 'Prendre la photo après'}
                </span>
              </label>

              <button
                type="button"
                disabled={submitting || !hasAfterPhoto}
                onClick={handleFinishWork}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : !hasAfterPhoto ? (
                  <>
                    <Lock className="w-5 h-5" />
                    <span>Terminer le service (Photo après requise)</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {isPaidOnline
                        ? `Terminer le service (+${formatFCFA(mission.providerShare)})`
                        : 'Terminer le service (paiement en attente)'}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* BEFORE / AFTER PHOTO CONFIRMATION MODAL */}
      {photoModalState && (
        <PhotoCaptureModal
          isOpen={Boolean(photoModalState)}
          orderId={mission.id}
          step={photoModalState.step}
          initialFile={photoModalState.file}
          onClose={() => setPhotoModalState(null)}
          onUploaded={(url) =>
            photoModalState.step === 'before'
              ? handleBeforePhotoUploaded(url)
              : handleAfterPhotoUploaded(url)
          }
        />
      )}
    </div>
  );
};
