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
  Video,
  CheckCircle2,
  Loader2,
  Car,
  Sparkles,
  Lock,
  ExternalLink
} from 'lucide-react';
import { HomeUserAccount, SERVICE_CATALOG, ServiceOrder, formatFCFA } from '../../types/homeServices';
import {
  completeMissionAfterVideos,
  markProviderArrivedWithVideo,
  saveProviderCompletionVideo
} from '../../lib/homeServicesDb';
import { VideoCaptureModal } from './VideoCaptureModal';

interface ProviderNavigationViewProps {
  mission: ServiceOrder;
  account: HomeUserAccount;
  onBack: () => void;
  onMissionCompleted: (creditedAmount: number) => void;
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
  const catalog = SERVICE_CATALOG[mission.serviceType];
  const ServiceIcon = mission.serviceType === 'car_wash' ? Car : Sparkles;

  const [mapsApiKey, setMapsApiKey] = useState<string>(() => {
    return (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  });
  const [providerPos, setProviderPos] = useState<LatLngPoint>({
    lat: 14.6928,
    lng: -17.4467
  });
  const [clientPos, setClientPos] = useState<LatLngPoint>(() => {
    if (typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number') {
      return { lat: mission.clientLat, lng: mission.clientLng };
    }
    return DEFAULT_DAKAR_CENTER;
  });
  const [routeSummary, setRouteSummary] = useState<{
    distanceText: string;
    durationText: string;
  } | null>(null);

  const [videoModalStep, setVideoModalStep] = useState<'arrival' | 'completion' | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [waitingPaymentNotice, setWaitingPaymentNotice] = useState(false);
  const autoCreditedRef = useRef<string | null>(null);

  // Load Maps API key fallback from backend config if Vite build env was empty
  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/home-services/maps-config')
      .then((r) => r.json())
      .then((d) => {
        if (d?.apiKey) setMapsApiKey(String(d.apiKey).trim());
      })
      .catch(() => {});
  }, [mapsApiKey]);

  // Geocode client destination via server-side proxy when exact coords aren't saved yet
  useEffect(() => {
    if (typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number') {
      setClientPos({ lat: mission.clientLat, lng: mission.clientLng });
      return;
    }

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
        const data = await res.json().catch(() => ({}));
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
  }, [mission.id, mission.address, mission.neighborhood, mission.clientLat, mission.clientLng]);

  // Live provider GPS tracking
  useEffect(() => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setProviderPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude
        });
      },
      () => {
        // Keep fallback position silently when user hasn't enabled GPS
      },
      { enableHighAccuracy: true, maximumAge: 15000, timeout: 10000 }
    );
    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, []);

  // Auto-credit provider Wallet the instant live payment confirms after completion video is recorded
  useEffect(() => {
    if (
      mission.status === 'in_progress' &&
      mission.hasPaidOnline !== false &&
      mission.completionVideoUrl &&
      mission.completionVideoUrl.length >= 10 &&
      waitingPaymentNotice &&
      autoCreditedRef.current !== mission.id
    ) {
      autoCreditedRef.current = mission.id;
      setSubmitting(true);
      completeMissionAfterVideos(mission.id, account.uid, mission.completionVideoUrl)
        .then(({ creditedAmount }) => {
          onMissionCompleted(creditedAmount);
        })
        .catch((err: any) => {
          autoCreditedRef.current = null;
          setErrorMsg(err?.message || 'Erreur lors du crédit automatique.');
        })
        .finally(() => {
          setSubmitting(false);
        });
    }
  }, [
    mission.id,
    mission.status,
    mission.hasPaidOnline,
    mission.completionVideoUrl,
    waitingPaymentNotice,
    account.uid,
    onMissionCompleted
  ]);

  const externalGoogleMapsUrl = useMemo(() => {
    const destQuery =
      typeof mission.clientLat === 'number' && typeof mission.clientLng === 'number'
        ? `${mission.clientLat},${mission.clientLng}`
        : `${mission.address}, ${mission.neighborhood}, Sénégal`;
    return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destQuery)}&travelmode=driving`;
  }, [mission.address, mission.neighborhood, mission.clientLat, mission.clientLng]);

  const isPaidOnline = mission.hasPaidOnline !== false;

  const handleArrivalVideoUploaded = async (videoUrl: string) => {
    setVideoModalStep(null);
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await markProviderArrivedWithVideo(mission.id, videoUrl);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de valider votre arrivée.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompletionVideoUploaded = async (videoUrl: string) => {
    setVideoModalStep(null);
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await saveProviderCompletionVideo(mission.id, videoUrl);
      if (isPaidOnline) {
        autoCreditedRef.current = mission.id;
        const { creditedAmount } = await completeMissionAfterVideos(mission.id, account.uid, videoUrl);
        onMissionCompleted(creditedAmount);
      } else {
        setWaitingPaymentNotice(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la sauvegarde de la vidéo finale.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishWork = async () => {
    if (!mission.completionVideoUrl) {
      setVideoModalStep('completion');
      return;
    }
    if (!isPaidOnline) {
      setWaitingPaymentNotice(true);
      setErrorMsg('Paiement en attente du client : clôture bloquée jusqu’à confirmation en ligne.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      autoCreditedRef.current = mission.id;
      const { creditedAmount } = await completeMissionAfterVideos(
        mission.id,
        account.uid,
        mission.completionVideoUrl
      );
      onMissionCompleted(creditedAmount);
    } catch (err: any) {
      autoCreditedRef.current = null;
      setErrorMsg(err?.message || 'Impossible de clôturer la mission.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] flex flex-col">
      {/* LIVE PAYMENT STATUS BAR (Requirement 4) */}
      {isPaidOnline ? (
        <div className="bg-emerald-600 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm z-20">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Paiement en ligne validé (Séquestre OK) · +{formatFCFA(mission.providerShare)}</span>
        </div>
      ) : (
        <div className="bg-orange-500 text-white px-4 py-2.5 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm animate-pulse z-20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Paiement en attente du client · Clôture bloquée jusqu’au règlement en ligne</span>
        </div>
      )}

      {/* BACKGROUND GEOLOCATION MAP VIEWPORT (Explicit height CF2) */}
      <div className="relative w-full h-[52vh] min-h-[340px] bg-slate-200 overflow-hidden">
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
            <MapPin className="w-10 h-10 text-orange-400 mb-3" />
            <p className="text-base font-extrabold">
              Destination : {mission.neighborhood} — {mission.address}
            </p>
            <p className="text-xs text-slate-300 mt-1 max-w-sm">
              Utilisez le bouton « Google Maps » en bas à gauche pour lancer le guidage GPS direct vers l’adresse du client.
            </p>
          </div>
        )}

        {/* Top Floating Bar: Back button & ETA/Distance pill */}
        <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2 pointer-events-none">
          <button
            type="button"
            onClick={onBack}
            className="pointer-events-auto min-h-[42px] px-3.5 rounded-xl bg-white/95 backdrop-blur-md text-slate-900 text-xs font-extrabold shadow-md border border-slate-200 inline-flex items-center gap-1.5 cursor-pointer hover:bg-white"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Tableau de bord</span>
          </button>

          <div className="pointer-events-auto px-3.5 py-2 rounded-xl bg-slate-900/90 backdrop-blur-md text-white text-xs font-bold shadow-md flex items-center gap-2">
            <span className="font-mono text-emerald-400">{mission.id}</span>
            {routeSummary && (
              <>
                <span className="text-slate-400">·</span>
                <span className="font-mono">{routeSummary.durationText} ({routeSummary.distanceText})</span>
              </>
            )}
          </div>
        </div>

        {/* BOTTOM-LEFT CLICKABLE "Google Maps" BUTTON (Requirement 2) */}
        <a
          href={externalGoogleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute bottom-4 left-4 z-10 min-h-[46px] px-4 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 shadow-lg text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 transition-transform active:scale-95"
        >
          <Navigation className="w-4 h-4 text-[#0052D4]" />
          <span>Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
        </a>
      </div>

      {/* DRIVER BOTTOM SHEET / CONTROL COCKPIT */}
      <div className="flex-1 bg-white rounded-t-3xl -mt-3 relative z-10 border-t border-slate-200 shadow-2xl">
        <div className="max-w-3xl mx-auto p-5 sm:p-6 space-y-4">
          <div className="w-12 h-1.5 rounded-full bg-slate-200 mx-auto" />

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {/* Client Header & Direct Call Button */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 text-[#0052D4] flex items-center justify-center shrink-0">
                <ServiceIcon className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {mission.status === 'accepted' ? 'En route vers le client' : 'Intervention sur place'}
                </p>
                <h2 className="text-lg font-extrabold text-slate-900 truncate">{mission.clientName}</h2>
                <p className="text-xs text-slate-600 truncate">
                  {catalog.name} · {mission.serviceDetail || 'Standard'}
                </p>
              </div>
            </div>

            <a
              href={`tel:${mission.clientPhone}`}
              className="min-h-[48px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm shrink-0"
            >
              <PhoneCall className="w-4 h-4" />
              <span className="font-mono">{mission.clientPhone}</span>
            </a>
          </div>

          {/* Client Address Box */}
          <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200 p-4 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">{mission.neighborhood}</p>
                <p className="text-xs text-slate-600 break-words">{mission.address}</p>
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-[11px] font-semibold text-slate-500">Votre gain net</p>
              <p className="font-mono text-base font-extrabold text-emerald-600">
                +{formatFCFA(mission.providerShare)}
              </p>
            </div>
          </div>

          {/* Step Checklist (10s Videos + Online Payment Gate) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div
              className={`rounded-xl border p-3 flex items-center gap-2.5 ${
                mission.arrivalVideoUrl
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {mission.arrivalVideoUrl ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Video className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="font-bold">1. Vidéo d’arrivée (10s)</span>
            </div>

            <div
              className={`rounded-xl border p-3 flex items-center gap-2.5 ${
                mission.completionVideoUrl
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : 'border-slate-200 bg-slate-50 text-slate-600'
              }`}
            >
              {mission.completionVideoUrl ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <Video className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span className="font-bold">2. Vidéo de clôture (10s)</span>
            </div>
          </div>

          {/* PROMINENT ACTION BUTTONS */}
          {mission.status === 'accepted' && (
            <button
              type="button"
              disabled={submitting}
              onClick={() => setVideoModalStep('arrival')}
              className="w-full min-h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <>
                  <Video className="w-5 h-5" />
                  <span>Je suis arrivé (Vidéo 10s obligatoire)</span>
                </>
              )}
            </button>
          )}

          {mission.status === 'in_progress' && (
            <div className="space-y-3">
              {!mission.completionVideoUrl ? (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setVideoModalStep('completion')}
                  className="w-full min-h-[54px] rounded-2xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-opacity cursor-pointer disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <Video className="w-5 h-5" />
                      <span>Filmer la fin du travail (10s)</span>
                    </>
                  )}
                </button>
              ) : (
                <>
                  {!isPaidOnline && (
                    <div className="rounded-xl bg-orange-50 border border-orange-300 p-3.5 text-xs font-semibold text-orange-900 flex items-start gap-2.5">
                      <Lock className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                      <span>
                        Votre vidéo de fin a bien été envoyée au client ! Le bouton « Terminer le travail » et le crédit automatique de{' '}
                        <strong className="font-mono">+{formatFCFA(mission.providerShare)}</strong> se débloqueront dès confirmation du paiement client.
                      </span>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={submitting || !isPaidOnline}
                    onClick={handleFinishWork}
                    className="w-full min-h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {submitting ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        <span>
                          {isPaidOnline
                            ? `Terminer le travail (+${formatFCFA(mission.providerShare)})`
                            : 'Paiement client en attente…'}
                        </span>
                      </>
                    )}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* MANDATORY 10-SECOND BEFORE/AFTER VIDEO CAPTURE MODAL */}
      {videoModalStep && (
        <VideoCaptureModal
          isOpen={Boolean(videoModalStep)}
          orderId={mission.id}
          step={videoModalStep}
          onClose={() => setVideoModalStep(null)}
          onUploaded={(url) =>
            videoModalStep === 'arrival'
              ? handleArrivalVideoUploaded(url)
              : handleCompletionVideoUploaded(url)
          }
        />
      )}
    </div>
  );
};
