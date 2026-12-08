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
  CheckCircle2,
  Loader2,
  Car,
  Sparkles,
  Play,
  Timer,
  ExternalLink,
  Zap
} from 'lucide-react';
import {
  HomeUserAccount,
  ServiceOrder,
  ServiceOrderItem,
  formatDurationHMS,
  formatFCFA
} from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import {
  completeMissionAndReleaseEscrow,
  completeVehicleItemAndAdvance,
  markProviderArrived,
  startProviderService,
  subscribeToOrderItems
} from '../../lib/homeServicesDb';
import { buildGoogleMapsSearchLink } from '../../lib/geolocation';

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
    const lat = mission.location?.lat ?? mission.clientLat;
    const lng = mission.location?.lng ?? mission.clientLng;
    if (!isPrivacyLocked && typeof lat === 'number' && typeof lng === 'number') {
      return { lat, lng };
    }
    return DEFAULT_DAKAR_CENTER;
  });
  const [routeSummary, setRouteSummary] = useState<{
    distanceText: string;
    durationText: string;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [vehicleAdvanceMsg, setVehicleAdvanceMsg] = useState<string | null>(null);
  const [orderItems, setOrderItems] = useState<ServiceOrderItem[]>([]);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() => {
    if (mission.status === 'in_progress' && mission.startedAt) {
      const startMs = new Date(mission.startedAt).getTime();
      return Number.isFinite(startMs) ? Math.max(0, Math.floor((Date.now() - startMs) / 1000)) : 0;
    }
    return mission.durationSeconds || 0;
  });

  // Subscribe to multi-vehicle order_items for car_wash missions (strictly gated while active)
  useEffect(() => {
    if (isPrivacyLocked || mission.serviceType !== 'car_wash') {
      setOrderItems([]);
      return;
    }
    const unsub = subscribeToOrderItems(mission.id, (items) => {
      setOrderItems(items);
    });
    return () => unsub();
  }, [mission.id, mission.serviceType, isPrivacyLocked]);

  const activeOrderItems = useMemo(
    () => orderItems.filter((item) => item.status !== 'annule'),
    [orderItems]
  );

  const currentVehicle = useMemo(
    () =>
      activeOrderItems.find((item) => item.status === 'en_cours') ||
      activeOrderItems.find((item) => item.status === 'en_attente') ||
      null,
    [activeOrderItems]
  );

  const currentVehiclePos = currentVehicle
    ? activeOrderItems.findIndex((item) => item.id === currentVehicle.id) + 1
    : 0;
  const totalActiveVehicles = activeOrderItems.length;
  const hasRemainingAfterCurrent = currentVehicle
    ? activeOrderItems.some((item) => item.id !== currentVehicle.id && item.status === 'en_attente')
    : false;
  const totalDeclaredVehicles =
    totalActiveVehicles > 0
      ? totalActiveVehicles
      : mission.activeVehicleCount ?? mission.vehicleCount ?? 1;
  const isMultiVehicleMission =
    mission.serviceType === 'car_wash' && (totalDeclaredVehicles >= 2 || Boolean(mission.isGroupOrder));

  // Live stopwatch ticking every second during Step 2 -> Step 3 (in_progress)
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
    const lat = mission.location?.lat ?? mission.clientLat;
    const lng = mission.location?.lng ?? mission.clientLng;
    if (typeof lat === 'number' && typeof lng === 'number') {
      setClientPos({ lat, lng });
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
  }, [
    isPrivacyLocked,
    mission.id,
    mission.address,
    mission.neighborhood,
    mission.clientLat,
    mission.clientLng,
    mission.location?.lat,
    mission.location?.lng
  ]);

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
    if (mission.location?.googleMapsLink) {
      return mission.location.googleMapsLink;
    }
    if (mission.googleMapsLink) {
      return mission.googleMapsLink;
    }
    const lat = mission.location?.lat ?? mission.clientLat;
    const lng = mission.location?.lng ?? mission.clientLng;
    if (typeof lat === 'number' && typeof lng === 'number') {
      return buildGoogleMapsSearchLink(lat, lng);
    }
    const destQuery = `${mission.address}, ${mission.neighborhood}, Sénégal`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destQuery)}`;
  }, [
    isPrivacyLocked,
    mission.address,
    mission.neighborhood,
    mission.clientLat,
    mission.clientLng,
    mission.googleMapsLink,
    mission.location?.googleMapsLink,
    mission.location?.lat,
    mission.location?.lng
  ]);

  const isPaidOnline =
    mission.paymentStatus === 'paid' ||
    (mission.hasPaidOnline === true &&
      mission.paymentStatus !== 'unpaid' &&
      mission.paymentStatus !== 'pending');

  const currentStepNumber =
    mission.status === 'accepted'
      ? 1
      : mission.status === 'arrived'
        ? 2
        : 3;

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

  // ÉTAPE 2 : Démarrer le service + Chronomètre en direct
  const handleStartService = async () => {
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

  // ÉTAPE 3 : Terminer le véhicule courant (séquentiel) ou clôturer la commande
  const handleFinishWork = async () => {
    setErrorMsg(null);
    setVehicleAdvanceMsg(null);
    setSubmitting(true);
    try {
      if (mission.serviceType === 'car_wash' && currentVehicle) {
        const closedPos = currentVehiclePos || 1;
        const totalAtStep = totalActiveVehicles || 1;
        const result = await completeVehicleItemAndAdvance({
          orderId: mission.id,
          itemId: currentVehicle.id,
          providerId: account.uid
        });
        if (result.orderCompleted) {
          onMissionCompleted(result.creditedAmount, result.isPaidOnline, mission.providerShare);
        } else {
          setVehicleAdvanceMsg(
            `Véhicule ${closedPos} terminé — Passage au véhicule ${closedPos + 1} sur ${totalAtStep}.`
          );
        }
      } else {
        const { creditedAmount, isPaidOnline: paid } = await completeMissionAndReleaseEscrow(
          mission.id,
          account.uid
        );
        onMissionCompleted(creditedAmount, paid, mission.providerShare);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de clôturer cette étape pour le moment.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F5F7FA] flex flex-col">
      {/* LIVE PAYMENT STATUS BAR */}
      {isPaidOnline ? (
        <div className="bg-emerald-600 text-white px-4 py-2.5 pt-safe text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm z-20">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>Paiement en ligne validé (Séquestre OK) · +{formatFCFA(mission.providerShare)}</span>
        </div>
      ) : (
        <div className="bg-orange-500 text-white px-4 py-2.5 pt-safe text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 shadow-sm z-20">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>En attente du paiement Wave/Orange Money du client · +{formatFCFA(mission.providerShare)} crédités dès validation</span>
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
                      ? 'Étape 2 · Arrivé sur place'
                      : 'Étape 3 · Service en cours'}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-base sm:text-lg font-extrabold text-slate-900 truncate">
                    {mission.clientName}
                  </h1>
                  {mission.isUrgent && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                      <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                      <span>Lavage Urgent</span>
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-600 truncate">
                  {isMultiVehicleMission
                    ? `Commande groupée : ${totalDeclaredVehicles} véhicules au total · Même adresse`
                    : `${mission.isUrgent ? 'Lavage Auto Urgent ⚡' : catalog.name} · ${mission.serviceDetail || 'Standard'}`}
                  {mission.scheduledAt ? ` · ${mission.scheduledAt}` : ''}
                </p>
              </div>
            </div>

            {!isPrivacyLocked && (mission.clientPhone || externalGoogleMapsUrl) && (
              <div className="flex flex-wrap items-center gap-2">
                {mission.clientPhone && (
                  <a
                    href={`tel:${mission.clientPhone}`}
                    className="min-h-[44px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-2 shadow-sm shrink-0"
                  >
                    <PhoneCall className="w-4 h-4" />
                    <span className="font-mono">{mission.clientPhone}</span>
                  </a>
                )}
                {externalGoogleMapsUrl && (
                  <a
                    href={externalGoogleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-900 border border-slate-300 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs shrink-0"
                  >
                    <Navigation className="w-4 h-4 text-[#0052D4]" />
                    <span>Ouvrir l’itinéraire GPS</span>
                    <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                  </a>
                )}
              </div>
            )}
          </div>

          {!isPrivacyLocked && mission.serviceType === 'car_wash' && (
            mission.status === 'in_progress' && currentVehicle ? (
              <div className="rounded-2xl bg-sky-50/90 border border-sky-200 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0052D4] text-white text-xs font-extrabold">
                    <Car className="w-3.5 h-3.5" />
                    <span>
                      Véhicule {currentVehiclePos} sur {totalActiveVehicles}
                    </span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-white border border-sky-200 text-slate-700 text-[11px] font-bold">
                      {currentVehicle.vehicleType}
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                        currentVehicle.isUrgent
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-sky-100 text-[#0052D4] border border-sky-200'
                      }`}
                    >
                      {currentVehicle.isUrgent ? '⚡ Urgent' : 'Standard'}
                    </span>
                  </div>
                </div>

                {totalActiveVehicles > 1 && (
                  <div className="flex items-center gap-1.5">
                    {activeOrderItems.map((item) => (
                      <div
                        key={item.id}
                        className={`h-1.5 flex-1 rounded-full transition-colors ${
                          item.status === 'termine'
                            ? 'bg-emerald-500'
                            : item.id === currentVehicle.id
                              ? 'bg-[#0052D4]'
                              : 'bg-slate-200'
                        }`}
                      />
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-3">
                  {currentVehicle.vehiclePhotoBase64 ? (
                    <img
                      src={currentVehicle.vehiclePhotoBase64}
                      alt={currentVehicle.vehicleModel || currentVehicle.vehicleType}
                      className="w-20 h-14 rounded-lg object-cover border border-sky-200 bg-white shrink-0"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg bg-white border border-sky-200 text-[#0052D4] flex items-center justify-center shrink-0">
                      <Car className="w-5 h-5" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 text-xs space-y-0.5">
                    <p className="font-extrabold text-slate-900 truncate">
                      {currentVehicle.vehicleModel || currentVehicle.vehicleType}
                      {currentVehicle.vehicleColor ? ` · ${currentVehicle.vehicleColor}` : ''}
                    </p>
                    <p className="text-slate-700 truncate">
                      Plaque :{' '}
                      <span className="font-mono font-extrabold text-[#0052D4]">
                        {currentVehicle.vehiclePlate || 'Non renseignée'}
                      </span>
                    </p>
                    {currentVehicle.notes && (
                      <p className="text-[11px] text-slate-600 truncate">
                        Note : {currentVehicle.notes}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : isMultiVehicleMission ? (
              <div className="rounded-xl bg-sky-50/90 border border-sky-200 p-3.5 flex items-start gap-3 text-xs">
                <div className="w-11 h-11 rounded-xl bg-[#0052D4] text-white flex items-center justify-center shrink-0 font-mono font-extrabold text-sm">
                  {totalDeclaredVehicles}x
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="font-extrabold text-slate-900">
                    Commande groupée : {totalDeclaredVehicles} véhicules au total • Même adresse
                  </p>
                  <p className="text-slate-600">
                    {typeof mission.standardCount === 'number' || typeof mission.urgentCount === 'number'
                      ? `${mission.standardCount || 0} Standard · ${mission.urgentCount || 0} Urgent`
                      : 'Lavage multi-véhicules'}
                    {mission.estimatedDurationMinutes ? ` · ~${mission.estimatedDurationMinutes} min cumulées` : ''}
                  </p>
                  <p className="text-[11px] font-semibold text-[#0052D4]">
                    Chaque véhicule s’affichera séquentiellement l’un après l’autre dès le démarrage.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-sky-50/80 border border-sky-200 p-3 flex items-center gap-3">
                {mission.vehiclePhotoBase64 ? (
                  <img
                    src={mission.vehiclePhotoBase64}
                    alt={mission.vehicleModel || mission.serviceDetail || 'Véhicule client'}
                    className="w-20 h-14 rounded-lg object-cover border border-sky-200 bg-white shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-white border border-sky-200 text-[#0052D4] flex items-center justify-center shrink-0">
                    <Car className="w-5 h-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1 text-xs space-y-0.5">
                  <p className="font-extrabold text-slate-900 truncate">
                    {mission.clientName} ·{' '}
                    <span className="font-mono text-[#0052D4]">
                      {mission.vehiclePlate || 'Matricule non renseigné'}
                    </span>
                  </p>
                  <p className="text-slate-600 truncate">
                    Modèle : {mission.vehicleModel || mission.serviceDetail || 'Standard'}
                  </p>
                </div>
              </div>
            )
          )}

          {!isPrivacyLocked && (mission.location?.neighborhood || mission.neighborhood || mission.location?.address || mission.address) && (() => {
            const navNeighborhood = mission.location?.neighborhood || mission.neighborhood;
            const navAddress = mission.location?.address || mission.address;
            const navLandmark = mission.location?.landmark || mission.landmark || '';
            const navLat = mission.location?.lat ?? mission.clientLat;
            const navLng = mission.location?.lng ?? mission.clientLng;
            return (
              <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2 min-w-0">
                  <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <span className="font-bold text-slate-900">{navNeighborhood}</span>
                    {navAddress && <span className="text-slate-600"> — {navAddress}</span>}
                    {navLandmark && (
                      <span className="block font-semibold text-slate-800 mt-0.5">
                        Point de repère : {navLandmark}
                      </span>
                    )}
                    {typeof navLat === 'number' && typeof navLng === 'number' && (
                      <span className="block font-mono text-[11px] text-slate-500 mt-0.5">
                        GPS : {navLat.toFixed(5)}, {navLng.toFixed(5)}
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-mono font-extrabold text-emerald-600 shrink-0">
                  +{formatFCFA(mission.providerShare)}
                </span>
              </div>
            );
          })()}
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
                Destination : {mission.location?.neighborhood || mission.neighborhood} — {mission.location?.address || mission.address}
              </p>
              {(mission.location?.landmark || mission.landmark) && (
                <p className="text-xs font-semibold text-amber-300 mt-1">
                  Point de repère : {mission.location?.landmark || mission.landmark}
                </p>
              )}
              <p className="text-xs text-slate-300 mt-1 max-w-sm">
                Appuyez sur « Ouvrir l’itinéraire GPS » ci-dessus pour lancer le guidage direct jusqu’au client.
              </p>
            </div>
          )}
        </div>
      )}

      {/* FLUID 3-STEP EXECUTION COCKPIT */}
      <div className="flex-1 bg-white rounded-t-3xl -mt-3 relative z-10 border-t border-slate-200 shadow-2xl pb-safe">
        <div className="max-w-3xl mx-auto p-5 sm:p-6 space-y-5">
          <div className="w-12 h-1.5 rounded-full bg-slate-200 mx-auto" />

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-800">
              {errorMsg}
            </div>
          )}

          {vehicleAdvanceMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{vehicleAdvanceMsg}</span>
            </div>
          )}

          {/* 3-STEP PROGRESS INDICATOR */}
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { step: 1, label: 'Arrivée', done: mission.status !== 'accepted' },
              { step: 2, label: 'Démarrage', done: mission.status === 'in_progress' || mission.status === 'completed' },
              { step: 3, label: 'Clôture', done: mission.status === 'completed' }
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
                  <p className="text-xs font-bold truncate mt-0.5">{item.label}</p>
                </div>
              );
            })}
          </div>

          {/* LIVE STOPWATCH WHEN SERVICE IS IN PROGRESS */}
          {mission.status === 'in_progress' && (
            <div className="rounded-2xl bg-gradient-to-r from-[#0F2758] to-[#1E3A8A] text-white p-5 flex items-center justify-between gap-4 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center text-emerald-300 shrink-0">
                  <Timer className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
                    Chronomètre en direct
                  </p>
                  <p className="text-xs text-blue-100 mt-0.5">
                    {currentVehicle && isMultiVehicleMission
                      ? `Véhicule ${currentVehiclePos} sur ${totalActiveVehicles} en cours`
                      : 'Service en cours · Durée enregistrée à la clôture'}
                  </p>
                </div>
              </div>
              <span className="font-mono text-2xl sm:text-3xl font-extrabold tabular-nums text-emerald-300">
                {formatDurationHMS(elapsedSeconds)}
              </span>
            </div>
          )}

          {/* STEP 1 ACTION: JE SUIS ARRIVÉ */}
          {mission.status === 'accepted' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-600">
                Étape 1 : Vous disposez de toutes les coordonnées du client ci-dessus. Une fois sur place, confirmez votre arrivée.
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleConfirmArrival}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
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

          {/* STEP 2 ACTION: DÉMARRER LE SERVICE + CHRONOMÈTRE */}
          {mission.status === 'arrived' && (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-600">
                {isMultiVehicleMission
                  ? `Étape 2 : Lancez le service pour afficher le Véhicule 1 sur ${totalDeclaredVehicles} et démarrer le chronomètre.`
                  : 'Étape 2 : Lancez le service pour déclencher le chronomètre en direct.'}
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleStartService}
                className="w-full min-h-[56px] rounded-2xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <Play className="w-5 h-5" />
                    <span>
                      {isMultiVehicleMission
                        ? `Démarrer le lavage (${totalDeclaredVehicles} véhicules)`
                        : 'Démarrer le service'}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* STEP 3 ACTION: TERMINER LE VÉHICULE COURANT OU LE SERVICE */}
          {mission.status === 'in_progress' && (
            <div className="space-y-3">
              {currentVehicle && isMultiVehicleMission && (
                <div className="rounded-2xl border-2 border-[#0052D4]/30 bg-sky-50/70 p-4 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#0052D4]">
                      En cours · Véhicule {currentVehiclePos} sur {totalActiveVehicles}
                    </p>
                    <span className="font-mono text-xs font-extrabold text-emerald-700">
                      Part véhicule : +{formatFCFA(currentVehicle.providerShare)}
                    </span>
                  </div>
                  <p className="text-sm font-extrabold text-slate-900">
                    {currentVehicle.vehicleType} — {currentVehicle.vehicleModel || 'Standard'}
                    {currentVehicle.vehicleColor ? ` (${currentVehicle.vehicleColor})` : ''}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                    <span className="font-mono font-bold text-[#0052D4]">
                      Plaque : {currentVehicle.vehiclePlate || 'Non renseignée'}
                    </span>
                    <span>·</span>
                    <span className="font-bold">
                      {currentVehicle.isUrgent ? '⚡ Formule Urgente' : 'Formule Standard'}
                    </span>
                  </div>
                  {currentVehicle.notes && (
                    <p className="text-xs text-slate-600 bg-white rounded-lg border border-sky-100 px-2.5 py-1.5">
                      Note client : {currentVehicle.notes}
                    </p>
                  )}
                </div>
              )}

              {!hasRemainingAfterCurrent && !isPaidOnline && (
                <div className="rounded-xl bg-orange-50 border border-orange-300 p-3.5 text-xs font-semibold text-orange-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                  <span>
                    Paiement en attente du client : vos{' '}
                    <strong className="font-mono">+{formatFCFA(mission.providerShare)}</strong> seront crédités automatiquement sur votre Wallet dès validation du paiement Money Fusion.
                  </span>
                </div>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleFinishWork}
                className="w-full min-h-[56px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2.5 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    <span>
                      {currentVehicle && hasRemainingAfterCurrent
                        ? `Terminer ce véhicule (Véhicule ${currentVehiclePos} sur ${totalActiveVehicles})`
                        : currentVehicle && isMultiVehicleMission
                          ? isPaidOnline
                            ? `Terminer le dernier véhicule (+${formatFCFA(mission.providerShare)})`
                            : 'Terminer le dernier véhicule (Paiement en attente)'
                          : isPaidOnline
                            ? `Terminer le service (+${formatFCFA(mission.providerShare)})`
                            : 'Terminer le service (Paiement en attente du client)'}
                    </span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
