import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  CalendarCheck,
  User,
  Car,
  Sparkles,
  MapPin,
  Phone,
  Lock,
  ShieldCheck,
  KeyRound,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  LogOut,
  Copy,
  Check,
  Smartphone,
  UserCheck,
  ExternalLink,
  Gift,
  HelpCircle,
  Calendar,
  Save,
  X,
  Timer,
  LocateFixed,
  AlertTriangle,
  RefreshCw,
  Star,
  Navigation,
  Settings,
  ShieldAlert,
  Monitor,
  Zap,
  MessageCircle,
  Camera,
  Upload,
  Trash2,
  Plus,
  Pencil,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DraftOrderVehicle,
  HomeServiceType,
  HomeUserAccount,
  ORDER_VEHICLE_TYPES,
  OrderVehicleType,
  STANDARD_WASH_MINUTES,
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  ServiceOrder,
  URGENT_CAR_WASH_DEFAULT,
  URGENT_WASH_MINUTES,
  formatDurationHMS,
  formatFCFA,
  isServiceAvailableInConfig
} from '../../types/homeServices';
import {
  confirmPendingOrderOnlinePayment,
  createPaidServiceOrder,
  savePendingOrderCheckoutRef,
  saveUserSecretPin,
  submitOrderRating,
  subscribeToClientOrders,
  updateClientVehicleProfile,
  updateUserPhoneAndName
} from '../../lib/homeServicesDb';
import { compressVehicleImageToBase64 } from '../../lib/vehicleImage';
import {
  computeFinalInterventionSchedule,
  getSelectableSlotsForDate,
  getSmartSchedulingState
} from '../../lib/smartScheduling';
import {
  GeolocationErrorCode,
  GpsPermissionState,
  HIGH_ACCURACY_GEO_OPTIONS,
  detectClientPlatform,
  queryGeolocationPermissionState,
  reverseGeocodeNominatim
} from '../../lib/geolocation';
import { auth } from '../../lib/firebase';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { isPhoneAuthEmail } from '../../lib/secretPin';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { SecretPinSetupForm } from './SecretPinSetupForm';
import { BookingStatus3DScene, BookingVisualStatus } from './BookingStatus3DScene';
import { LeafletLocationPicker } from './LeafletLocationPicker';
import { OrderVehicleChecklist } from './OrderVehicleChecklist';

function mapOrderStatusTo3D(status?: ServiceOrder['status']): BookingVisualStatus {
  switch (status) {
    case 'pending':
    case 'paid_pending_dispatch':
      return 'pending';
    case 'accepted':
    case 'arrived':
      return 'accepted';
    case 'in_progress':
      return 'in_progress';
    case 'completed':
      return 'completed';
    default:
      return 'welcome';
  }
}

interface ClientSpaceViewProps {
  account: HomeUserAccount;
  onSignOut: () => void;
  onSwitchAdminView?: () => void;
}

type ClientTab = 'home' | 'bookings' | 'profile';
type BookingFilter = 'all' | 'active' | 'completed';

interface CartVehicleDraft extends DraftOrderVehicle {
  localId: string;
}

function formatEstimatedMinutesLabel(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  if (safe < 60) return `${safe} min`;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return mins === 0 ? `${hours}h` : `${hours}h ${String(mins).padStart(2, '0')} min`;
}

const QUICK_NEIGHBORHOODS = [
  'Almadies',
  'Plateau',
  'Mermoz',
  'Sacré-Cœur',
  'Ngor',
  'Yoff',
  'Ouakam',
  'Liberté 6'
];

const QUICK_REVIEW_TAGS = ['Ponctuel', 'Travail impeccable', 'Poli & respectueux'];

export const ClientSpaceView: React.FC<ClientSpaceViewProps> = ({
  account,
  onSignOut,
  onSwitchAdminView
}) => {
  const [activeTab, setActiveTab] = useState<ClientTab>('home');
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('all');

  const [selectedService, setSelectedService] = useState<HomeServiceType>('car_wash');
  const [isUrgentWash, setIsUrgentWash] = useState(false);
  const [cartVehicles, setCartVehicles] = useState<CartVehicleDraft[]>(() => [
    {
      localId: `veh-${Date.now()}-1`,
      vehicleType: 'Berline',
      washOption: 'standard',
      vehicleModel: account.vehicleModel || '',
      vehicleColor: '',
      vehiclePlate: account.vehiclePlate || '',
      vehiclePhotoBase64: account.vehiclePhotoBase64 || '',
      notes: ''
    }
  ]);
  const [expandedVehicleId, setExpandedVehicleId] = useState<string | null>(() => null);
  const [uploadingCartVehicleId, setUploadingCartVehicleId] = useState<string | null>(null);
  const hasEditedFirstVehicleRef = useRef(false);
  const [neighborhood, setNeighborhood] = useState('');
  const [detectedNeighborhood, setDetectedNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [landmark, setLandmark] = useState('');
  const [serviceDetail, setServiceDetail] = useState('');
  const [nowTick, setNowTick] = useState<Date>(() => new Date());
  const initialSchedule = getSmartSchedulingState();
  const [scheduleMode, setScheduleMode] = useState<'now' | 'later'>(() =>
    initialSchedule.isImmediateAllowed ? 'now' : 'later'
  );
  const [scheduledDate, setScheduledDate] = useState<string>(initialSchedule.defaultDate);
  const [scheduledSlot, setScheduledSlot] = useState<string>(
    () => getSelectableSlotsForDate(initialSchedule.defaultDate)[0] || '07:00'
  );
  const [phone, setPhone] = useState(account.phone || '');

  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [copiedReferral, setCopiedReferral] = useState(false);

  // Star rating modal state
  const [dismissedRatingOrderIds, setDismissedRatingOrderIds] = useState<string[]>([]);
  const [explicitRatingOrderId, setExplicitRatingOrderId] = useState<string | null>(null);
  const [ratingStars, setRatingStars] = useState<number>(0);
  const [selectedReviewTags, setSelectedReviewTags] = useState<string[]>([]);
  const [submittingRating, setSubmittingRating] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);

  // Profile & Vehicle settings
  const [profileName, setProfileName] = useState(account.displayName || '');
  const [profilePhone, setProfilePhone] = useState(account.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileVehiclePlate, setProfileVehiclePlate] = useState(account.vehiclePlate || '');
  const [profileVehicleModel, setProfileVehicleModel] = useState(account.vehicleModel || '');
  const [profileVehiclePhoto, setProfileVehiclePhoto] = useState(account.vehiclePhotoBase64 || '');
  const [compressingVehiclePhoto, setCompressingVehiclePhoto] = useState(false);
  const [savingVehicleProfile, setSavingVehicleProfile] = useState(false);
  const vehicleFileInputRef = useRef<HTMLInputElement | null>(null);

  const [isInitiating, setIsInitiating] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [geocodingAddress, setGeocodingAddress] = useState(false);
  const [gpsPermission, setGpsPermission] = useState<GpsPermissionState>('checking');
  const [gpsErrorCode, setGpsErrorCode] = useState<GeolocationErrorCode | null>(null);
  const [gpsErrorDetail, setGpsErrorDetail] = useState<string | null>(null);
  const [showLocationSettingsModal, setShowLocationSettingsModal] = useState(false);
  const [gpsSource, setGpsSource] = useState<'gps' | 'manual' | null>(null);
  const [clientCoords, setClientCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const clientPlatform = useMemo(() => detectClientPlatform(), []);

  interface CheckoutSessionState {
    mode: 'moneyfusion' | 'sandbox';
    transactionId: string;
    token?: string;
    serverToken?: string;
    checkoutUrl?: string;
    amount: number;
    serviceType: HomeServiceType;
    isUrgent?: boolean;
    standardCount?: number;
    urgentCount?: number;
    paymentMethodLabel: string;
    existingOrderId?: string;
    draftOrder?: {
      clientName: string;
      clientPhone: string;
      neighborhood: string;
      address: string;
      landmark?: string;
      clientLat?: number;
      clientLng?: number;
      serviceType: HomeServiceType;
      isUrgent?: boolean;
      serviceDetail: string;
      scheduledAt: string;
      scheduledDate?: string;
      scheduledTime?: string;
    };
  }

  const [checkoutSession, setCheckoutSession] = useState<CheckoutSessionState | null>(null);
  const [backgroundSession, setBackgroundSession] = useState<{
    session: CheckoutSessionState;
    startedAt: number;
  } | null>(null);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);
  const [focusedOrderId, setFocusedOrderId] = useState<string | null>(null);
  const [preview3DStatus, setPreview3DStatus] = useState<BookingVisualStatus | null>(null);

  const verifyingLockRef = useRef(false);
  const inFlightOrderChecksRef = useRef<Set<string>>(new Set());
  const lastOrderCheckAtRef = useRef<Map<string, number>>(new Map());
  const handledReturnUrlRef = useRef(false);
  const lastGeocodedCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  const gpsSourceRef = useRef<'gps' | 'manual' | null>(null);
  const hasAttemptedGpsRef = useRef(false);
  const capturingGpsRef = useRef(false);
  const isMountedRef = useRef(true);
  const clientCoordsRef = useRef<{ lat: number; lng: number } | null>(null);
  clientCoordsRef.current = clientCoords;

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const checkoutStorageKey = `dokya_pending_hs_checkout_${account.uid}`;

  const persistCheckoutSession = useCallback(
    (session: CheckoutSessionState | null, clearTxId?: string) => {
      if (typeof window === 'undefined') return;
      try {
        if (session) {
          window.localStorage.setItem(checkoutStorageKey, JSON.stringify(session));
          if (session.transactionId) {
            window.localStorage.setItem(
              `dokya_pending_hs_tx_${session.transactionId}`,
              JSON.stringify(session)
            );
          }
          if (session.token && session.token !== session.transactionId) {
            window.localStorage.setItem(
              `dokya_pending_hs_tx_${session.token}`,
              JSON.stringify(session)
            );
          }
        } else {
          const existingRaw = window.localStorage.getItem(checkoutStorageKey);
          if (existingRaw) {
            try {
              const prev = JSON.parse(existingRaw) as CheckoutSessionState;
              if (prev.transactionId) {
                window.localStorage.removeItem(`dokya_pending_hs_tx_${prev.transactionId}`);
              }
              if (prev.token) {
                window.localStorage.removeItem(`dokya_pending_hs_tx_${prev.token}`);
              }
            } catch {
              // ignore malformed JSON
            }
          }
          if (clearTxId) {
            window.localStorage.removeItem(`dokya_pending_hs_tx_${clearTxId}`);
          }
          window.localStorage.removeItem(checkoutStorageKey);
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    [checkoutStorageKey]
  );

  const readPersistedCheckoutSession = useCallback(
    (txOrToken?: string): CheckoutSessionState | null => {
      if (typeof window === 'undefined') return null;
      try {
        const raw = window.localStorage.getItem(checkoutStorageKey);
        if (raw) return JSON.parse(raw) as CheckoutSessionState;
        if (txOrToken) {
          const fallbackRaw = window.localStorage.getItem(`dokya_pending_hs_tx_${txOrToken}`);
          if (fallbackRaw) return JSON.parse(fallbackRaw) as CheckoutSessionState;
        }
        return null;
      } catch {
        return null;
      }
    },
    [checkoutStorageKey]
  );

  const firstName = (account.displayName || 'Client').trim().split(' ')[0];
  const initials = (account.displayName || 'CL')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');
  const referralCode = account.referralCode || `DOK-${account.uid.slice(0, 6).toUpperCase()}`;

  useEffect(() => {
    if (account.phone && !phone) setPhone(account.phone);
    setProfileName(account.displayName || '');
    setProfilePhone(account.phone || '');
    setProfileVehiclePlate(account.vehiclePlate || '');
    setProfileVehicleModel(account.vehicleModel || '');
    setProfileVehiclePhoto(account.vehiclePhotoBase64 || '');
    if (selectedService === 'car_wash' && !serviceDetail && account.vehicleModel) {
      setServiceDetail(account.vehicleModel);
    }
    if (!hasEditedFirstVehicleRef.current) {
      setCartVehicles((prev) => {
        if (prev.length !== 1) return prev;
        const first = prev[0];
        if (first.vehicleModel || first.vehiclePlate || first.vehiclePhotoBase64) return prev;
        if (!account.vehicleModel && !account.vehiclePlate && !account.vehiclePhotoBase64) return prev;
        return [
          {
            ...first,
            vehicleModel: account.vehicleModel || '',
            vehiclePlate: account.vehiclePlate || '',
            vehiclePhotoBase64: account.vehiclePhotoBase64 || ''
          }
        ];
      });
    }
  }, [
    account.displayName,
    account.phone,
    account.vehiclePlate,
    account.vehicleModel,
    account.vehiclePhotoBase64,
    phone,
    selectedService,
    serviceDetail
  ]);

  useEffect(() => {
    const refreshClock = () => setNowTick(new Date());
    const intervalId = window.setInterval(refreshClock, 30000);
    window.addEventListener('focus', refreshClock);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshClock);
    };
  }, []);

  const schedulingState = useMemo(() => getSmartSchedulingState(nowTick), [nowTick]);

  const selectableSlots = useMemo(
    () => getSelectableSlotsForDate(scheduledDate, nowTick),
    [scheduledDate, nowTick]
  );

  useEffect(() => {
    if (!schedulingState.isImmediateAllowed && scheduleMode === 'now') {
      setScheduleMode('later');
    }
  }, [schedulingState.isImmediateAllowed, scheduleMode]);

  useEffect(() => {
    if (!scheduledDate || scheduledDate < schedulingState.minAllowedDate) {
      setScheduledDate(schedulingState.defaultDate);
    }
  }, [scheduledDate, schedulingState.minAllowedDate, schedulingState.defaultDate]);

  useEffect(() => {
    if (selectableSlots.length === 0) {
      if (scheduledDate !== schedulingState.tomorrowStr) {
        setScheduledDate(schedulingState.tomorrowStr);
      }
      return;
    }
    if (!selectableSlots.includes(scheduledSlot)) {
      setScheduledSlot(selectableSlots[0]);
    }
  }, [selectableSlots, scheduledSlot, scheduledDate, schedulingState.tomorrowStr]);

  const computedSchedule = useMemo(
    () =>
      computeFinalInterventionSchedule({
        mode: scheduleMode,
        selectedDate: scheduledDate,
        selectedSlot: scheduledSlot,
        now: nowTick
      }),
    [scheduleMode, scheduledDate, scheduledSlot, nowTick]
  );

  useEffect(() => {
    const unsub = subscribeToClientOrders(account.uid, (list) => {
      setOrders(list);
    });
    return () => unsub();
  }, [account.uid]);

  const pendingRatingOrder = useMemo(() => {
    if (explicitRatingOrderId) {
      const explicit = orders.find(
        (o) => o.id === explicitRatingOrderId && o.status === 'completed' && o.rated !== true
      );
      if (explicit) return explicit;
    }
    return (
      orders.find(
        (o) =>
          o.status === 'completed' &&
          o.rated !== true &&
          !dismissedRatingOrderIds.includes(o.id)
      ) || null
    );
  }, [orders, explicitRatingOrderId, dismissedRatingOrderIds]);

  useEffect(() => {
    if (pendingRatingOrder) {
      setRatingStars(0);
      setSelectedReviewTags([]);
      setRatingError(null);
      setSuccessMsg((prev) =>
        prev && prev.includes(pendingRatingOrder.id) && prev.includes('diffusée') ? null : prev
      );
    }
  }, [pendingRatingOrder?.id]);

  const { pricing: livePricing, catalog: dynamicCatalog } = useDynamicPricing();
  const activeCatalog = dynamicCatalog[selectedService];
  const urgentCarWashPricing = livePricing.car_wash_urgent || URGENT_CAR_WASH_DEFAULT;

  const carWashCartSummary = useMemo(() => {
    let standardCount = 0;
    let urgentCount = 0;
    let totalAmount = 0;
    let totalMinutes = 0;
    const missingIdIndices: number[] = [];

    cartVehicles.forEach((v, idx) => {
      const isUrg = v.washOption === 'urgent';
      if (isUrg) urgentCount += 1;
      else standardCount += 1;
      totalAmount += isUrg ? urgentCarWashPricing.clientPrice : livePricing.car_wash.clientPrice;
      totalMinutes += isUrg ? URGENT_WASH_MINUTES : STANDARD_WASH_MINUTES;
      const hasId =
        Boolean(v.vehicleModel.trim()) ||
        Boolean(v.vehicleColor.trim()) ||
        Boolean(v.vehiclePlate.trim());
      if (!hasId) {
        missingIdIndices.push(idx + 1);
      }
    });

    const vehicleCount = cartVehicles.length;
    const isGroupOrder = vehicleCount >= 2;
    const isAllUrgent = urgentCount > 0 && standardCount === 0;
    return {
      vehicleCount,
      standardCount,
      urgentCount,
      totalAmount,
      totalMinutes,
      isGroupOrder,
      isAllUrgent,
      missingIdIndices,
      requiresIdentification: isGroupOrder && missingIdIndices.length > 0
    };
  }, [cartVehicles, livePricing.car_wash.clientPrice, urgentCarWashPricing.clientPrice]);

  const isUrgentSelected =
    selectedService === 'car_wash' && (carWashCartSummary.isAllUrgent || isUrgentWash);
  const effectiveOrderPrice =
    selectedService === 'car_wash'
      ? carWashCartSummary.totalAmount
      : activeCatalog.clientPrice;
  const effectiveOrderTitle =
    selectedService === 'car_wash'
      ? carWashCartSummary.isGroupOrder
        ? `Lavage Auto Groupé (${carWashCartSummary.vehicleCount} véhicules)`
        : carWashCartSummary.isAllUrgent
          ? 'Lavage Auto Urgent ⚡'
          : activeCatalog.name
      : activeCatalog.name;
  const isCarWashAvailable = isServiceAvailableInConfig(livePricing, 'car_wash');
  const isHomeCleaningAvailable = isServiceAvailableInConfig(livePricing, 'home_cleaning');
  const isSelectedServiceAvailable = isServiceAvailableInConfig(livePricing, selectedService);
  const maintenanceMessage =
    livePricing.maintenance_message?.trim() || DEFAULT_MAINTENANCE_MESSAGE;
  const activeOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'pending' ||
          o.status === 'paid_pending_dispatch' ||
          o.status === 'accepted' ||
          o.status === 'arrived' ||
          o.status === 'in_progress'
      ).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (bookingFilter === 'all') return orders;
    if (bookingFilter === 'active') {
      return orders.filter(
        (o) =>
          o.status === 'pending' ||
          o.status === 'paid_pending_dispatch' ||
          o.status === 'accepted' ||
          o.status === 'arrived' ||
          o.status === 'in_progress'
      );
    }
    return orders.filter((o) => o.status === 'completed' || o.status === 'cancelled_refunded');
  }, [orders, bookingFilter]);

  // Determine the live Firestore order driving the evolving 3D stage
  const featuredOrder = useMemo(() => {
    if (focusedOrderId) {
      const explicit = orders.find((o) => o.id === focusedOrderId);
      if (explicit && explicit.status !== 'cancelled_refunded') {
        return explicit;
      }
    }
    const inProgress = orders.find((o) => o.status === 'in_progress');
    if (inProgress) return inProgress;

    const acceptedOrArrived = orders.find((o) => o.status === 'accepted' || o.status === 'arrived');
    if (acceptedOrArrived) return acceptedOrArrived;

    const pending = orders.find(
      (o) => o.status === 'pending' || o.status === 'paid_pending_dispatch'
    );
    if (pending) return pending;

    const recentlyCompleted = orders.find((o) => {
      if (o.status !== 'completed') return false;
      if (activeTab === 'bookings') return true;
      const completedTime = o.completedAt ? Date.parse(o.completedAt) : NaN;
      return !Number.isNaN(completedTime) && Date.now() - completedTime < 30 * 60 * 1000;
    });
    return recentlyCompleted || null;
  }, [orders, focusedOrderId, activeTab]);

  const liveVisualStatus: BookingVisualStatus = featuredOrder
    ? mapOrderStatusTo3D(featuredOrder.status)
    : 'welcome';
  const effectiveVisualStatus: BookingVisualStatus = preview3DStatus || liveVisualStatus;
  const effectiveServiceType: HomeServiceType = featuredOrder?.serviceType || selectedService;

  const runReverseGeocode = useCallback(
    async (lat: number, lng: number, force = false) => {
      const prev = lastGeocodedCoordsRef.current;
      if (
        !force &&
        prev &&
        Math.abs(lat - prev.lat) < 0.00025 &&
        Math.abs(lng - prev.lng) < 0.00025
      ) {
        return;
      }
      lastGeocodedCoordsRef.current = { lat, lng };
      setGeocodingAddress(true);
      try {
        const place = await reverseGeocodeNominatim(lat, lng);
        if (place.neighborhood) {
          setDetectedNeighborhood(place.neighborhood);
          setNeighborhood(place.neighborhood);
        }
        if (place.address) {
          setAddress(place.address);
        }
      } catch {
        // Fallback: keep user editable neighborhood/address if Nominatim is unreachable
      } finally {
        setGeocodingAddress(false);
      }
    },
    []
  );

  const requestHighAccuracyGps = useCallback(
    (options?: { showFeedback?: boolean; forceGeocode?: boolean }) => {
      hasAttemptedGpsRef.current = true;
      if (typeof navigator === 'undefined' || !navigator.geolocation) {
        setGpsPermission('unsupported');
        setGpsErrorCode('UNSUPPORTED');
        setGpsErrorDetail('La géolocalisation GPS n’est pas disponible sur cet appareil.');
        return;
      }
      capturingGpsRef.current = true;
      setCapturingGps(true);
      setGpsErrorDetail(null);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          capturingGpsRef.current = false;
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          gpsSourceRef.current = 'gps';
          setGpsSource('gps');
          setGpsPermission('granted');
          setGpsErrorCode(null);
          setGpsErrorDetail(null);
          setShowLocationSettingsModal(false);
          setClientCoords({ lat, lng });
          setCapturingGps(false);
          void runReverseGeocode(lat, lng, options?.forceGeocode ?? true);
          if (options?.showFeedback) {
            setSuccessMsg('Position GPS haute précision mise à jour.');
          }
        },
        (err) => {
          capturingGpsRef.current = false;
          setCapturingGps(false);
          if (err.code === err.PERMISSION_DENIED || err.code === 1) {
            setGpsPermission('denied');
            setGpsErrorCode('PERMISSION_DENIED');
            setGpsErrorDetail(
              'Votre navigateur ou votre téléphone bloque l’accès à votre position.'
            );
            setShowLocationSettingsModal(true);
          } else if (err.code === err.POSITION_UNAVAILABLE || err.code === 2) {
            const msg =
              'Signal GPS indisponible pour le moment. Vérifiez que la localisation de votre appareil est activée puis réessayez.';
            setGpsErrorCode('POSITION_UNAVAILABLE');
            setGpsErrorDetail(msg);
            if (options?.showFeedback && clientCoordsRef.current) setErrorMsg(msg);
          } else if (err.code === err.TIMEOUT || err.code === 3) {
            const msg =
              'Délai de détection GPS dépassé. Vérifiez que la localisation est activée sur votre téléphone puis réessayez.';
            setGpsErrorCode('TIMEOUT');
            setGpsErrorDetail(msg);
            if (options?.showFeedback && clientCoordsRef.current) setErrorMsg(msg);
          } else {
            const msg =
              'Impossible d’obtenir votre position GPS exacte pour le moment. Réessayez.';
            setGpsErrorCode('POSITION_UNAVAILABLE');
            setGpsErrorDetail(msg);
            if (options?.showFeedback && clientCoordsRef.current) setErrorMsg(msg);
          }
        },
        HIGH_ACCURACY_GEO_OPTIONS
      );
    },
    [runReverseGeocode]
  );

  const handleCaptureGps = useCallback(() => {
    setErrorMsg(null);
    requestHighAccuracyGps({ showFeedback: true, forceGeocode: true });
  }, [requestHighAccuracyGps]);

  // Check geolocation permission on mount, react to settings changes, and auto-resume when user returns to page
  useEffect(() => {
    let active = true;
    let permissionStatusRef: PermissionStatus | null = null;
    let handlePermChange: (() => void) | null = null;

    void queryGeolocationPermissionState().then((state) => {
      if (!active) return;
      setGpsPermission(state);
      if (state === 'granted') {
        requestHighAccuracyGps({ forceGeocode: true });
      } else if (state === 'denied') {
        hasAttemptedGpsRef.current = true;
        setGpsErrorCode('PERMISSION_DENIED');
        setGpsErrorDetail(
          'Votre navigateur ou votre téléphone bloque l’accès à votre position.'
        );
        setShowLocationSettingsModal(true);
      }
    });

    if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
      navigator.permissions
        .query({ name: 'geolocation' as PermissionName })
        .then((status) => {
          if (!active) return;
          permissionStatusRef = status;
          handlePermChange = () => {
            if (!active) return;
            const nextState = status.state as GpsPermissionState;
            setGpsPermission(nextState);
            if (nextState === 'granted') {
              setGpsErrorCode(null);
              setGpsErrorDetail(null);
              setShowLocationSettingsModal(false);
              requestHighAccuracyGps({ forceGeocode: true });
            } else if (nextState === 'denied') {
              hasAttemptedGpsRef.current = true;
              setGpsErrorCode('PERMISSION_DENIED');
              setShowLocationSettingsModal(true);
            }
          };
          status.addEventListener?.('change', handlePermChange);
        })
        .catch(() => {});
    }

    const handleReturnToPage = () => {
      if (!active || clientCoordsRef.current || capturingGpsRef.current) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

      void queryGeolocationPermissionState().then((state) => {
        if (!active || clientCoordsRef.current || capturingGpsRef.current) return;
        setGpsPermission(state);
        if (state === 'granted' || hasAttemptedGpsRef.current) {
          requestHighAccuracyGps({ forceGeocode: true });
        }
      });
    };

    window.addEventListener('focus', handleReturnToPage);
    document.addEventListener('visibilitychange', handleReturnToPage);

    return () => {
      active = false;
      window.removeEventListener('focus', handleReturnToPage);
      document.removeEventListener('visibilitychange', handleReturnToPage);
      if (permissionStatusRef && handlePermChange) {
        permissionStatusRef.removeEventListener?.('change', handlePermChange);
      }
    };
  }, [requestHighAccuracyGps]);

  // Live watchPosition while client is preparing an order on Home tab
  useEffect(() => {
    if (
      activeTab !== 'home' ||
      gpsPermission !== 'granted' ||
      typeof navigator === 'undefined' ||
      !navigator.geolocation
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (gpsSourceRef.current === 'manual') return;
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setClientCoords({ lat, lng });
        void runReverseGeocode(lat, lng, false);
      },
      () => {
        // Keep last valid coords on transient watch timeouts
      },
      HIGH_ACCURACY_GEO_OPTIONS
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [activeTab, gpsPermission, runReverseGeocode]);

  const handleMapCoordsChange = useCallback(
    (coords: { lat: number; lng: number }, source: 'manual' | 'recenter') => {
      gpsSourceRef.current = source === 'manual' ? 'manual' : 'gps';
      setGpsSource(source === 'manual' ? 'manual' : 'gps');
      setClientCoords(coords);
      void runReverseGeocode(coords.lat, coords.lng, true);
    },
    [runReverseGeocode]
  );

    const handleAddCartVehicle = () => {
      if (cartVehicles.length >= 20) {
        setErrorMsg('Maximum 20 véhicules autorisés par commande.');
        return;
      }
      const nextId = `veh-${Date.now()}-${cartVehicles.length + 1}`;
      setCartVehicles((prev) => [
        ...prev,
        {
          localId: nextId,
          vehicleType: 'Berline',
          washOption: 'standard',
          vehicleModel: '',
          vehicleColor: '',
          vehiclePlate: '',
          vehiclePhotoBase64: '',
          notes: ''
        }
      ]);
      setExpandedVehicleId(nextId);
      setErrorMsg(null);
    };

    const handleUpdateCartVehicle = (
      localId: string,
      patch: Partial<CartVehicleDraft>
    ) => {
      hasEditedFirstVehicleRef.current = true;
      setCartVehicles((prev) =>
        prev.map((item) => (item.localId === localId ? { ...item, ...patch } : item))
      );
    };

    const handleRemoveCartVehicle = (localId: string) => {
      if (cartVehicles.length <= 1) return;
      setCartVehicles((prev) => prev.filter((item) => item.localId !== localId));
      if (expandedVehicleId === localId) {
        setExpandedVehicleId(null);
      }
    };

    const handleCartVehiclePhotoUpload = async (
      localId: string,
      e: React.ChangeEvent<HTMLInputElement>
    ) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      setUploadingCartVehicleId(localId);
      setErrorMsg(null);
      try {
        const compressed = await compressVehicleImageToBase64(file);
        handleUpdateCartVehicle(localId, { vehiclePhotoBase64: compressed });
      } catch (err: any) {
        setErrorMsg(err?.message || 'Impossible de compresser la photo du véhicule.');
      } finally {
        setUploadingCartVehicleId(null);
      }
    };

    const handleStartCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isSelectedServiceAvailable) {
      setErrorMsg(
        `Le service ${activeCatalog.name} est temporairement indisponible : ${maintenanceMessage}`
      );
      return;
    }

    if (selectedService === 'car_wash' && carWashCartSummary.requiresIdentification) {
      const firstMissingIdx = carWashCartSummary.missingIdIndices[0] - 1;
      const missingTarget = cartVehicles[firstMissingIdx];
      if (missingTarget) {
        setExpandedVehicleId(missingTarget.localId);
      }
      setErrorMsg(
        `Commande groupée : renseignez au moins la marque/modèle, la couleur ou la plaque d’immatriculation pour chaque véhicule (Véhicule #${carWashCartSummary.missingIdIndices.join(', #')}).`
      );
      return;
    }

    if (!clientCoords || !Number.isFinite(clientCoords.lat) || !Number.isFinite(clientCoords.lng)) {
      setErrorMsg(
        'Votre position GPS est obligatoire pour trouver un prestataire et le guider jusqu’à votre porte. Appuyez sur « Partager votre position ».'
      );
      requestHighAccuracyGps({ forceGeocode: true });
      return;
    }
    if (neighborhood.trim().length < 2) {
      setErrorMsg('Veuillez indiquer votre quartier.');
      return;
    }
    if (address.trim().length < 3) {
      setErrorMsg('Veuillez préciser votre adresse exacte.');
      return;
    }
    if (phone.trim().length < 6) {
      setErrorMsg('Veuillez renseigner un numéro de téléphone joignable.');
      return;
    }

    const freshNow = new Date();
    const freshState = getSmartSchedulingState(freshNow);
    const effectiveMode: 'now' | 'later' =
      scheduleMode === 'now' && freshState.isImmediateAllowed ? 'now' : 'later';
    const finalSchedule = computeFinalInterventionSchedule({
      mode: effectiveMode,
      selectedDate: scheduledDate,
      selectedSlot: scheduledSlot,
      now: freshNow
    });

    if (effectiveMode === 'later') {
      const slotsForTargetDate = getSelectableSlotsForDate(finalSchedule.scheduledDate, freshNow);
      if (slotsForTargetDate.length === 0) {
        setErrorMsg(
          'Nos prestataires interviennent de 07h00 à 20h00. Planifiez votre intervention pour demain.'
        );
        return;
      }
    }

    setIsInitiating(true);
    try {
      const firstCartVehicle = cartVehicles[0];
      const resolvedModel =
        selectedService === 'car_wash'
          ? firstCartVehicle?.vehicleModel.trim() ||
            account.vehicleModel?.trim() ||
            'Véhicule standard'
          : serviceDetail.trim() || 'Logement standard';

      const cleanVehiclesPayload: DraftOrderVehicle[] | undefined =
        selectedService === 'car_wash'
          ? cartVehicles.map(({ localId: _localId, ...rest }) => ({
              ...rest,
              vehicleModel: rest.vehicleModel.trim(),
              vehicleColor: rest.vehicleColor.trim(),
              vehiclePlate: rest.vehiclePlate.trim().toUpperCase(),
              notes: (rest.notes || '').trim()
            }))
          : undefined;

      const { orderId } = await createPaidServiceOrder({
        clientId: account.uid,
        clientName: account.displayName,
        clientPhone: phone.trim(),
        neighborhood: neighborhood.trim(),
        address: address.trim(),
        landmark: landmark.trim(),
        clientLat: clientCoords.lat,
        clientLng: clientCoords.lng,
        serviceType: selectedService,
        isUrgent: isUrgentSelected,
        serviceDetail: resolvedModel,
        vehiclePlate:
          selectedService === 'car_wash'
            ? (firstCartVehicle?.vehiclePlate || account.vehiclePlate || '').trim()
            : '',
        vehicleModel: selectedService === 'car_wash' ? resolvedModel : '',
        vehiclePhotoBase64:
          selectedService === 'car_wash'
            ? firstCartVehicle?.vehiclePhotoBase64 || account.vehiclePhotoBase64 || ''
            : '',
        vehicles: cleanVehiclesPayload,
        scheduledAt: finalSchedule.scheduledAt,
        scheduledDate: finalSchedule.scheduledDate,
        scheduledTime: finalSchedule.scheduledTime,
        hasPaidOnline: false,
        paymentMethod: 'Wave / Orange Money (après acceptation)',
        paymentRef: 'UNPAID_AFTER_ACCEPT'
      });

      setLandmark('');
      setServiceDetail('');
      setIsUrgentWash(false);
      hasEditedFirstVehicleRef.current = false;
      const freshId = `veh-${Date.now()}-1`;
      setCartVehicles([
        {
          localId: freshId,
          vehicleType: 'Berline',
          washOption: 'standard',
          vehicleModel: account.vehicleModel || '',
          vehicleColor: '',
          vehiclePlate: account.vehiclePlate || '',
          vehiclePhotoBase64: account.vehiclePhotoBase64 || '',
          notes: ''
        }
      ]);
      setExpandedVehicleId(null);
      setFocusedOrderId(orderId);
      setActiveTab('bookings');
      setBookingFilter('all');
      setSuccessMsg(
        `Commande ${orderId} créée (${finalSchedule.scheduledAt}) ! Dès qu'un professionnel accepte votre demande, vous pourrez régler par Wave ou Orange Money.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de créer la commande.');
    } finally {
      setIsInitiating(false);
    }
  };

  const verifyAndFinalizeSession = useCallback(
    async (
      session: CheckoutSessionState,
      options?: { silent?: boolean }
    ): Promise<'paid' | 'pending' | 'failed' | 'locked'> => {
      if (verifyingLockRef.current) return 'locked';
      verifyingLockRef.current = true;
      if (!options?.silent) {
        setIsVerifying(true);
        setErrorMsg(null);
      }

      try {
        const sessionIsUrgent = Boolean(session.draftOrder?.isUrgent ?? session.isUrgent);
        const verifyRes = await fetch('/api/home-services/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            mode: session.mode,
            bookingId: session.existingOrderId || undefined,
            transactionId: session.transactionId,
            token: session.token,
            serverToken: session.serverToken,
            serviceType: session.serviceType,
            isUrgent: sessionIsUrgent,
            washOption: sessionIsUrgent ? 'urgent' : 'standard',
            ...(session.serviceType === 'car_wash' && session.standardCount !== undefined
              ? { standardCount: session.standardCount }
              : {}),
            ...(session.serviceType === 'car_wash' && session.urgentCount !== undefined
              ? { urgentCount: session.urgentCount }
              : {}),
            amount: session.amount,
            userId: account.uid
          })
        });
        const verifyRaw = await verifyRes.text();
        let verifyData: any = {};
        try {
          verifyData = verifyRaw ? JSON.parse(verifyRaw) : {};
        } catch {
          throw new Error(`Réponse de vérification invalide (HTTP ${verifyRes.status}).`);
        }

        if (!verifyRes.ok || !verifyData.paid) {
          if (verifyData.failed) {
            persistCheckoutSession(null, session.transactionId);
            setCheckoutSession(null);
            setBackgroundSession(null);
            setErrorMsg(verifyData.error || 'Le paiement a été annulé ou refusé par Money Fusion.');
            return 'failed';
          }
          if (!options?.silent) {
            setErrorMsg(verifyData.error || 'Le paiement n’a pas encore été confirmé par l’opérateur.');
          }
          return 'pending';
        }

        if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) {
          return 'pending';
        }

        if (session.existingOrderId) {
          await confirmPendingOrderOnlinePayment(session.existingOrderId, {
            paymentMethod: session.paymentMethodLabel,
            paymentRef: verifyData.paymentRef
          });
          const paidOrderId = session.existingOrderId;
          persistCheckoutSession(null, session.transactionId);
          setCheckoutSession(null);
          setBackgroundSession(null);
          setActiveTab('bookings');
          setBookingFilter('all');
          setSuccessMsg(
            `Paiement en ligne validé pour ${paidOrderId} ! Le séquestre est confirmé et le prestataire est crédité automatiquement.`
          );
          return 'paid';
        }

        const draft = session.draftOrder;
        const fallbackSchedule = computeFinalInterventionSchedule({
          mode: scheduleMode,
          selectedDate: scheduledDate,
          selectedSlot: scheduledSlot
        });
        const resolvedLat =
          typeof draft?.clientLat === 'number' && Number.isFinite(draft.clientLat)
            ? draft.clientLat
            : typeof clientCoords?.lat === 'number' && Number.isFinite(clientCoords.lat)
              ? clientCoords.lat
              : 14.7167;
        const resolvedLng =
          typeof draft?.clientLng === 'number' && Number.isFinite(draft.clientLng)
            ? draft.clientLng
            : typeof clientCoords?.lng === 'number' && Number.isFinite(clientCoords.lng)
              ? clientCoords.lng
              : -17.4677;

        const { orderId } = await createPaidServiceOrder({
          clientId: account.uid,
          clientName: draft?.clientName || account.displayName,
          clientPhone: draft?.clientPhone || phone.trim() || account.phone || '',
          neighborhood: draft?.neighborhood || neighborhood.trim() || 'Dakar',
          address: draft?.address || address.trim() || 'Adresse confirmée',
          landmark: draft?.landmark ?? landmark.trim(),
          clientLat: resolvedLat,
          clientLng: resolvedLng,
          serviceType: draft?.serviceType || session.serviceType,
          isUrgent: sessionIsUrgent,
          serviceDetail:
            draft?.serviceDetail ||
            serviceDetail.trim() ||
            (session.serviceType === 'car_wash' ? 'Véhicule standard' : 'Logement standard'),
          scheduledAt: draft?.scheduledAt || fallbackSchedule.scheduledAt,
          scheduledDate: draft?.scheduledDate || fallbackSchedule.scheduledDate,
          scheduledTime: draft?.scheduledTime || fallbackSchedule.scheduledTime,
          hasPaidOnline: true,
          paymentMethod: session.paymentMethodLabel,
          paymentRef: verifyData.paymentRef
        });

        persistCheckoutSession(null, session.transactionId);
        setCheckoutSession(null);
        setBackgroundSession(null);
        setLandmark('');
        setServiceDetail('');
        setIsUrgentWash(false);
        setActiveTab('bookings');
        setBookingFilter('all');
        setSuccessMsg(`Réservation ${orderId} confirmée ! Paiement en ligne validé (Séquestre OK).`);
        return 'paid';
      } catch (err: any) {
        if (!options?.silent) {
          setErrorMsg(err?.message || 'Erreur lors de la validation du paiement.');
        }
        return 'pending';
      } finally {
        verifyingLockRef.current = false;
        if (!options?.silent) {
          setIsVerifying(false);
        }
      }
    },
    [
      account.uid,
      account.displayName,
      account.phone,
      persistCheckoutSession,
      scheduleMode,
      scheduledDate,
      scheduledSlot,
      phone,
      neighborhood,
      address,
      landmark,
      clientCoords,
      serviceDetail
    ]
  );

  const handleCheckExistingOrderPayment = useCallback(
    async (
      order: ServiceOrder,
      options?: { silent?: boolean; throwOnPaidConfirmError?: boolean }
    ): Promise<boolean> => {
      const tokenToCheck = order.pendingPaymentToken || '';
      const txToCheck = order.pendingTxId || '';
      if (!tokenToCheck && !txToCheck) return false;

      if (!options?.silent) {
        setCheckingOrderId(order.id);
        setErrorMsg(null);
      }

      const stdCountForOrder =
        order.serviceType === 'car_wash'
          ? typeof order.standardCount === 'number'
            ? order.standardCount
            : order.isUrgent || order.washOption === 'urgent'
              ? 0
              : 1
          : 0;
      const urgCountForOrder =
        order.serviceType === 'car_wash'
          ? typeof order.urgentCount === 'number'
            ? order.urgentCount
            : order.isUrgent || order.washOption === 'urgent'
              ? 1
              : 0
          : 0;
      const liveOrderPriceForCheck =
        order.serviceType === 'home_cleaning'
          ? livePricing.home_cleaning.clientPrice
          : stdCountForOrder * livePricing.car_wash.clientPrice +
            urgCountForOrder * urgentCarWashPricing.clientPrice;
      const isPendingOrderCheck =
        order.paymentStatus !== 'paid' &&
        (order.hasPaidOnline !== true ||
          order.paymentStatus === 'unpaid' ||
          order.paymentStatus === 'pending') &&
        order.payoutDone !== true;

      try {
        const verifyRes = await fetch('/api/home-services/verify-payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            mode: 'moneyfusion',
            bookingId: order.id,
            transactionId: txToCheck || tokenToCheck,
            token: tokenToCheck || txToCheck,
            serviceType: order.serviceType,
            isUrgent: Boolean(order.isUrgent),
            washOption: order.washOption || (order.isUrgent ? 'urgent' : 'standard'),
            ...(order.serviceType === 'car_wash'
              ? { standardCount: stdCountForOrder, urgentCount: urgCountForOrder }
              : {}),
            amount: isPendingOrderCheck ? liveOrderPriceForCheck : order.totalAmount,
            userId: account.uid
          })
        });
        const verifyRaw = await verifyRes.text();
        const verifyData = verifyRaw ? JSON.parse(verifyRaw) : {};

        if (verifyRes.ok && verifyData.paid) {
          if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) {
            return false;
          }
          try {
            await confirmPendingOrderOnlinePayment(order.id, {
              paymentMethod: order.pendingPaymentMethod || 'Mobile Money (Money Fusion)',
              paymentRef: verifyData.paymentRef
            });
          } catch (confirmErr: any) {
            const errText =
              confirmErr?.message ||
              'Paiement confirmé par Money Fusion, mais la mise à jour Firestore a échoué. Réessayez.';
            setErrorMsg(errText);
            if (options?.throwOnPaidConfirmError) {
              throw new Error(errText);
            }
            return false;
          }
          persistCheckoutSession(null);
          setCheckoutSession(null);
          setBackgroundSession(null);
          setSuccessMsg(
            `Paiement confirmé pour ${order.id} ! Le séquestre est validé et le prestataire est crédité.`
          );
          return true;
        }
        if (!options?.silent) {
          setErrorMsg(
            verifyData.error || 'Paiement non encore confirmé par Money Fusion pour cette commande.'
          );
        }
        return false;
      } catch (err: any) {
        if (options?.throwOnPaidConfirmError && err?.message?.includes('Money Fusion')) {
          throw err;
        }
        if (!options?.silent) {
          setErrorMsg(err?.message || 'Impossible de vérifier le paiement pour le moment.');
        }
        return false;
      } finally {
        if (!options?.silent) {
          setCheckingOrderId(null);
        }
      }
    },
    [account.uid, persistCheckoutSession, livePricing, urgentCarWashPricing]
  );

  const handlePayExistingOrderOnline = async (
    order: ServiceOrder,
    chosenOperator: 'wave' | 'orange_money'
  ) => {
    setIsInitiating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      // First check if a previous Money Fusion session on this order was already paid
      if (order.pendingPaymentToken || order.pendingTxId) {
        const alreadyPaid = await handleCheckExistingOrderPayment(order, {
          silent: true,
          throwOnPaidConfirmError: true
        });
        if (alreadyPaid) {
          return;
        }
      }

      const stdCountForOrder =
        order.serviceType === 'car_wash'
          ? typeof order.standardCount === 'number'
            ? order.standardCount
            : order.isUrgent || order.washOption === 'urgent'
              ? 0
              : 1
          : 0;
      const urgCountForOrder =
        order.serviceType === 'car_wash'
          ? typeof order.urgentCount === 'number'
            ? order.urgentCount
            : order.isUrgent || order.washOption === 'urgent'
              ? 1
              : 0
          : 0;
      const liveOrderPrice =
        order.serviceType === 'home_cleaning'
          ? livePricing.home_cleaning.clientPrice
          : stdCountForOrder * livePricing.car_wash.clientPrice +
            urgCountForOrder * urgentCarWashPricing.clientPrice;
      const isOrderUnpaid =
        order.paymentStatus !== 'paid' &&
        (order.hasPaidOnline !== true ||
          order.paymentStatus === 'unpaid' ||
          order.paymentStatus === 'pending');
      const resolvedPayAmount =
        isOrderUnpaid && order.payoutDone !== true ? liveOrderPrice : order.totalAmount;

      const res = await fetch('/api/home-services/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          bookingId: order.id,
          amount: resolvedPayAmount,
          serviceType: order.serviceType,
          isUrgent: Boolean(order.isUrgent),
          washOption: order.washOption || (order.isUrgent ? 'urgent' : 'standard'),
          ...(order.serviceType === 'car_wash'
            ? { standardCount: stdCountForOrder, urgentCount: urgCountForOrder }
            : {}),
          customerName: order.clientName || account.displayName,
          customerPhone: order.clientPhone,
          neighborhood: order.neighborhood,
          address: order.address,
          phoneNumber: order.clientPhone,
          userId: account.uid,
          userEmail: account.email,
          userName: account.displayName,
          paymentMethodType: 'mobile_money',
          operator: chosenOperator
        })
      });
      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(`Réponse serveur invalide (HTTP ${res.status}).`);
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Impossible de lancer le règlement en ligne.');
      }

      const resolvedCheckoutUrl = data.paymentUrl || data.checkoutUrl || undefined;
      const resolvedPaymentLabel =
        data.paymentMethodLabel ||
        (chosenOperator === 'wave' ? 'Wave' : 'Orange Money');

      if (data.mode === 'moneyfusion') {
        await savePendingOrderCheckoutRef(order.id, {
          pendingPaymentToken: data.token || data.transactionId,
          pendingTxId: data.transactionId,
          pendingPaymentMethod: resolvedPaymentLabel
        });
      }

      const nextSession: CheckoutSessionState = {
        mode: data.mode,
        transactionId: data.transactionId,
        token: data.token,
        serverToken: data.serverToken,
        checkoutUrl: resolvedCheckoutUrl,
        amount: data.amount,
        serviceType: order.serviceType,
        isUrgent: Boolean(order.isUrgent),
        ...(order.serviceType === 'car_wash'
          ? { standardCount: stdCountForOrder, urgentCount: urgCountForOrder }
          : {}),
        paymentMethodLabel: resolvedPaymentLabel,
        existingOrderId: order.id
      };
      persistCheckoutSession(nextSession);
      setCheckoutSession(nextSession);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l’initialisation du paiement.');
    } finally {
      setIsInitiating(false);
    }
  };

  const handleConfirmGatewayPayment = async () => {
    if (!checkoutSession) return;
    await verifyAndFinalizeSession(checkoutSession, { silent: false });
  };

  // Handle redirect return from Money Fusion (?hs_payment=return&tx=...&bookingId=...)
  useEffect(() => {
    if (handledReturnUrlRef.current || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hsPayment = params.get('hs_payment');
    const urlTx = params.get('tx') || '';
    const urlToken = params.get('token') || '';
    const urlBookingId = params.get('bookingId') || '';
    const urlServiceType = params.get('serviceType') as HomeServiceType | null;
    const urlStdCountRaw = params.get('standardCount');
    const urlUrgCountRaw = params.get('urgentCount');
    const urlStdCount =
      urlStdCountRaw !== null && Number.isFinite(Number(urlStdCountRaw))
        ? Math.max(0, Math.floor(Number(urlStdCountRaw)))
        : undefined;
    const urlUrgCount =
      urlUrgCountRaw !== null && Number.isFinite(Number(urlUrgCountRaw))
        ? Math.max(0, Math.floor(Number(urlUrgCountRaw)))
        : undefined;

    if (hsPayment !== 'return' && !urlTx && !urlToken) return;
    handledReturnUrlRef.current = true;

    const persisted = readPersistedCheckoutSession(urlTx || urlToken);
    const cleanedUrl = window.location.pathname || '/app/client';
    window.history.replaceState(null, '', cleanedUrl);

    if (urlBookingId) {
      setActiveTab('bookings');
      setBookingFilter('all');
    }

    const sessionToVerify: CheckoutSessionState | null = persisted
      ? {
          ...persisted,
          token: urlToken || persisted.token,
          transactionId: urlTx || persisted.transactionId,
          existingOrderId: urlBookingId || persisted.existingOrderId,
          standardCount: urlStdCount ?? persisted.standardCount,
          urgentCount: urlUrgCount ?? persisted.urgentCount
        }
      : urlTx || urlToken
        ? {
            mode: 'moneyfusion',
            transactionId: urlTx || urlToken,
            token: urlToken || urlTx,
            amount: 0,
            serviceType:
              urlServiceType === 'home_cleaning' || urlServiceType === 'car_wash'
                ? urlServiceType
                : 'car_wash',
            standardCount: urlStdCount,
            urgentCount: urlUrgCount,
            paymentMethodLabel: 'Mobile Money (Money Fusion)',
            existingOrderId: urlBookingId || undefined
          }
        : null;

    if (sessionToVerify) {
      setCheckoutSession(sessionToVerify);
      persistCheckoutSession(sessionToVerify);
      void verifyAndFinalizeSession(sessionToVerify, { silent: false });
    }
  }, [readPersistedCheckoutSession, persistCheckoutSession, verifyAndFinalizeSession]);

  // Automatic background polling + focus/visibility verification while Money Fusion checkout is open or in background (up to 15 min)
  useEffect(() => {
    const activeGatewaySession =
      checkoutSession?.mode === 'moneyfusion'
        ? checkoutSession
        : backgroundSession?.session.mode === 'moneyfusion'
          ? backgroundSession.session
          : null;
    if (!activeGatewaySession) return;

    const triggerSilentVerify = () => {
      if (
        !checkoutSession &&
        backgroundSession &&
        Date.now() - backgroundSession.startedAt > 15 * 60 * 1000
      ) {
        setBackgroundSession(null);
        return;
      }
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) return;
      void verifyAndFinalizeSession(activeGatewaySession, { silent: true });
    };

    const intervalId = window.setInterval(triggerSilentVerify, 5000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerSilentVerify();
      }
    };
    window.addEventListener('focus', triggerSilentVerify);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', triggerSilentVerify);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [checkoutSession, backgroundSession, verifyAndFinalizeSession, account.uid]);

  // Self-healing continuous auto-reconciliation for unpaid orders with pending Money Fusion tokens
  useEffect(() => {
    if (!orders.length) return;
    const unpaidWithToken = orders.filter((order) => {
      const isPending =
        order.paymentStatus !== 'paid' &&
        (order.hasPaidOnline !== true ||
          order.paymentStatus === 'unpaid' ||
          order.paymentStatus === 'pending');
      return (
        order.status !== 'cancelled_refunded' &&
        isPending &&
        Boolean(order.pendingPaymentToken || order.pendingTxId)
      );
    });

    if (!unpaidWithToken.length) return;

    const checkPendingOrders = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) return;
      const nowMs = Date.now();
      unpaidWithToken.forEach((order) => {
        if (inFlightOrderChecksRef.current.has(order.id)) return;
        const lastAt = lastOrderCheckAtRef.current.get(order.id) || 0;
        if (nowMs - lastAt < 5000) return;
        lastOrderCheckAtRef.current.set(order.id, nowMs);
        inFlightOrderChecksRef.current.add(order.id);
        void handleCheckExistingOrderPayment(order, { silent: true }).finally(() => {
          inFlightOrderChecksRef.current.delete(order.id);
        });
      });
    };

    checkPendingOrders();
    const intervalId = window.setInterval(checkPendingOrders, 6000);
    const handleResume = () => {
      if (document.visibilityState === 'visible') {
        checkPendingOrders();
      }
    };
    window.addEventListener('focus', checkPendingOrders);
    document.addEventListener('visibilitychange', handleResume);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', checkPendingOrders);
      document.removeEventListener('visibilitychange', handleResume);
    };
  }, [orders, handleCheckExistingOrderPayment]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (profileName.trim().length < 2) {
      setErrorMsg('Veuillez saisir votre nom complet.');
      return;
    }
    setSavingProfile(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateUserPhoneAndName(account.uid, profileName, profilePhone);
      setSuccessMsg('Informations personnelles mises à jour.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleVehiclePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setCompressingVehiclePhoto(true);
    try {
      const compressedBase64 = await compressVehicleImageToBase64(file);
      setProfileVehiclePhoto(compressedBase64);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de compresser la photo du véhicule.');
    } finally {
      setCompressingVehiclePhoto(false);
    }
  };

  const handleSaveVehicleProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVehicleProfile(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await updateClientVehicleProfile(account.uid, {
        vehiclePlate: profileVehiclePlate,
        vehicleModel: profileVehicleModel,
        vehiclePhotoBase64: profileVehiclePhoto
      });
      setSuccessMsg('Informations et photo de votre véhicule enregistrées.');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’enregistrer le véhicule.');
    } finally {
      setSavingVehicleProfile(false);
    }
  };

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText(referralCode).catch(() => {});
    setCopiedReferral(true);
    setTimeout(() => setCopiedReferral(false), 2000);
  };

  const handleToggleReviewTag = (tag: string) => {
    setSelectedReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]
    );
  };

  const handleSubmitRating = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingRatingOrder) return;
    if (ratingStars < 1 || ratingStars > 5) {
      setRatingError('Veuillez sélectionner une note de 1 à 5 étoiles.');
      return;
    }
    setSubmittingRating(true);
    setRatingError(null);
    try {
      await submitOrderRating({
        orderId: pendingRatingOrder.id,
        clientId: account.uid,
        rating: ratingStars,
        reviewTags: selectedReviewTags
      });
      setExplicitRatingOrderId(null);
      setSuccessMsg('Merci ! Votre note a bien été enregistrée pour ce prestataire.');
    } catch (err: any) {
      setRatingError(err?.message || 'Impossible d’enregistrer votre avis.');
    } finally {
      setSubmittingRating(false);
    }
  };

  const renderStatusMeta = (status: ServiceOrder['status']) => {
    switch (status) {
      case 'pending':
        return { label: 'Recherche d’un prestataire...', color: 'text-amber-600' };
      case 'paid_pending_dispatch':
        return { label: 'Recherche prestataire', color: 'text-amber-600' };
      case 'accepted':
        return { label: 'Prestataire confirmé · En route', color: 'text-[#0052D4]' };
      case 'arrived':
        return { label: 'Prestataire arrivé sur place', color: 'text-[#0052D4]' };
      case 'in_progress':
        return { label: 'Intervention en cours', color: 'text-orange-600' };
      case 'completed':
        return { label: 'Terminée & validée', color: 'text-emerald-600' };
      case 'cancelled_refunded':
        return { label: 'Annulée & remboursée', color: 'text-rose-600' };
    }
  };

  const navItems: Array<{
    id: ClientTab;
    label: string;
    mobileLabel: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Accueil / Commander', mobileLabel: 'Commander', icon: Home },
    {
      id: 'bookings',
      label: 'Mes Réservations',
      mobileLabel: 'Réservations',
      icon: CalendarCheck,
      badge: activeOrdersCount
    },
    { id: 'profile', label: 'Profil', mobileLabel: 'Profil', icon: User }
  ];

  return (
    <div className="min-h-dvh bg-[#F5F7FA] text-slate-900 md:flex">
      {/* ANDROID MOBILE TOP APPBAR (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0052D4] to-[#1E3A8A] text-white flex items-center justify-center font-extrabold text-sm shrink-0">
              D
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate leading-tight">
                Dokya Client
              </p>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={capturingGps}
                className="flex items-center gap-1 text-[11px] font-bold text-[#0052D4] truncate leading-tight cursor-pointer disabled:opacity-60"
                title="Actualiser votre position GPS"
              >
                <MapPin className="w-3 h-3 shrink-0" />
                <span className="truncate">
                  {detectedNeighborhood || neighborhood || (capturingGps ? 'Localisation...' : 'Activer GPS')}
                </span>
                <RefreshCw className={`w-2.5 h-2.5 shrink-0 ${capturingGps || geocodingAddress ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            {onSwitchAdminView && (
              <button
                type="button"
                onClick={onSwitchAdminView}
                className="min-h-[38px] px-3 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer android-press"
              >
                Admin
              </button>
            )}
          </div>
        </div>
      </header>

      {/* DESKTOP SIDEBAR (>= 768px) */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:justify-between bg-white border-r border-slate-200/80 p-5 sticky top-0 h-screen shrink-0">
        <div className="space-y-6">
          <div className="space-y-2.5 px-1">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0052D4] to-[#1E3A8A] text-white flex items-center justify-center font-extrabold shadow-xs shrink-0">
                D
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-extrabold tracking-tight text-slate-900 whitespace-nowrap leading-tight">
                  Dokya Client
                </p>
                <p className="text-xs font-medium text-slate-500 truncate">{account.displayName}</p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F7FA] border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <MapPin className="w-3.5 h-3.5 text-[#0052D4] shrink-0" />
                <span className="text-xs font-bold text-slate-900 truncate">
                  {detectedNeighborhood || neighborhood || 'Quartier non détecté'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleCaptureGps}
                disabled={capturingGps}
                className="text-[11px] font-extrabold text-[#0052D4] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
              >
                <RefreshCw className={`w-3 h-3 ${capturingGps || geocodingAddress ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
            </div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full min-h-[46px] px-3.5 rounded-xl flex items-center justify-between text-sm font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0052D4] text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-3 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && item.badge > 0 && (
                    <span
                      className={`font-mono text-xs font-extrabold tabular-nums ${
                        active ? 'text-white/90' : 'text-orange-600'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="space-y-2.5 pt-4 border-t border-slate-100">
          <PWAInstallButton variant="header" className="w-full justify-center min-h-[42px]" />
          {onSwitchAdminView && (
            <button
              type="button"
              onClick={onSwitchAdminView}
              className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
            >
              Retour Admin
            </button>
          )}
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[42px] px-3 rounded-xl text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span>Déconnexion</span>
          </button>
        </div>
      </aside>

      {/* MAIN CONTENT */}
      <div className="flex-1 min-w-0 pb-24 md:pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5">
          {errorMsg && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-rose-800 text-sm font-medium flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
              <button type="button" onClick={() => setErrorMsg(null)} className="p-1 hover:bg-rose-100 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {successMsg && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-emerald-900 text-sm font-medium flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
              <button type="button" onClick={() => setSuccessMsg(null)} className="p-1 hover:bg-emerald-100 rounded-lg cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 1: ACCUEIL / COMMANDER */}
          {/* ============================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Sapphire Gradient Hero Header */}
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A2563] via-[#0052D4] to-[#0284C7] text-white p-5 sm:p-6 shadow-md">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_58%)]" />
                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs flex items-center justify-center font-extrabold text-base tracking-tight shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-sky-100">
                          Espace Client Dokya
                        </p>
                        <button
                          type="button"
                          onClick={handleCaptureGps}
                          disabled={capturingGps}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 hover:bg-white/25 border border-white/25 px-2.5 py-1 text-[11px] font-extrabold text-white transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <MapPin className="w-3 h-3 text-emerald-300 shrink-0" />
                          <span>
                            {detectedNeighborhood || neighborhood || 'Localisation requise'}
                          </span>
                          <RefreshCw
                            className={`w-3 h-3 text-sky-100 ${capturingGps || geocodingAddress ? 'animate-spin' : ''}`}
                          />
                        </button>
                      </div>
                      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate mt-0.5">
                        Bonjour {firstName}
                      </h1>
                      <p className="text-xs text-blue-100/95 mt-0.5">
                        Tarifs fixes transparents · Paiement sécurisé en séquestre
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-5 text-right shrink-0">
                    <div>
                      <p className="text-[11px] font-medium text-sky-100/90">En cours</p>
                      <p className="font-mono text-lg font-extrabold tabular-nums">
                        {activeOrdersCount}
                      </p>
                    </div>
                    <div className="h-8 w-px bg-white/20" />
                    <div>
                      <p className="text-[11px] font-medium text-sky-100/90">Commandes</p>
                      <p className="font-mono text-lg font-extrabold tabular-nums">
                        {orders.length}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Evolving 3D Status Stage */}
              <BookingStatus3DScene
                bookingStatus={effectiveVisualStatus}
                serviceType={effectiveServiceType}
                startedAt={featuredOrder?.startedAt}
                orderId={featuredOrder?.id}
                providerName={featuredOrder?.providerName}
                isLiveOrder={Boolean(featuredOrder)}
                previewOverride={preview3DStatus}
                onSelectPreviewStatus={setPreview3DStatus}
              />

              {/* Active Booking Banner if any */}
              {activeOrdersCount > 0 && (
                <div className="rounded-2xl bg-orange-50/90 border border-orange-200 p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-orange-700 font-mono tabular-nums">
                      {activeOrdersCount} réservation{activeOrdersCount > 1 ? 's' : ''} active{activeOrdersCount > 1 ? 's' : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">
                      Suivez l’intervention de votre prestataire en direct
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0 whitespace-nowrap cursor-pointer android-press"
                  >
                    Suivre
                  </button>
                </div>
              )}

              {/* 2 Quick Booking Service Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(['car_wash', 'home_cleaning'] as HomeServiceType[]).map((sKey) => {
                  const item = dynamicCatalog[sKey];
                  const selected = selectedService === sKey;
                  const available = sKey === 'car_wash' ? isCarWashAvailable : isHomeCleaningAvailable;
                  const Icon = sKey === 'car_wash' ? Car : Sparkles;
                  const isCar = sKey === 'car_wash';
                  return (
                    <button
                      key={sKey}
                      type="button"
                      onClick={() => {
                        setSelectedService(sKey);
                        if (sKey !== 'car_wash') {
                          setIsUrgentWash(false);
                        }
                      }}
                      className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[164px] android-press ${
                        !available ? 'opacity-60 bg-white' : ''
                      } ${
                        selected
                          ? !available
                            ? 'border-rose-300 ring-2 ring-rose-200/60 shadow-xs bg-white'
                            : isCar
                              ? 'border-[#0052D4] ring-2 ring-[#0052D4]/15 bg-gradient-to-br from-white to-sky-50/70 shadow-sm'
                              : 'border-emerald-600 ring-2 ring-emerald-500/15 bg-gradient-to-br from-white to-emerald-50/70 shadow-sm'
                          : 'border-slate-200/80 bg-white hover:border-slate-300 shadow-xs'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-colors ${
                            !available
                              ? 'bg-slate-100 text-slate-400'
                              : selected
                                ? isCar
                                  ? 'bg-[#0052D4] text-white shadow-xs'
                                  : 'bg-emerald-600 text-white shadow-xs'
                                : isCar
                                  ? 'bg-sky-50 text-[#0052D4]'
                                  : 'bg-emerald-50 text-emerald-600'
                          }`}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                        <div className="text-right">
                          <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                            {formatFCFA(item.clientPrice)}
                          </span>
                          {!available ? (
                            <div className="mt-1">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[11px] font-bold border border-rose-200">
                                Temporairement indisponible
                              </span>
                            </div>
                          ) : selected ? (
                            <p
                              className={`mt-1 text-[11px] font-extrabold inline-flex items-center gap-1 justify-end ${
                                isCar ? 'text-[#0052D4]' : 'text-emerald-700'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Sélectionné</span>
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-4">
                        <p className="text-base font-extrabold text-slate-900">{item.name}</p>
                        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                          {item.tagline} · {item.durationEstimate}
                        </p>
                        {!available && (
                          <p className="mt-2 text-xs font-semibold text-rose-700">
                            {maintenanceMessage}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Booking Form */}
              <form
                onSubmit={handleStartCheckout}
                className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-5 shadow-xs"
              >
                <div className="border-b border-slate-100 pb-4 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-slate-500">
                        {selectedService === 'car_wash'
                          ? `Prestation sélectionnée · ${carWashCartSummary.vehicleCount} véhicule${carWashCartSummary.vehicleCount > 1 ? 's' : ''} · ~${formatEstimatedMinutesLabel(carWashCartSummary.totalMinutes)}`
                          : `Prestation sélectionnée · ${activeCatalog.durationEstimate}`}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 mt-0.5">
                        <p className="text-lg font-extrabold text-slate-900">
                          {effectiveOrderTitle}
                        </p>
                        {isUrgentSelected && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                            <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                            <span>Prioritaire</span>
                          </span>
                        )}
                      </div>
                    </div>
                    <p
                      className={`text-xl font-extrabold font-mono tabular-nums ${
                        isUrgentSelected
                          ? 'text-amber-600'
                          : selectedService === 'car_wash'
                            ? 'text-[#0052D4]'
                            : 'text-emerald-700'
                      }`}
                    >
                      {formatFCFA(effectiveOrderPrice)}
                    </p>
                  </div>

                  {selectedService === 'car_wash' && (
                    <div className="space-y-3 pt-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                            Véhicules à laver ({carWashCartSummary.vehicleCount})
                          </p>
                          <p className="text-[11px] text-slate-500">
                            Commandez pour vos voitures ou celles de vos proches à la même adresse (tarifs unitaires sans remise).
                          </p>
                        </div>
                        {carWashCartSummary.isGroupOrder && (
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold border ${
                              carWashCartSummary.requiresIdentification
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {carWashCartSummary.requiresIdentification
                              ? 'Identification requise sur chaque véhicule'
                              : 'Tous les véhicules identifiés ✓'}
                          </span>
                        )}
                      </div>

                      <div className="space-y-2.5">
                        {cartVehicles.map((vehicle, idx) => {
                          const isExpanded =
                            cartVehicles.length === 1 || expandedVehicleId === vehicle.localId;
                          const unitPrice =
                            vehicle.washOption === 'urgent'
                              ? urgentCarWashPricing.clientPrice
                              : livePricing.car_wash.clientPrice;
                          const estMins =
                            vehicle.washOption === 'urgent'
                              ? URGENT_WASH_MINUTES
                              : STANDARD_WASH_MINUTES;
                          const hasAnyIdentification =
                            Boolean(vehicle.vehicleModel.trim()) ||
                            Boolean(vehicle.vehicleColor.trim()) ||
                            Boolean(vehicle.vehiclePlate.trim());
                          const showRequiredWarning =
                            carWashCartSummary.isGroupOrder && !hasAnyIdentification;

                          const idPreview = [
                            vehicle.vehicleModel.trim(),
                            vehicle.vehicleColor.trim(),
                            vehicle.vehiclePlate.trim()
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <div
                              key={vehicle.localId}
                              className={`rounded-2xl border p-3.5 sm:p-4 transition-all ${
                                showRequiredWarning
                                  ? 'border-amber-300 bg-amber-50/40'
                                  : isExpanded
                                    ? 'border-[#0052D4]/40 bg-[#F8FAFC]'
                                    : 'border-slate-200 bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 rounded-xl bg-sky-100 text-[#0052D4] font-mono text-xs font-extrabold flex items-center justify-center shrink-0">
                                    #{idx + 1}
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-xs font-extrabold text-slate-900">
                                        {vehicle.vehicleType}
                                      </span>
                                      {vehicle.washOption === 'urgent' ? (
                                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-extrabold border border-amber-200">
                                          <Zap className="w-2.5 h-2.5 fill-amber-500 text-amber-600" />
                                          <span>Urgent</span>
                                        </span>
                                      ) : (
                                        <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 text-[10px] font-bold">
                                          Standard
                                        </span>
                                      )}
                                      <span className="text-[10px] font-mono text-slate-500">
                                        ~{estMins} min
                                      </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                      {idPreview ||
                                        (carWashCartSummary.isGroupOrder
                                          ? 'Identification requise (modèle, couleur ou plaque)'
                                          : 'Renseignez votre véhicule ci-dessous')}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                  <span className="font-mono text-sm font-extrabold text-slate-900 tabular-nums">
                                    {formatFCFA(unitPrice)}
                                  </span>
                                  {cartVehicles.length > 1 && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedVehicleId(isExpanded ? null : vehicle.localId)
                                        }
                                        className="min-h-[32px] px-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                        title={isExpanded ? 'Réduire' : 'Modifier ce véhicule'}
                                      >
                                        {isExpanded ? (
                                          <ChevronUp className="w-3.5 h-3.5" />
                                        ) : (
                                          <Pencil className="w-3 h-3" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleRemoveCartVehicle(vehicle.localId)}
                                        className="min-h-[32px] px-2 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 inline-flex items-center justify-center cursor-pointer"
                                        title="Supprimer ce véhicule"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </div>

                              {isExpanded && (
                                <div className="mt-3.5 pt-3.5 border-t border-slate-200/80 space-y-3.5">
                                  {/* Type de véhicule */}
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                                      Type de véhicule
                                    </label>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                      {ORDER_VEHICLE_TYPES.map((vType: OrderVehicleType) => {
                                        const activeType = vehicle.vehicleType === vType;
                                        return (
                                          <button
                                            key={vType}
                                            type="button"
                                            onClick={() =>
                                              handleUpdateCartVehicle(vehicle.localId, {
                                                vehicleType: vType
                                              })
                                            }
                                            className={`min-h-[38px] px-2.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                                              activeType
                                                ? 'border-[#0052D4] bg-[#0052D4] text-white'
                                                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                                            }`}
                                          >
                                            {vType}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  </div>

                                  {/* Formule de lavage */}
                                  <div>
                                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5">
                                      Formule de lavage
                                    </label>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateCartVehicle(vehicle.localId, {
                                            washOption: 'standard'
                                          })
                                        }
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                          vehicle.washOption === 'standard'
                                            ? 'border-[#0052D4] bg-sky-50/80 ring-1 ring-[#0052D4]/30'
                                            : 'border-slate-300 bg-white hover:bg-slate-50'
                                        }`}
                                      >
                                        <div>
                                          <p className="text-xs font-extrabold text-slate-900">
                                            Lavage Standard
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            ~{STANDARD_WASH_MINUTES} min · Complet
                                          </p>
                                        </div>
                                        <span className="font-mono text-xs font-extrabold text-[#0052D4]">
                                          {formatFCFA(livePricing.car_wash.clientPrice)}
                                        </span>
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateCartVehicle(vehicle.localId, {
                                            washOption: 'urgent'
                                          })
                                        }
                                        className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                          vehicle.washOption === 'urgent'
                                            ? 'border-amber-400 bg-amber-50 ring-1 ring-amber-400/40'
                                            : 'border-slate-300 bg-white hover:bg-slate-50'
                                        }`}
                                      >
                                        <div>
                                          <p className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1">
                                            <Zap className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                                            <span>Lavage Urgent</span>
                                          </p>
                                          <p className="text-[11px] text-slate-500">
                                            ~{URGENT_WASH_MINUTES} min · Prioritaire
                                          </p>
                                        </div>
                                        <span className="font-mono text-xs font-extrabold text-amber-700">
                                          {formatFCFA(urgentCarWashPricing.clientPrice)}
                                        </span>
                                      </button>
                                    </div>
                                  </div>

                                  {/* Identification */}
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Marque / Modèle{carWashCartSummary.isGroupOrder ? ' *' : ''}
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={120}
                                        value={vehicle.vehicleModel}
                                        onChange={(e) =>
                                          handleUpdateCartVehicle(vehicle.localId, {
                                            vehicleModel: e.target.value
                                          })
                                        }
                                        placeholder="Ex: Toyota Corolla"
                                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:border-[#0052D4]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Couleur{carWashCartSummary.isGroupOrder ? ' *' : ''}
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={60}
                                        value={vehicle.vehicleColor}
                                        onChange={(e) =>
                                          handleUpdateCartVehicle(vehicle.localId, {
                                            vehicleColor: e.target.value
                                          })
                                        }
                                        placeholder="Ex: Gris, Blanc..."
                                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:border-[#0052D4]"
                                      />
                                    </div>

                                    <div>
                                      <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                        Plaque d’immatriculation{carWashCartSummary.isGroupOrder ? ' *' : ''}
                                      </label>
                                      <input
                                        type="text"
                                        maxLength={40}
                                        value={vehicle.vehiclePlate}
                                        onChange={(e) =>
                                          handleUpdateCartVehicle(vehicle.localId, {
                                            vehiclePlate: e.target.value.toUpperCase()
                                          })
                                        }
                                        placeholder="Ex: DK-4821-AB"
                                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-xs uppercase focus:outline-none focus:border-[#0052D4]"
                                      />
                                    </div>
                                  </div>

                                  {showRequiredWarning && (
                                    <p className="text-[11px] font-bold text-amber-800 flex items-center gap-1.5">
                                      <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                      <span>
                                        Pour 2 véhicules ou plus, renseignez au moins la marque/modèle, la couleur ou la plaque sur ce véhicule.
                                      </span>
                                    </p>
                                  )}

                                  {/* Note & Photo */}
                                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                                    <input
                                      type="text"
                                      maxLength={240}
                                      value={vehicle.notes || ''}
                                      onChange={(e) =>
                                        handleUpdateCartVehicle(vehicle.localId, {
                                          notes: e.target.value
                                        })
                                      }
                                      placeholder="Note optionnelle (ex: garée sous l’arbre, sièges cuir...)"
                                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-slate-900 text-xs focus:outline-none focus:border-[#0052D4]"
                                    />
                                    <label className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0">
                                      {uploadingCartVehicleId === vehicle.localId ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0052D4]" />
                                      ) : (
                                        <Camera className="w-3.5 h-3.5 text-[#0052D4]" />
                                      )}
                                      <span>
                                        {vehicle.vehiclePhotoBase64 ? 'Photo OK' : 'Photo (optionnel)'}
                                      </span>
                                      <input
                                        type="file"
                                        accept="image/*"
                                        className="hidden"
                                        onChange={(ev) =>
                                          void handleCartVehiclePhotoUpload(vehicle.localId, ev)
                                        }
                                      />
                                    </label>
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        disabled={!isSelectedServiceAvailable || cartVehicles.length >= 20}
                        onClick={handleAddCartVehicle}
                        className="w-full min-h-[46px] px-4 rounded-2xl border-2 border-dashed border-[#0052D4]/45 bg-sky-50/70 hover:bg-sky-100/70 text-[#0052D4] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 android-press"
                      >
                        <Plus className="w-4 h-4" />
                        <span>+ Ajouter un autre véhicule</span>
                      </button>

                      {/* Récapitulatif détaillé du panier multi-véhicules */}
                      <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-2.5">
                        <div className="flex items-center justify-between text-xs font-extrabold text-sky-200 uppercase tracking-wider">
                          <span>Récapitulatif de la commande</span>
                          <span>
                            {carWashCartSummary.vehicleCount} véhicule
                            {carWashCartSummary.vehicleCount > 1 ? 's' : ''}
                          </span>
                        </div>
                        <div className="space-y-1.5 border-y border-white/15 py-2.5">
                          {cartVehicles.map((v, i) => {
                            const price =
                              v.washOption === 'urgent'
                                ? urgentCarWashPricing.clientPrice
                                : livePricing.car_wash.clientPrice;
                            const labelParts = [
                              `#${i + 1} ${v.vehicleType}`,
                              v.washOption === 'urgent' ? 'Urgent ⚡' : 'Standard',
                              v.vehicleModel.trim() || v.vehiclePlate.trim() || v.vehicleColor.trim()
                            ].filter(Boolean);
                            return (
                              <div
                                key={v.localId}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span className="text-slate-200 truncate">
                                  {labelParts.join(' · ')}
                                </span>
                                <span className="font-mono font-bold text-white shrink-0 tabular-nums">
                                  {formatFCFA(price)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                        <div className="flex items-center justify-between text-xs text-slate-300">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-3.5 h-3.5 text-sky-300" />
                            <span>Durée totale cumulée estimée</span>
                          </span>
                          <span className="font-mono font-bold text-white">
                            ~{formatEstimatedMinutesLabel(carWashCartSummary.totalMinutes)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between pt-1">
                          <span className="text-xs font-bold text-slate-200">
                            Montant total cumulé (sans remise)
                          </span>
                          <span className="font-mono text-lg font-extrabold text-sky-300 tabular-nums">
                            {formatFCFA(carWashCartSummary.totalAmount)}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {activeCatalog.includedItems?.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 pt-1">
                      {activeCatalog.includedItems.slice(0, 4).map((included) => (
                        <div
                          key={included}
                          className="flex items-center gap-2 text-xs text-slate-600"
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 shrink-0 ${
                              selectedService === 'car_wash' ? 'text-[#0052D4]' : 'text-emerald-600'
                            }`}
                          />
                          <span className="truncate">{included}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {!isSelectedServiceAvailable && (
                  <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-rose-100 text-rose-700 text-[11px] font-bold border border-rose-200">
                        Temporairement indisponible
                      </span>
                      <p className="text-xs font-semibold text-rose-800">
                        {maintenanceMessage}
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Quartier
                    </label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="text"
                        required
                        value={neighborhood}
                        onChange={(e) => setNeighborhood(e.target.value)}
                        placeholder="Ex: Almadies, Plateau, Mermoz..."
                        className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                      />
                    </div>
                    <div className="mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                      {QUICK_NEIGHBORHOODS.map((q) => {
                        const selectedChip = neighborhood.trim().toLowerCase() === q.toLowerCase();
                        return (
                          <button
                            key={q}
                            type="button"
                            onClick={() => setNeighborhood(q)}
                            className={`shrink-0 min-h-[32px] px-3 rounded-full text-[11px] font-bold border transition-colors cursor-pointer android-press ${
                              selectedChip
                                ? 'bg-[#0052D4] text-white border-[#0052D4]'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {q}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Téléphone joignable
                    </label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+221 77 123 45 67"
                        className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5 gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Adresse exacte détectée par GPS
                    </label>
                    <button
                      type="button"
                      onClick={handleCaptureGps}
                      disabled={capturingGps}
                      className="text-xs font-bold text-[#0052D4] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-60"
                    >
                      {capturingGps || geocodingAddress ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {clientCoords
                          ? gpsSource === 'manual'
                            ? 'Position affinée · Recentrage GPS'
                            : 'Actualiser ma position GPS'
                          : 'Partager votre position'}
                      </span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rue, avenue, quartier ou adresse complète..."
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                  />
                </div>

                {/* Interactive Leaflet / OpenStreetMap Mini-Map Pin Refinement */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Affinez votre point exact sur la carte (obligatoire)
                    </label>
                    {clientCoords && (
                      <span className="text-[11px] font-bold text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>GPS verrouillé</span>
                      </span>
                    )}
                  </div>

                  {clientCoords ? (
                    <LeafletLocationPicker
                      lat={clientCoords.lat}
                      lng={clientCoords.lng}
                      onChangeCoords={handleMapCoordsChange}
                      onRequestGpsRecenter={handleCaptureGps}
                      recentering={capturingGps || geocodingAddress}
                    />
                  ) : (
                    <div className="rounded-2xl border border-dashed border-[#0052D4]/40 bg-sky-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <p className="text-xs font-extrabold text-slate-900">
                          Position GPS requise pour valider la commande
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Partagez votre position pour afficher la carte interactive devant votre porte.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleCaptureGps}
                        disabled={capturingGps}
                        className="min-h-[42px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 android-press disabled:opacity-60"
                      >
                        {capturingGps ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Navigation className="w-4 h-4" />
                        )}
                        <span>Partager votre position</span>
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Point de repère / Indication pour le travailleur (facultatif)
                  </label>
                  <input
                    type="text"
                    maxLength={240}
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Ex: Portail noir, à côté de la boulangerie"
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                  />
                </div>

                <div className={`grid grid-cols-1 ${selectedService === 'home_cleaning' ? 'sm:grid-cols-2' : ''} gap-3.5`}>
                  {selectedService === 'home_cleaning' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Taille du logement
                      </label>
                      <input
                        type="text"
                        value={serviceDetail}
                        onChange={(e) => setServiceDetail(e.target.value)}
                        placeholder="Ex: Appartement 3 pièces, Villa..."
                        className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Date & heure souhaitée (07h00 – 20h00)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={!schedulingState.isImmediateAllowed}
                        onClick={() => {
                          if (schedulingState.isImmediateAllowed) {
                            setScheduleMode('now');
                          }
                        }}
                        className={`min-h-[46px] px-3 rounded-xl border text-xs font-bold transition-colors ${
                          !schedulingState.isImmediateAllowed
                            ? 'border-slate-200 bg-slate-100 text-slate-400 cursor-not-allowed opacity-70'
                            : scheduleMode === 'now'
                              ? 'border-[#0052D4] bg-blue-50 text-[#0052D4] cursor-pointer'
                              : 'border-slate-300 bg-white text-slate-700 cursor-pointer'
                        }`}
                      >
                        Maintenant
                      </button>
                      <button
                        type="button"
                        onClick={() => setScheduleMode('later')}
                        className={`min-h-[46px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors flex items-center justify-center gap-1.5 ${
                          scheduleMode === 'later'
                            ? 'border-[#0052D4] bg-blue-50 text-[#0052D4]'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Planifier</span>
                      </button>
                    </div>
                  </div>
                </div>

                {schedulingState.restrictionMessage && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 flex items-start gap-2.5 text-xs font-semibold text-amber-900">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <span>{schedulingState.restrictionMessage}</span>
                  </div>
                )}

                {scheduleMode === 'now' && schedulingState.isImmediateAllowed ? (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                      <Clock className="w-4 h-4 text-[#0052D4] shrink-0" />
                      <span>Arrivée estimée (+30 min de trajet inclus)</span>
                    </span>
                    <span className="font-mono font-extrabold text-[#0052D4] tabular-nums">
                      {computedSchedule.scheduledAt}
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Date d’intervention
                        </label>
                        <input
                          type="date"
                          required
                          min={schedulingState.minAllowedDate}
                          value={scheduledDate}
                          onChange={(e) => setScheduledDate(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          Créneau horaire (07h00 – 20h00)
                        </label>
                        <select
                          required
                          value={scheduledSlot}
                          onChange={(e) => setScheduledSlot(e.target.value)}
                          className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                        >
                          {selectableSlots.map((slot) => (
                            <option key={slot} value={slot}>
                              {slot.replace(':', 'h')}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200/80 text-xs">
                      <span className="font-semibold text-slate-600">
                        Intervention enregistrée (+30 min trajet) :
                      </span>
                      <span className="font-mono font-extrabold text-[#0052D4] tabular-nums">
                        {computedSchedule.scheduledAt}
                      </span>
                    </div>
                  </div>
                )}

                {selectedService === 'car_wash' && (
                  <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200 p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      {account.vehiclePhotoBase64 ? (
                        <img
                          src={account.vehiclePhotoBase64}
                          alt={account.vehicleModel || 'Mon véhicule'}
                          className="w-14 h-11 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-sky-50 border border-sky-200 text-[#0052D4] flex items-center justify-center shrink-0">
                          <Car className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 truncate">
                          {account.vehiclePlate
                            ? `Matricule : ${account.vehiclePlate}`
                            : 'Matricule non renseigné'}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {account.vehiclePhotoBase64
                            ? 'Photo véhicule enregistrée · visible par le laveur'
                            : 'Ajoutez la photo & le matricule dans Profil → Mon Véhicule'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('profile')}
                      className="shrink-0 min-h-[36px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-[#0052D4] cursor-pointer"
                    >
                      {account.vehiclePlate || account.vehiclePhotoBase64 ? 'Modifier' : 'Configurer'}
                    </button>
                  </div>
                )}

                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-[#0052D4] shrink-0 mt-0.5" />
                  <span>
                    Commandez maintenant sans payer à l’avance. Dès qu’un professionnel accepte votre demande, réglez facilement par <strong>Wave</strong> ou <strong>Orange Money</strong>.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isInitiating || !isSelectedServiceAvailable}
                  className={`w-full min-h-[50px] rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 ${
                    !isSelectedServiceAvailable
                      ? 'bg-slate-400 cursor-not-allowed'
                      : 'bg-[#0052D4] hover:bg-[#1E3A8A] cursor-pointer'
                  }`}
                >
                  {isInitiating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : !isSelectedServiceAvailable ? (
                    <>
                      <AlertCircle className="w-4 h-4" />
                      <span>Commander · Temporairement indisponible</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Commander maintenant ({formatFCFA(effectiveOrderPrice)})</span>
                    </>
                  )}
                </button>
              </form>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MES RÉSERVATIONS */}
          {/* ============================================================== */}
          {activeTab === 'bookings' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A2563] via-[#0052D4] to-[#0284C7] text-white p-5 sm:p-6 shadow-md space-y-4">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.20),transparent_58%)]" />
                <div className="relative flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">Mes Réservations</h1>
                    <p className="text-xs text-blue-100 mt-0.5">
                      Suivi en temps réel de vos interventions · Touchez une carte pour la visualiser en 3D
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-sky-100/90">Total</p>
                    <p className="font-mono text-lg font-extrabold tabular-nums">
                      {orders.length}
                    </p>
                  </div>
                </div>

                <div className="relative grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/15">
                  {[
                    { id: 'all', label: 'Toutes' },
                    { id: 'active', label: 'En cours' },
                    { id: 'completed', label: 'Terminées' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBookingFilter(f.id as BookingFilter)}
                      className={`min-h-[40px] rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                        bookingFilter === f.id
                          ? 'bg-white text-[#1E3A8A] shadow-xs'
                          : 'text-white/90 hover:bg-white/10'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Live 3D Stage in Bookings Tab */}
              <BookingStatus3DScene
                bookingStatus={effectiveVisualStatus}
                serviceType={effectiveServiceType}
                startedAt={featuredOrder?.startedAt}
                orderId={featuredOrder?.id}
                providerName={featuredOrder?.providerName}
                isLiveOrder={Boolean(featuredOrder)}
                previewOverride={preview3DStatus}
                onSelectPreviewStatus={setPreview3DStatus}
              />

              {filteredOrders.length === 0 ? (
                <div className="rounded-3xl bg-white border border-slate-200/80 p-8 text-center shadow-xs">
                  <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
                    <Clock className="w-6 h-6" />
                  </div>
                  <p className="text-sm font-extrabold text-slate-900">Aucune réservation trouvée</p>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                    Commandez un Lavage Auto ou un Nettoyage Maison dans l’onglet Accueil pour suivre votre intervention ici.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-bold cursor-pointer android-press"
                  >
                    Nouvelle réservation
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const statusMeta = renderStatusMeta(order.status);
                    const isFocusedIn3D = featuredOrder?.id === order.id;
                    const OrderIcon = order.serviceType === 'car_wash' ? Car : Sparkles;
                    const isPaidOnline =
                      order.paymentStatus === 'paid' ||
                      (order.hasPaidOnline === true &&
                        order.paymentStatus !== 'unpaid' &&
                        order.paymentStatus !== 'pending');
                    const isPendingPayment =
                      order.status !== 'cancelled_refunded' && !isPaidOnline;
                    const stdCountForCard =
                      order.serviceType === 'car_wash'
                        ? typeof order.standardCount === 'number'
                          ? order.standardCount
                          : order.isUrgent || order.washOption === 'urgent'
                            ? 0
                            : 1
                        : 0;
                    const urgCountForCard =
                      order.serviceType === 'car_wash'
                        ? typeof order.urgentCount === 'number'
                          ? order.urgentCount
                          : order.isUrgent || order.washOption === 'urgent'
                            ? 1
                            : 0
                        : 0;
                    const liveOrderClientPrice =
                      order.serviceType === 'home_cleaning'
                        ? livePricing.home_cleaning.clientPrice
                        : stdCountForCard * livePricing.car_wash.clientPrice +
                          urgCountForCard * urgentCarWashPricing.clientPrice;
                    const displayedOrderAmount =
                      isPendingPayment && order.payoutDone !== true
                        ? liveOrderClientPrice
                        : order.totalAmount;

                    return (
                      <div
                        key={order.id}
                        onClick={() => {
                          if (order.status !== 'cancelled_refunded') {
                            setPreview3DStatus(null);
                            setFocusedOrderId(order.id);
                          }
                        }}
                        className={`rounded-3xl bg-white border p-5 sm:p-6 space-y-4 shadow-xs transition-all ${
                          isFocusedIn3D
                            ? 'border-[#0052D4] ring-2 ring-[#0052D4]/12'
                            : 'border-slate-200/80 hover:border-slate-300'
                        } ${order.status !== 'cancelled_refunded' ? 'cursor-pointer' : ''}`}
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <div
                              className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                                order.serviceType === 'car_wash'
                                  ? 'bg-sky-50 text-[#0052D4]'
                                  : 'bg-emerald-50 text-emerald-600'
                              }`}
                            >
                              <OrderIcon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-500">
                                <span className="font-mono text-slate-700">{order.id}</span> ·{' '}
                                <span className={`font-bold ${statusMeta.color}`}>{statusMeta.label}</span>
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-extrabold text-slate-900">
                                  {order.serviceName}
                                </h3>
                                {order.isUrgent && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                                    <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                                    <span>Lavage Urgent</span>
                                  </span>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600">
                                {order.neighborhood} · {order.address}
                              </p>
                              <p className="mt-0.5 text-xs text-slate-500">
                                {order.serviceDetail || 'Standard'}
                                {order.vehiclePlate ? ` · ${order.vehiclePlate}` : ''} ·{' '}
                                {order.scheduledAt || 'Dès que possible'}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <p className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                              {formatFCFA(displayedOrderAmount)}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{order.paymentMethod}</p>
                          </div>
                        </div>

                        {/* 5-Step Live Progress Stepper */}
                        {order.status !== 'cancelled_refunded' && (() => {
                          const stepIndex =
                            order.status === 'pending' || order.status === 'paid_pending_dispatch'
                              ? 0
                              : order.status === 'accepted'
                                ? 1
                                : order.status === 'arrived'
                                  ? 2
                                  : order.status === 'in_progress'
                                    ? 3
                                    : 4;
                          const labels = ['Créée', 'En route', 'Arrivé', 'En cours', 'Terminée'];
                          return (
                            <div className="grid grid-cols-5 gap-1.5 pt-2 border-t border-slate-100">
                              {labels.map((lbl, idx) => {
                                const passed = idx <= stepIndex;
                                const activeStep = idx === stepIndex && order.status !== 'completed';
                                return (
                                  <div key={lbl} className="space-y-1.5 text-center">
                                    <div
                                      className={`h-1.5 rounded-full transition-colors ${
                                        activeStep
                                          ? 'bg-[#0052D4]'
                                          : passed
                                            ? 'bg-emerald-500'
                                            : 'bg-slate-200'
                                      }`}
                                    />
                                    <p
                                      className={`text-[10px] font-bold truncate ${
                                        activeStep
                                          ? 'text-[#0052D4]'
                                          : passed
                                            ? 'text-emerald-700'
                                            : 'text-slate-400'
                                      }`}
                                    >
                                      {lbl}
                                    </p>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()}

                        {/* Multi-vehicle itemized breakdown + partial cancellation controls */}
                        <OrderVehicleChecklist
                          order={order}
                          clientId={account.uid}
                          onItemCancelled={(msg) => {
                            setErrorMsg(null);
                            setSuccessMsg(msg);
                          }}
                          onError={(errText) => setErrorMsg(errText)}
                        />

                        {/* Payment Status Banner: Waiting for provider acceptance vs Wave / Orange Money payment */}
                        {order.status !== 'cancelled_refunded' && (() => {
                          const hasPendingCheckoutRef = Boolean(
                            order.pendingPaymentToken || order.pendingTxId
                          );
                          const isAwaitingProvider =
                            order.status === 'pending' || order.status === 'paid_pending_dispatch';

                          if (isPendingPayment && isAwaitingProvider) {
                            return (
                              <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 flex items-start gap-2.5">
                                <Clock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                                <p className="text-xs font-semibold text-amber-950 leading-relaxed">
                                  Recherche d&apos;un prestataire en cours... Vous pourrez régler par Wave ou Orange Money dès qu&apos;un professionnel aura accepté votre demande.
                                </p>
                              </div>
                            );
                          }

                          if (isPendingPayment) {
                            return (
                              <div className="rounded-2xl bg-sky-50 border border-[#0052D4]/30 p-4 space-y-3">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2.5">
                                    <ShieldCheck className="w-5 h-5 text-[#0052D4] shrink-0 mt-0.5" />
                                    <div>
                                      <p className="text-xs font-extrabold text-slate-900">
                                        Votre prestataire est confirmé ! Réglez votre prestation maintenant ou à la fin du service :
                                      </p>
                                      <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                        Montant à régler :{' '}
                                        <span className="font-mono font-extrabold text-[#0052D4]">
                                          {formatFCFA(displayedOrderAmount)}
                                        </span>
                                      </p>
                                    </div>
                                  </div>
                                  {hasPendingCheckoutRef && (
                                    <button
                                      type="button"
                                      disabled={checkingOrderId === order.id}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleCheckExistingOrderPayment(order, { silent: false });
                                      }}
                                      className="min-h-[36px] px-3 rounded-xl bg-white border border-sky-200 hover:bg-sky-100 text-[#0052D4] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 shrink-0"
                                    >
                                      {checkingOrderId === order.id ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <RefreshCw className="w-3.5 h-3.5" />
                                      )}
                                      <span>Vérifier</span>
                                    </button>
                                  )}
                                </div>

                                <div className="grid grid-cols-2 gap-2.5">
                                  <button
                                    type="button"
                                    disabled={isInitiating || checkingOrderId === order.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handlePayExistingOrderOnline(order, 'wave');
                                    }}
                                    className="min-h-[46px] px-4 rounded-xl bg-[#1DC3F4] hover:bg-[#0EA5E9] text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs android-press"
                                  >
                                    <Smartphone className="w-4 h-4 shrink-0" />
                                    <span>Wave</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isInitiating || checkingOrderId === order.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handlePayExistingOrderOnline(order, 'orange_money');
                                    }}
                                    className="min-h-[46px] px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-xs android-press"
                                  >
                                    <Smartphone className="w-4 h-4 shrink-0" />
                                    <span>Orange Money</span>
                                  </button>
                                </div>
                              </div>
                            );
                          }

                          return (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>
                                {order.status === 'completed' && order.payoutDone === true
                                  ? 'Paiement en ligne validé · Prestataire crédité'
                                  : 'Paiement en ligne validé (Séquestre OK)'}
                              </span>
                            </div>
                          );
                        })()}

                        {/* Elapsed service duration recorded on completion */}
                        {typeof order.durationSeconds === 'number' && order.durationSeconds > 0 && (
                          <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-600 flex items-center gap-1.5">
                              <Timer className="w-4 h-4 text-[#0052D4]" />
                              <span>Durée d’intervention</span>
                            </span>
                            <span className="font-mono font-extrabold text-slate-900">
                              {formatDurationHMS(order.durationSeconds)}
                            </span>
                          </div>
                        )}

                        {order.providerId && (
                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                            <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                              <UserCheck className="w-4 h-4 text-emerald-600" />
                              <span>Prestataire : {order.providerName || 'Assigné'}</span>
                            </span>
                            {order.providerPhone && (
                              <a
                                href={`tel:${order.providerPhone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="min-h-[38px] px-3 rounded-xl bg-blue-50 border border-blue-200 inline-flex items-center gap-1.5 font-mono font-bold text-[#0052D4] hover:bg-blue-100 android-press"
                              >
                                <Phone className="w-3.5 h-3.5" />
                                <span>{order.providerPhone}</span>
                              </a>
                            )}
                          </div>
                        )}

                        {order.status === 'completed' && order.rated === true && typeof order.rating === 'number' && (
                          <div className="rounded-xl bg-amber-50/90 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-amber-900">
                              <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                              <span className="font-mono tabular-nums">{order.rating}/5</span>
                              <span>· Avis envoyé</span>
                            </span>
                            {order.reviewTags && order.reviewTags.length > 0 && (
                              <span className="text-[11px] font-semibold text-amber-800">
                                {order.reviewTags.join(' · ')}
                              </span>
                            )}
                          </div>
                        )}

                        {order.status === 'completed' && (
                          <div className="flex flex-col sm:flex-row gap-2">
                            {order.rated !== true && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDismissedRatingOrderIds((prev) =>
                                    prev.filter((id) => id !== order.id)
                                  );
                                  setExplicitRatingOrderId(order.id);
                                }}
                                className="flex-1 min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer android-press"
                              >
                                <Star className="w-4 h-4 fill-white" />
                                <span>Noter le prestataire</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedService(order.serviceType);
                                setIsUrgentWash(
                                  Boolean(order.isUrgent && order.serviceType === 'car_wash')
                                );
                                setNeighborhood(order.neighborhood || '');
                                setAddress(order.address || '');
                                setLandmark(order.location?.landmark || order.landmark || '');
                                setServiceDetail(order.serviceDetail || '');
                                if (order.clientPhone) setPhone(order.clientPhone);
                                setActiveTab('home');
                                setSuccessMsg('Adresse et prestation pré-remplies pour une nouvelle commande.');
                              }}
                              className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 flex items-center justify-center gap-1.5 cursor-pointer android-press"
                            >
                              <RefreshCw className="w-3.5 h-3.5 text-[#0052D4]" />
                              <span>Commander à nouveau</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: PROFIL */}
          {/* ============================================================== */}
          {activeTab === 'profile' && (
            <div className="space-y-5 animate-fadeIn">
              <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0A2563] via-[#0052D4] to-[#0284C7] text-white p-5 sm:p-6 shadow-md">
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.20),transparent_58%)]" />
                <div className="relative flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-extrabold text-base shrink-0">
                      {initials}
                    </div>
                    <div className="min-w-0">
                      <h1 className="text-lg sm:text-xl font-extrabold truncate">{account.displayName}</h1>
                      <p className="text-xs text-blue-100 mt-0.5 truncate">
                        Compte Client ·{' '}
                        {isPhoneAuthEmail(account.email)
                          ? account.phoneNumber || account.phone || 'Téléphone vérifié'
                          : account.email}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[11px] text-sky-100/90">Réservations</p>
                    <p className="font-mono text-lg font-extrabold tabular-nums">{orders.length}</p>
                  </div>
                </div>
              </div>

              {/* Personal Info Form */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs"
              >
                <h2 className="text-base font-extrabold text-slate-900">Informations personnelles</h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Nom complet
                    </label>
                    <input
                      type="text"
                      required
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      value={profilePhone}
                      onChange={(e) => setProfilePhone(e.target.value)}
                      placeholder="+221 77 123 45 67"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4]"
                    />
                  </div>
                </div>

                {account.email && !isPhoneAuthEmail(account.email) && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Email</label>
                    <input
                      type="email"
                      disabled
                      value={account.email}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-200 bg-[#F5F7FA] text-slate-500 text-sm"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={savingProfile}
                  className="min-h-[46px] px-5 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingProfile ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>Enregistrer</span>
                </button>
              </form>

              {/* Mon Véhicule Card (Plate, Model & Compressed JPEG 0.6 Photo) */}
              <form
                onSubmit={handleSaveVehicleProfile}
                className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0052D4]">
                      <Car className="w-4 h-4" />
                      <span>Identification pour le Lavage Auto</span>
                    </div>
                    <h2 className="mt-1 text-base font-extrabold text-slate-900">Mon Véhicule</h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Votre matricule et la photo de votre voiture aident le laveur à identifier rapidement votre véhicule.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Matricule du véhicule
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={profileVehiclePlate}
                      onChange={(e) => setProfileVehiclePlate(e.target.value.toUpperCase())}
                      placeholder="Ex: AA-123-BB"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-bold text-sm uppercase focus:outline-none focus:border-[#0052D4]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Modèle / Couleur
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={profileVehicleModel}
                      onChange={(e) => setProfileVehicleModel(e.target.value)}
                      placeholder="Ex: Toyota Corolla Grise"
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4]"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      Photo de votre voiture (1 photo max · compression auto)
                    </label>
                    {profileVehiclePhoto && (
                      <button
                        type="button"
                        onClick={() => setProfileVehiclePhoto('')}
                        className="text-xs font-bold text-rose-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Supprimer</span>
                      </button>
                    )}
                  </div>

                  <input
                    ref={vehicleFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleVehiclePhotoChange}
                    className="hidden"
                  />

                  {profileVehiclePhoto ? (
                    <div className="rounded-2xl border border-slate-200 bg-[#F5F7FA] p-3 flex flex-col sm:flex-row sm:items-center gap-4">
                      <img
                        src={profileVehiclePhoto}
                        alt={profileVehicleModel || 'Photo véhicule'}
                        className="w-full sm:w-44 h-32 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                      />
                      <div className="space-y-2 min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900">
                          Photo prête · visible par votre laveur certifié
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Optimisée automatiquement (JPEG 600px max) pour un chargement instantané sur mobile.
                        </p>
                        <button
                          type="button"
                          disabled={compressingVehiclePhoto}
                          onClick={() => vehicleFileInputRef.current?.click()}
                          className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          {compressingVehiclePhoto ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Camera className="w-4 h-4 text-[#0052D4]" />
                          )}
                          <span>Remplacer la photo</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={compressingVehiclePhoto}
                      onClick={() => vehicleFileInputRef.current?.click()}
                      className="w-full min-h-[96px] rounded-2xl border-2 border-dashed border-slate-300 bg-[#F5F7FA] hover:border-[#0052D4] hover:bg-sky-50/40 p-4 flex flex-col items-center justify-center gap-1.5 text-slate-600 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {compressingVehiclePhoto ? (
                        <>
                          <Loader2 className="w-6 h-6 animate-spin text-[#0052D4]" />
                          <span className="text-xs font-bold">Compression de l’image en cours...</span>
                        </>
                      ) : (
                        <>
                          <Upload className="w-6 h-6 text-[#0052D4]" />
                          <span className="text-xs font-extrabold text-slate-800">
                            Télécharger la photo de votre voiture
                          </span>
                          <span className="text-[11px] text-slate-500">
                            JPG, PNG ou WebP · redimensionnée automatiquement à 600px
                          </span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={savingVehicleProfile || compressingVehiclePhoto}
                  className="min-h-[46px] px-5 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-bold inline-flex items-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {savingVehicleProfile ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>Enregistrer mon véhicule</span>
                </button>
              </form>

              {/* Personal 4-Digit Secret Security PIN Card */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-bold text-[#0052D4]">
                      <KeyRound className="w-4 h-4" />
                      <span>Code secret de sécurité (4 chiffres)</span>
                    </div>
                    <h2 className="mt-1 text-base font-extrabold text-slate-900">
                      {account.hasSecretPin ? 'Modifier mon code secret' : 'Créer mon code secret'}
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Ce code personnel à 4 chiffres sécurise la connexion à votre compte Dokya.
                    </p>
                  </div>
                  {account.hasSecretPin && (
                    <span className="font-mono text-xs font-extrabold text-emerald-600 shrink-0">
                      Configuré (••••)
                    </span>
                  )}
                </div>

                <SecretPinSetupForm
                  requireCurrentPin={account.hasSecretPin && isPhoneAuthEmail(account.email)}
                  submitLabel={account.hasSecretPin ? 'Mettre à jour mon code secret' : 'Enregistrer mon code secret'}
                  onSubmitPin={async (pinCode, currentPin) => {
                    await saveUserSecretPin(account.uid, pinCode, {
                      phoneNumber: account.phoneNumber || account.phone,
                      currentPin
                    });
                    setSuccessMsg('Votre code secret à 4 chiffres a bien été enregistré.');
                  }}
                />
              </div>

              {/* Green Referral Card */}
              <div className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-100 text-xs font-bold">
                    <Gift className="w-4 h-4" />
                    <span>Code parrainage Dokya</span>
                  </div>
                  <p className="text-base font-extrabold">Partagez l’application avec vos proches</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-4 py-2 rounded-xl bg-white/15 border border-white/25 font-mono text-sm font-extrabold">
                    {referralCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="min-h-[44px] px-4 rounded-xl bg-white text-emerald-800 hover:bg-emerald-50 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedReferral ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedReferral ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>

              {/* Support & Sign Out */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F5F7FA] text-[#0052D4] flex items-center justify-center shrink-0">
                    <HelpCircle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900">Support & Protection Séquestre</h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      En cas d’annulation ou de litige avant la fin de l’intervention, l’équipe Dokya rembourse intégralement votre commande. Contact :{' '}
                      <span className="font-mono font-bold text-slate-900">peter25ngouala@gmail.com</span>
                    </p>
                    <a
                      href={SUPPORT_WHATSAPP_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-3 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>Service client WhatsApp · {SUPPORT_WHATSAPP_DISPLAY}</span>
                    </a>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                  <PWAInstallButton variant="hero" />
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[46px] px-5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-sm font-bold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Déconnexion</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ANDROID MATERIAL 3 BOTTOM NAVIGATION BAR (< 768px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-3 h-[68px]">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer android-press ${
                  active ? 'text-[#0052D4]' : 'text-slate-500'
                }`}
              >
                <div
                  className={`relative px-5 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#0052D4]/12' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[100px]">{item.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Online Payment Gateway Modal (Android Bottom Sheet on mobile) */}
      {checkoutSession && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/65 backdrop-blur-sm p-0 sm:p-4 animate-backdropIn">
          <div className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheetUp max-h-[90dvh] overflow-y-auto">
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <button
              type="button"
              onClick={() => {
                if (checkoutSession.mode === 'moneyfusion') {
                  setBackgroundSession({ session: checkoutSession, startedAt: Date.now() });
                } else {
                  persistCheckoutSession(null, checkoutSession.transactionId);
                }
                setCheckoutSession(null);
              }}
              disabled={isVerifying}
              aria-label="Fermer"
              className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <p className="text-xs font-bold text-[#0052D4]">Passerelle de paiement en ligne</p>
              <h3 className="mt-1 text-xl font-extrabold text-slate-900">Finaliser votre règlement</h3>
              <p className="mt-1 text-xs text-slate-500">
                Référence : <span className="font-mono">{checkoutSession.transactionId}</span>
              </p>
            </div>

            <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-slate-600">Service</span>
                <span className="font-bold text-slate-900">
                  {checkoutSession.isUrgent && checkoutSession.serviceType === 'car_wash'
                    ? 'Lavage Auto Urgent ⚡'
                    : dynamicCatalog[checkoutSession.serviceType].name}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Moyen de paiement</span>
                <span className="font-semibold text-slate-900">{checkoutSession.paymentMethodLabel}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2">
                <span className="font-bold text-slate-900">Total séquestre</span>
                <span className="font-mono text-lg font-extrabold text-[#0052D4] tabular-nums">
                  {formatFCFA(checkoutSession.amount)}
                </span>
              </div>
            </div>

            {checkoutSession.mode === 'moneyfusion' ? (
              <div className="space-y-3">
                <div className="rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-2.5 text-xs font-semibold text-blue-900 flex items-center gap-2">
                  <Loader2 className="w-4 h-4 text-[#0052D4] animate-spin shrink-0" />
                  <span>
                    Vérification automatique active… Dès validation sur Wave / Orange Money, votre commande et le wallet du prestataire sont mis à jour instantanément.
                  </span>
                </div>
                {checkoutSession.checkoutUrl && (
                  <a
                    href={checkoutSession.checkoutUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
                  >
                    <span>Ouvrir le guichet Money Fusion</span>
                    <ExternalLink className="w-4 h-4" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleConfirmGatewayPayment}
                  disabled={isVerifying}
                  className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isVerifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Vérifier maintenant</span>
                  )}
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  Mode passerelle interactive (aperçu) : cliquez ci-dessous pour confirmer le débit en ligne de{' '}
                  <strong className="font-mono">{formatFCFA(checkoutSession.amount)}</strong> et placer les fonds en séquestre.
                </div>
                <button
                  type="button"
                  onClick={handleConfirmGatewayPayment}
                  disabled={isVerifying}
                  className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isVerifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Confirmer le paiement ({formatFCFA(checkoutSession.amount)})</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Client Star Rating Modal (appears automatically when a booking completes and rated !== true) */}
      {pendingRatingOrder && !checkoutSession && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 animate-backdropIn">
          <form
            onSubmit={handleSubmitRating}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl animate-sheetUp max-h-[88dvh] flex flex-col overflow-hidden"
          >
            <button
              type="button"
              disabled={submittingRating}
              onClick={() => {
                setDismissedRatingOrderIds((prev) =>
                  prev.includes(pendingRatingOrder.id) ? prev : [...prev, pendingRatingOrder.id]
                );
                setExplicitRatingOrderId(null);
              }}
              aria-label="Fermer"
              className="absolute top-3 right-3 z-10 min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1" />

              <div className="text-center space-y-1 pt-0.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-500 flex items-center justify-center mx-auto">
                  <Star className="w-5 h-5 fill-amber-400" />
                </div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-600">
                  Prestation terminée · {pendingRatingOrder.id}
                </p>
                <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 leading-snug">
                  Comment s’est passée l’intervention ?
                </h3>
                <p className="text-xs text-slate-500">
                  {pendingRatingOrder.serviceName} par{' '}
                  <strong className="text-slate-800">
                    {pendingRatingOrder.providerName || 'votre prestataire Dokya'}
                  </strong>
                </p>
              </div>

              {/* 1 to 5 Interactive Stars */}
              <div className="space-y-1.5 text-center">
                <div className="flex items-center justify-center gap-2">
                  {[1, 2, 3, 4, 5].map((starVal) => {
                    const active = starVal <= ratingStars;
                    return (
                      <button
                        key={starVal}
                        type="button"
                        onClick={() => {
                          setRatingStars(starVal);
                          setRatingError(null);
                        }}
                        aria-label={`${starVal} étoile${starVal > 1 ? 's' : ''}`}
                        className={`min-h-[44px] min-w-[44px] rounded-2xl border flex items-center justify-center transition-all cursor-pointer android-press ${
                          active
                            ? 'bg-amber-50 border-amber-300 text-amber-500 scale-105'
                            : 'bg-slate-50 border-slate-200 text-slate-300 hover:text-amber-400'
                        }`}
                      >
                        <Star
                          className={`w-6 h-6 ${active ? 'fill-amber-400 text-amber-500' : ''}`}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs font-bold text-slate-600 font-mono tabular-nums">
                  {ratingStars > 0
                    ? `${ratingStars} / 5 étoile${ratingStars > 1 ? 's' : ''}`
                    : 'Touchez une étoile pour noter'}
                </p>
              </div>

              {/* Quick Selectable Badges */}
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-slate-700 text-center">
                  Points forts (facultatif)
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {QUICK_REVIEW_TAGS.map((tag) => {
                    const active = selectedReviewTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleToggleReviewTag(tag)}
                        className={`min-h-[36px] px-3 rounded-xl border text-xs font-bold transition-colors cursor-pointer android-press ${
                          active
                            ? 'bg-[#0052D4] border-[#0052D4] text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {active ? `✓ ${tag}` : tag}
                      </button>
                    );
                  })}
                </div>
              </div>

              {ratingError && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 text-center">
                  {ratingError}
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 sm:px-5 pt-2.5 pb-4 pb-safe sm:pb-4 border-t border-slate-100 bg-white space-y-1.5">
              <button
                type="submit"
                disabled={submittingRating || ratingStars < 1}
                className="w-full min-h-[46px] rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed android-press"
              >
                {submittingRating ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Star className="w-4 h-4 fill-white" />
                    <span>Envoyer mon avis</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={submittingRating}
                onClick={() => {
                  setDismissedRatingOrderIds((prev) =>
                    prev.includes(pendingRatingOrder.id) ? prev : [...prev, pendingRatingOrder.id]
                  );
                  setExplicitRatingOrderId(null);
                }}
                className="w-full min-h-[38px] rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                Plus tard
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 1. Location Permission Blocked -> Step-by-Step Settings Guide Modal */}
      {!checkoutSession &&
        !pendingRatingOrder &&
        (showLocationSettingsModal ||
          (activeTab === 'home' &&
            !clientCoords &&
            (gpsPermission === 'denied' || gpsErrorCode === 'PERMISSION_DENIED'))) && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/75 backdrop-blur-sm p-0 sm:p-4 animate-backdropIn">
            <div className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-5 animate-sheetUp max-h-[92dvh] overflow-y-auto">
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1" />

              {clientCoords && (
                <button
                  type="button"
                  onClick={() => setShowLocationSettingsModal(false)}
                  aria-label="Fermer"
                  className="absolute top-4 right-4 min-h-[38px] min-w-[38px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}

              <div className="flex flex-col items-center text-center space-y-2.5">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shadow-xs">
                  <ShieldAlert className="w-7 h-7" />
                </div>

                <h2 className="text-lg sm:text-xl font-extrabold tracking-tight text-slate-900">
                  Autorisation de localisation requise
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Votre navigateur ou votre téléphone bloque l’accès à votre position. Pour trouver un prestataire près de chez vous comme sur Yango, veuillez autoriser la localisation dans vos réglages.
                </p>
              </div>

              {/* Platform-adapted step-by-step guide */}
              <div className="space-y-2.5 text-left">
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Settings className="w-3.5 h-3.5 text-[#0052D4]" />
                  <span>Comment activer en 10 secondes :</span>
                </p>

                <div
                  className={`rounded-2xl border p-3.5 space-y-1 transition-colors ${
                    clientPlatform === 'ios'
                      ? 'border-[#0052D4] bg-sky-50/70'
                      : 'border-slate-200 bg-[#F5F7FA]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-[#0052D4]" />
                      <span>Sur iPhone (Safari)</span>
                    </span>
                    {clientPlatform === 'ios' && (
                      <span className="text-[10px] font-bold text-[#0052D4]">Votre appareil</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    <strong>Réglages</strong> &gt; <strong>Safari</strong> &gt; <strong>Localisation</strong> &gt; <strong>Autoriser</strong>{' '}
                    <span className="text-slate-500">
                      (ou Réglages &gt; Confidentialité &gt; Service de localisation).
                    </span>
                  </p>
                </div>

                <div
                  className={`rounded-2xl border p-3.5 space-y-1 transition-colors ${
                    clientPlatform === 'android'
                      ? 'border-[#0052D4] bg-sky-50/70'
                      : 'border-slate-200 bg-[#F5F7FA]'
                  }`}
                >
                  <p className="text-xs font-extrabold text-slate-900 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5">
                      <Smartphone className="w-3.5 h-3.5 text-emerald-600" />
                      <span>Sur Android (Chrome)</span>
                    </span>
                    {clientPlatform === 'android' && (
                      <span className="text-[10px] font-bold text-[#0052D4]">Votre appareil</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Touchez l’icône à gauche de l’adresse &gt; <strong>Paramètres du site</strong> &gt; <strong>Autorisations</strong> &gt; <strong>Position</strong> &gt; <strong>Autoriser</strong>.
                  </p>
                </div>

                {clientPlatform === 'desktop' && (
                  <div className="rounded-2xl border border-[#0052D4] bg-sky-50/70 p-3.5 space-y-1">
                    <p className="text-xs font-extrabold text-slate-900 flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Monitor className="w-3.5 h-3.5 text-[#0052D4]" />
                        <span>Sur ordinateur (Chrome / Safari / Edge)</span>
                      </span>
                      <span className="text-[10px] font-bold text-[#0052D4]">Votre appareil</span>
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">
                      Cliquez sur l’icône <strong>Paramètres / Cadenas</strong> à gauche de la barre d’adresse &gt; <strong>Localisation</strong> &gt; <strong>Autoriser</strong>.
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => requestHighAccuracyGps({ showFeedback: true, forceGeocode: true })}
                  disabled={capturingGps}
                  className="w-full min-h-[50px] rounded-2xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
                >
                  {capturingGps ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Détection GPS en cours...</span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="w-5 h-5" />
                      <span>Réessayer de détecter</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.location.reload();
                    }
                  }}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 cursor-pointer transition-colors android-press"
                >
                  <RefreshCw className="w-4 h-4 text-[#0052D4]" />
                  <span>J’ai activé / Actualiser la page</span>
                </button>

                {orders.length > 0 && !clientCoords && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowLocationSettingsModal(false);
                      setActiveTab('bookings');
                    }}
                    className="w-full min-h-[40px] rounded-xl text-xs font-bold text-slate-500 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    Consulter mes réservations ({orders.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

      {/* 2. Standard Yango-Style High-Precision GPS Prompt Modal on Home tab when permission is prompt / transient GPS error */}
      {activeTab === 'home' &&
        !clientCoords &&
        gpsPermission !== 'checking' &&
        gpsPermission !== 'denied' &&
        gpsErrorCode !== 'PERMISSION_DENIED' &&
        !showLocationSettingsModal &&
        !checkoutSession &&
        !pendingRatingOrder && (
          <div className="fixed inset-0 z-40 flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-sm p-0 sm:p-4 animate-backdropIn">
            <div className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-5 animate-sheetUp">
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1" />

              <div className="flex flex-col items-center text-center space-y-3">
                <div className="w-16 h-16 rounded-3xl bg-gradient-to-br from-[#0052D4] to-[#0284C7] text-white flex items-center justify-center shadow-lg">
                  <Navigation className="w-8 h-8" />
                </div>

                <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-slate-900 leading-snug uppercase">
                  PARTAGEZ VOTRE POSITION AFIN QUE NOUS PUISSIONS TROUVER PLUS RAPIDEMENT UN PRESTATAIRE DISPONIBLE
                </h2>

                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  Nous utilisons votre position GPS exacte pour identifier votre quartier et guider le travailleur jusqu’à votre porte.
                </p>
              </div>

              {gpsErrorDetail && (gpsErrorCode === 'POSITION_UNAVAILABLE' || gpsErrorCode === 'TIMEOUT' || gpsErrorCode === 'UNSUPPORTED') && (
                <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 space-y-1.5 text-left">
                  <p className="text-xs font-extrabold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>{gpsErrorDetail}</span>
                  </p>
                </div>
              )}

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() => requestHighAccuracyGps({ showFeedback: true, forceGeocode: true })}
                  disabled={capturingGps}
                  className="w-full min-h-[52px] rounded-2xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm sm:text-base font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
                >
                  {capturingGps ? (
                    <>
                      <Loader2 className="w-5 h-5 animate-spin" />
                      <span>Recherche GPS haute précision...</span>
                    </>
                  ) : gpsErrorDetail ? (
                    <>
                      <RefreshCw className="w-5 h-5" />
                      <span>Réessayer de détecter</span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="w-5 h-5" />
                      <span>Partager votre position</span>
                    </>
                  )}
                </button>

                {orders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="w-full min-h-[42px] rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer transition-colors"
                  >
                    Consulter mes réservations ({orders.length})
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
    </div>
  );
};
