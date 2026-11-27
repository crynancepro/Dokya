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
  ExternalLink,
  KeyRound,
  Eye,
  EyeOff,
  X
} from 'lucide-react';
import { HomeUserAccount, ServiceOrder, formatFCFA } from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import {
  completeMissionWithClientSecretPin,
  markProviderArrivedWithVideo,
  saveProviderCompletionVideo
} from '../../lib/homeServicesDb';
import { PIN_REGEX } from '../../lib/secretPin';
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
  const { catalog: dynamicCatalog } = useDynamicPricing();
  const catalog = dynamicCatalog[mission.serviceType];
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
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [clientPinInput, setClientPinInput] = useState('');
  const [showClientPin, setShowClientPin] = useState(false);
  const [pinModalError, setPinModalError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Load Maps API key fallback from backend config if Vite build env was empty
  useEffect(() => {
    if (mapsApiKey) return;
    fetch('/api/home-services/maps-config')
      .then(async (r) => {
        const text = await r.text();
        return text ? JSON.parse(text) : {};
      })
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
        setClientPinInput('');
        setPinModalError(null);
        setPinModalOpen(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la sauvegarde de la vidéo finale.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishWork = () => {
    setErrorMsg(null);
    if (!mission.completionVideoUrl) {
      setVideoModalStep('completion');
      return;
    }
    if (!isPaidOnline) {
      setErrorMsg('Paiement en attente du client : clôture bloquée jusqu’à confirmation en ligne.');
      return;
    }
    setClientPinInput('');
    setPinModalError(null);
    setPinModalOpen(true);
  };

  const handleConfirmClientSecretPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinModalError(null);

    if (!PIN_REGEX.test(clientPinInput)) {
      setPinModalError('Le code secret du client doit contenir exactement 4 chiffres numériques.');
      return;
    }

    setSubmitting(true);
    try {
      const { creditedAmount } = await completeMissionWithClientSecretPin(
        mission.id,
        account.uid,
        clientPinInput,
        mission.completionVideoUrl
      );
      setPinModalOpen(false);
      onMissionCompleted(creditedAmount);
    } catch (err: any) {
      setPinModalError(
        err?.message || 'Code secret incorrect. Demandez au client de vérifier son code à 4 chiffres.'
      );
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

      {/* CLIENT 4-DIGIT SECRET PIN CONFIRMATION MODAL */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="relative w-full max-w-md rounded-3xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => !submitting && setPinModalOpen(false)}
              aria-label="Fermer"
              className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="flex items-start gap-3 pr-8">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                  Confirmation client requise
                </p>
                <h3 className="mt-0.5 text-lg font-extrabold text-slate-900">
                  Code secret à 4 chiffres du client
                </h3>
              </div>
            </div>

            <p className="text-sm text-slate-600 leading-relaxed">
              Demandez à <strong className="text-slate-900">{mission.clientName}</strong> de saisir{' '}
              <strong className="text-slate-900">son code secret à 4 chiffres</strong> pour confirmer que le service est bien fait et transférer instantanément{' '}
              <strong className="font-mono text-emerald-700">+{formatFCFA(mission.providerShare)}</strong> sur votre Wallet.
            </p>

            {pinModalError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                {pinModalError}
              </div>
            )}

            <form onSubmit={handleConfirmClientSecretPin} className="space-y-4">
              <div>
                <label htmlFor="client-secret-pin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Code secret client (4 chiffres)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="client-secret-pin"
                    type={showClientPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    autoFocus
                    value={clientPinInput}
                    onChange={(e) => setClientPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[54px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-2xl font-extrabold tracking-[0.45em] text-center focus:outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowClientPin((v) => !v)}
                    aria-label={showClientPin ? 'Masquer le code' : 'Afficher le code'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showClientPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || !PIN_REGEX.test(clientPinInput)}
                className="w-full min-h-[50px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Confirmer et transférer (+{formatFCFA(mission.providerShare)})</span>
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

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
