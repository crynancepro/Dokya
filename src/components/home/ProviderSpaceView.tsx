import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Home,
  Car,
  Sparkles,
  Settings,
  Bell,
  BellRing,
  Star,
  CheckCircle2,
  ArrowRight,
  Wallet,
  Gift,
  Copy,
  Check,
  MapPin,
  Phone,
  Calendar,
  Clock,
  KeyRound,
  Play,
  ShieldCheck,
  ShieldAlert,
  ChevronRight,
  HelpCircle,
  LogOut,
  TrendingUp,
  MessageSquare,
  ArrowDownToLine,
  Loader2,
  AlertCircle,
  X,
  Navigation,
  AlertTriangle,
  Lock,
  Eye,
  EyeOff,
  Volume2,
  ExternalLink,
  Zap
} from 'lucide-react';
import {
  HIGH_ACCURACY_GEO_OPTIONS,
  buildGoogleMapsSearchLink,
  reverseGeocodeNominatim
} from '../../lib/geolocation';
import {
  HomeUserAccount,
  ProviderAdminAlert,
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  ServiceOrder,
  URGENT_CAR_WASH_DEFAULT,
  WithdrawalMethod,
  WithdrawalRequest,
  formatDurationHMS,
  formatFCFA
} from '../../types/homeServices';
import {
  acceptServiceOrder,
  markProviderAlertRead,
  saveUserSecretPin,
  submitWithdrawalRequest,
  subscribeToAvailableProviderOrders,
  subscribeToProviderAlerts,
  subscribeToProviderAssignedOrders,
  subscribeToProviderWithdrawals,
  toggleProviderOnlineStatus,
  updateProviderLiveLocation
} from '../../lib/homeServicesDb';
import {
  getNotificationPermissionState,
  requestNotificationPermission,
  sendBackgroundMissionNotification,
  startLoopingMissionAlert,
  stopLoopingMissionAlert,
  unlockAlertAudio
} from '../../lib/providerAlerts';
import { auth } from '../../lib/firebase';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { PIN_REGEX, isPhoneAuthEmail } from '../../lib/secretPin';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { ProviderNavigationView } from './ProviderNavigationView';
import { SecretPinSetupForm } from './SecretPinSetupForm';

interface ProviderSpaceViewProps {
  account: HomeUserAccount;
  providerRole: 'operator' | 'cleaner';
  onSignOut: () => void;
  onSwitchAdminView?: () => void;
}

type ProviderTab = 'home' | 'missions' | 'settings';
type MissionsSubTab = 'pending' | 'history';
type HistoryFilter = 'all' | 'accepted' | 'completed' | 'cancelled';
type ActiveModal = null | 'withdraw' | 'earnings' | 'reviews' | 'referral' | 'support' | 'notifications' | 'change_pin';

export const ProviderSpaceView: React.FC<ProviderSpaceViewProps> = ({
  account,
  providerRole,
  onSignOut,
  onSwitchAdminView
}) => {
  const isOperator = providerRole === 'operator';
  const isCertified = account.isCertified === true;
  const serviceType = isOperator ? 'car_wash' : 'home_cleaning';
  const { pricing: livePricing, catalog: dynamicCatalog } = useDynamicPricing();
  const catalog = dynamicCatalog[serviceType];
  const urgentProviderShare = (livePricing.car_wash_urgent || URGENT_CAR_WASH_DEFAULT).providerShare;
  const ServiceIcon = isOperator ? Car : Sparkles;

  const roleLabels = {
    missionsTab: isOperator ? 'Mes Lavages' : 'Mes Nettoyages',
    codePrefix: isOperator ? 'OP' : 'AG',
    detailLabel: isOperator ? 'Véhicule' : 'Logement',
    activeBannerPrefix: isOperator ? 'Lavage assigné' : 'Nettoyage assigné',
    avgDuration: isOperator ? '38 min' : '2h 15',
    spaceTitle: isOperator ? 'Espace Laveur Auto' : 'Espace Nettoyeur Maison'
  };

  const providerTheme = isOperator
    ? {
        brandGradient: 'from-[#0A2563] via-[#0052D4] to-[#0284C7]',
        walletGradient: 'from-[#0B1F4D] via-[#0F2758] to-[#1E3A8A]',
        walletAccentText: 'text-sky-200',
        walletBtnText: 'text-[#1E3A8A]',
        primaryBg: 'bg-[#0052D4] hover:bg-[#1E3A8A]',
        activeNavBg: 'bg-[#0052D4] text-white shadow-xs',
        primaryText: 'text-[#0052D4]',
        softIconBg: 'bg-sky-50 text-[#0052D4]',
        subTabActiveText: 'bg-white text-[#1E3A8A] shadow-xs',
        bottomNavActive: 'text-[#0052D4]',
        bottomNavPill: 'bg-[#0052D4]/12',
        ringStroke: '#0052D4'
      }
    : {
        brandGradient: 'from-[#064E3B] via-[#059669] to-[#0D9488]',
        walletGradient: 'from-[#042F2E] via-[#064E3B] to-[#0F766E]',
        walletAccentText: 'text-emerald-200',
        walletBtnText: 'text-[#064E3B]',
        primaryBg: 'bg-[#059669] hover:bg-[#047857]',
        activeNavBg: 'bg-[#059669] text-white shadow-xs',
        primaryText: 'text-[#059669]',
        softIconBg: 'bg-emerald-50 text-[#059669]',
        subTabActiveText: 'bg-white text-[#064E3B] shadow-xs',
        bottomNavActive: 'text-[#059669]',
        bottomNavPill: 'bg-[#059669]/12',
        ringStroke: '#059669'
      };

  const uniqueCode = `${roleLabels.codePrefix}-${account.uid.slice(0, 6).toUpperCase()}`;
  const referralCode = account.referralCode || `DOK-${account.uid.slice(0, 6).toUpperCase()}`;
  const firstName = (account.displayName || 'Prestataire').trim().split(' ')[0];
  const initials = (account.displayName || 'DK')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const getGroupVehicleSummary = (order: ServiceOrder) => {
    if (order.serviceType !== 'car_wash') return null;
    const count = order.activeVehicleCount ?? order.vehicleCount ?? 1;
    if (count < 2 && !order.isGroupOrder) return null;
    const std = order.standardCount ?? 0;
    const urg = order.urgentCount ?? 0;
    const completed = order.completedVehicleCount ?? 0;
    const mins = order.estimatedDurationMinutes ?? 0;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    const durationLabel =
      mins > 0 ? (hrs > 0 ? `${hrs}h${rem > 0 ? ` ${rem} min` : ''}` : `${mins} min`) : '';
    return { count, std, urg, completed, durationLabel };
  };

  const [activeTab, setActiveTab] = useState<ProviderTab>('home');
  const [missionsSubTab, setMissionsSubTab] = useState<MissionsSubTab>('pending');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const [availableOrders, setAvailableOrders] = useState<ServiceOrder[]>([]);
  const [assignedOrders, setAssignedOrders] = useState<ServiceOrder[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);

  const [togglingOnline, setTogglingOnline] = useState(false);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [navigatingMissionId, setNavigatingMissionId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('1000');
  const [withdrawMethod, setWithdrawMethod] = useState<WithdrawalMethod>('Wave');
  const [withdrawDestination, setWithdrawDestination] = useState<string>(account.phone || '');
  const [withdrawPin, setWithdrawPin] = useState<string>('');
  const [showWithdrawPin, setShowWithdrawPin] = useState(false);
  const [submittingWithdraw, setSubmittingWithdraw] = useState(false);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Yango-style live incoming mission alert state
  const [incomingAlertOrder, setIncomingAlertOrder] = useState<ServiceOrder | null>(null);
  const [alertAudioBlocked, setAlertAudioBlocked] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermissionState()
  );
  const [providerAlerts, setProviderAlerts] = useState<ProviderAdminAlert[]>([]);
  const [geoSyncState, setGeoSyncState] = useState<'idle' | 'locating' | 'ready' | 'error'>('idle');
  const [geoErrorNote, setGeoErrorNote] = useState<string | null>(null);
  const ignoredAlertIdsRef = useRef<Set<string>>(new Set());
  const alertedOrderIdsRef = useRef<Set<string>>(new Set());
  const seenAdminAlertIdsRef = useRef<Set<string>>(new Set());
  const gpsInitAttemptedRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);
  const prevWalletBalanceRef = useRef<number>(account.walletBalance);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const isRealProviderAccount = account.role === 'operator' || account.role === 'cleaner';

  const syncProviderGpsLocation = async (explicitIsAvailable?: boolean) => {
    if (!isRealProviderAccount || account.isSuspended) return;
    if (!auth.currentUser || auth.currentUser.uid !== account.uid) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoSyncState('error');
      setGeoErrorNote('Géolocalisation non prise en charge sur cet appareil.');
      return;
    }
    setGeoSyncState('locating');
    setGeoErrorNote(null);
    try {
      const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, HIGH_ACCURACY_GEO_OPTIONS);
      });
      if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) {
        return;
      }
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      let neighborhood = account.currentNeighborhood || 'Position détectée';
      try {
        const place = await reverseGeocodeNominatim(lat, lng);
        if (place.neighborhood) {
          neighborhood = place.neighborhood;
        }
      } catch {
        // Fallback silently to existing or generic label if Nominatim fails
      }
      if (!isMountedRef.current || !auth.currentUser || auth.currentUser.uid !== account.uid) {
        return;
      }
      await updateProviderLiveLocation(account.uid, {
        lat,
        lng,
        neighborhood,
        isAvailable: account.isSuspended
          ? false
          : typeof explicitIsAvailable === 'boolean'
            ? explicitIsAvailable
            : account.isOnline
      });
      if (isMountedRef.current) {
        setGeoSyncState('ready');
      }
    } catch (err: any) {
      if (!isMountedRef.current) return;
      setGeoSyncState('error');
      if (err?.code === 1) {
        setGeoErrorNote('Autorisez la localisation GPS pour afficher votre quartier en direct.');
      } else {
        setGeoErrorNote('Position GPS temporairement indisponible.');
      }
    }
  };

  useEffect(() => {
    if (!isRealProviderAccount || account.isSuspended) return;
    if (!auth.currentUser || auth.currentUser.uid !== account.uid) return;
    if (gpsInitAttemptedRef.current === account.uid) return;
    gpsInitAttemptedRef.current = account.uid;
    void syncProviderGpsLocation();
  }, [account.uid, account.isSuspended, isRealProviderAccount]);

  useEffect(() => {
    const prev = prevWalletBalanceRef.current;
    if (account.walletBalance > prev) {
      const diff = account.walletBalance - prev;
      setSuccessMsg(
        `+${formatFCFA(diff)} crédités sur votre Wallet ! Nouveau solde : ${formatFCFA(account.walletBalance)}.`
      );
    }
    prevWalletBalanceRef.current = account.walletBalance;
  }, [account.walletBalance]);

  useEffect(() => {
    const unsubAssigned = subscribeToProviderAssignedOrders(account.uid, setAssignedOrders);
    const unsubWithdrawals = subscribeToProviderWithdrawals(account.uid, setWithdrawals);
    const unsubAlerts = subscribeToProviderAlerts(account.uid, setProviderAlerts);
    if (!isCertified) {
      setAvailableOrders([]);
      stopLoopingMissionAlert();
      setIncomingAlertOrder(null);
      setAlertAudioBlocked(false);
      return () => {
        unsubAssigned();
        unsubWithdrawals();
        unsubAlerts();
        stopLoopingMissionAlert();
      };
    }
    const unsubAvail = subscribeToAvailableProviderOrders(serviceType, setAvailableOrders);
    return () => {
      unsubAvail();
      unsubAssigned();
      unsubWithdrawals();
      unsubAlerts();
      stopLoopingMissionAlert();
    };
  }, [account.uid, serviceType, isCertified]);

  const unreadProviderAlerts = useMemo(
    () => providerAlerts.filter((a) => !a.read),
    [providerAlerts]
  );

  useEffect(() => {
    for (const alert of unreadProviderAlerts) {
      if (alert.type === 'reassigned_removed' && navigatingMissionId === alert.orderId) {
        setNavigatingMissionId(null);
        stopLoopingMissionAlert();
      }
      if (seenAdminAlertIdsRef.current.has(alert.id)) continue;
      seenAdminAlertIdsRef.current.add(alert.id);
      if (alert.type === 'admin_assigned' && !account.isSuspended) {
        void startLoopingMissionAlert().then(({ audioBlocked }) => {
          setAlertAudioBlocked(audioBlocked);
        });
        if (typeof document !== 'undefined' && document.hidden) {
          void sendBackgroundMissionNotification({
            orderId: alert.orderId,
            title: alert.title,
            body: alert.message
          });
        }
      }
    }
  }, [unreadProviderAlerts, account.isSuspended, navigatingMissionId]);

  // Unlock browser audio on first user interaction so incoming alerts can ring immediately
  useEffect(() => {
    const handleFirstGesture = () => {
      void unlockAlertAudio().then((ok) => {
        if (ok && incomingAlertOrder && alertAudioBlocked) {
          void startLoopingMissionAlert().then(({ audioBlocked }) =>
            setAlertAudioBlocked(audioBlocked)
          );
        }
      });
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };
  }, [incomingAlertOrder, alertAudioBlocked]);

  const activeMissions = useMemo(
    () =>
      assignedOrders.filter(
        (o) => o.status === 'accepted' || o.status === 'arrived' || o.status === 'in_progress'
      ),
    [assignedOrders]
  );
  const completedMissions = useMemo(
    () => assignedOrders.filter((o) => o.status === 'completed'),
    [assignedOrders]
  );

  const filteredAssignedOrders = useMemo(() => {
    if (historyFilter === 'all') return assignedOrders;
    if (historyFilter === 'accepted') {
      return assignedOrders.filter(
        (o) => o.status === 'accepted' || o.status === 'arrived' || o.status === 'in_progress'
      );
    }
    if (historyFilter === 'completed') {
      return assignedOrders.filter((o) => o.status === 'completed');
    }
    return assignedOrders.filter((o) => o.status === 'cancelled_refunded');
  }, [assignedOrders, historyFilter]);

  const profileCompletion = useMemo(() => {
    let score = 25; // email/account created
    if (account.displayName && account.displayName.length >= 2) score += 25;
    if (account.phone && account.phone.length >= 6) score += 25;
    if (isCertified) score += 25;
    return score;
  }, [account.displayName, account.phone, isCertified]);

  const completionRate = useMemo(() => {
    const finalized = assignedOrders.filter(
      (o) => o.status === 'completed' || o.status === 'cancelled_refunded'
    );
    if (finalized.length === 0) return '100%';
    const pct = Math.round((completedMissions.length / finalized.length) * 100);
    return `${pct}%`;
  }, [assignedOrders, completedMissions.length]);

  const providerRatingStats = useMemo(() => {
    if (
      typeof account.totalReviews === 'number' &&
      account.totalReviews > 0 &&
      typeof account.ratingSum === 'number' &&
      account.ratingSum > 0
    ) {
      return {
        average: Math.round((account.ratingSum / account.totalReviews) * 10) / 10,
        totalReviews: account.totalReviews
      };
    }
    if (
      typeof account.totalReviews === 'number' &&
      account.totalReviews > 0 &&
      typeof account.averageRating === 'number' &&
      account.averageRating > 0
    ) {
      return {
        average: Number(account.averageRating.toFixed(1)),
        totalReviews: account.totalReviews
      };
    }
    const ratedMissions = completedMissions.filter(
      (o) => typeof o.rating === 'number' && o.rating >= 1 && o.rating <= 5
    );
    if (ratedMissions.length === 0) {
      return { average: null as number | null, totalReviews: 0 };
    }
    const sum = ratedMissions.reduce((acc, o) => acc + Number(o.rating || 0), 0);
    return {
      average: Math.round((sum / ratedMissions.length) * 10) / 10,
      totalReviews: ratedMissions.length
    };
  }, [account.averageRating, account.ratingSum, account.totalReviews, completedMissions]);

  const ratedMissionsList = useMemo(
    () =>
      completedMissions.filter(
        (o) => o.rated === true && typeof o.rating === 'number' && o.rating >= 1 && o.rating <= 5
      ),
    [completedMissions]
  );

  const canWithdraw = !account.isSuspended && account.walletBalance >= 1000;
  const primaryActiveMission = activeMissions[0] || null;
  const notificationCount = availableOrders.length + activeMissions.length;

  // Trigger Yango-style sound + vibration + background notification on newly arriving pending orders
  useEffect(() => {
    if (account.isSuspended || !isCertified) {
      stopLoopingMissionAlert();
      setIncomingAlertOrder(null);
      return;
    }

    if (
      incomingAlertOrder &&
      !availableOrders.some((order) => order.id === incomingAlertOrder.id)
    ) {
      stopLoopingMissionAlert();
      setIncomingAlertOrder(null);
      setAlertAudioBlocked(false);
    }

    const nextCandidate = availableOrders.find(
      (order) =>
        !ignoredAlertIdsRef.current.has(order.id) &&
        !alertedOrderIdsRef.current.has(order.id)
    );

    if (!nextCandidate || navigatingMissionId) return;

    alertedOrderIdsRef.current.add(nextCandidate.id);
    setIncomingAlertOrder(nextCandidate);

    void startLoopingMissionAlert().then(({ audioBlocked }) => {
      setAlertAudioBlocked(audioBlocked);
    });

    if (typeof document !== 'undefined' && document.hidden) {
      void sendBackgroundMissionNotification({
        orderId: nextCandidate.id,
        title: `Nouvelle mission ${catalog.name} !`,
        body: `${nextCandidate.neighborhood} · ${nextCandidate.scheduledAt || 'Dès que possible'} · +${formatFCFA(nextCandidate.providerShare)}`
      });
    }
  }, [availableOrders, account.isSuspended, isCertified, incomingAlertOrder, navigatingMissionId, catalog.name]);

  const handleEnableSystemNotifications = async () => {
    await unlockAlertAudio();
    const perm = await requestNotificationPermission();
    setNotifPermission(perm);
    if (perm === 'granted') {
      setSuccessMsg('Alertes sonores et notifications en arrière-plan activées.');
    }
  };

  const handleToggleOnline = async () => {
    if (account.isSuspended) {
      setErrorMsg('Votre compte est suspendu par l’administrateur.');
      return;
    }
    void unlockAlertAudio();
    if (!account.isOnline && notifPermission === 'default') {
      void requestNotificationPermission().then(setNotifPermission);
    }
    const nextOnline = !account.isOnline;
    setTogglingOnline(true);
    setErrorMsg(null);
    try {
      await toggleProviderOnlineStatus(account.uid, nextOnline);
      if (nextOnline) {
        void syncProviderGpsLocation(true);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible de modifier votre disponibilité.');
    } finally {
      setTogglingOnline(false);
    }
  };

  const handleDismissIncomingAlert = (orderId: string) => {
    stopLoopingMissionAlert();
    setAlertAudioBlocked(false);
    ignoredAlertIdsRef.current.add(orderId);
    setIncomingAlertOrder(null);
  };

  const handleAcceptMission = async (orderId: string) => {
    if (account.isSuspended) {
      setErrorMsg('Votre compte est suspendu : acceptation impossible.');
      return;
    }
    if (!isCertified) {
      setErrorMsg('Compte en attente de certification administrative pour accéder aux missions.');
      return;
    }
    stopLoopingMissionAlert();
    setAlertAudioBlocked(false);
    ignoredAlertIdsRef.current.add(orderId);
    if (incomingAlertOrder?.id === orderId) {
      setIncomingAlertOrder(null);
    }
    setBusyOrderId(orderId);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await acceptServiceOrder(orderId, {
        uid: account.uid,
        displayName: account.displayName,
        phone: account.phone
      });
      setMissionsSubTab('history');
      setHistoryFilter('accepted');
      setActiveTab('missions');
      setNavigatingMissionId(orderId);
      setSuccessMsg(
        `Mission ${orderId} acceptée ! La vue navigation GPS et appel direct sont ouverts.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Impossible d’accepter cette mission.');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleOpenWithdraw = () => {
    if (!canWithdraw) {
      setErrorMsg('Un solde minimum de 1 000 FCFA est requis pour effectuer un retrait.');
      return;
    }
    setWithdrawAmount(String(Math.max(1000, account.walletBalance)));
    setWithdrawDestination(account.phone || '');
    setWithdrawPin('');
    setShowWithdrawPin(false);
    setErrorMsg(null);
    setActiveModal('withdraw');
  };

  const handleSubmitWithdraw = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);
    const numAmount = Math.round(Number(withdrawAmount) || 0);
    if (numAmount < 1000) {
      setErrorMsg('Le montant minimum de retrait est de 1 000 FCFA.');
      return;
    }
    if (numAmount > account.walletBalance) {
      setErrorMsg(`Solde disponible insuffisant (${formatFCFA(account.walletBalance)}).`);
      return;
    }
    if (!PIN_REGEX.test(withdrawPin)) {
      setErrorMsg('Veuillez saisir votre code secret de sécurité à 4 chiffres.');
      return;
    }

    setSubmittingWithdraw(true);
    try {
      const withdrawalId = await submitWithdrawalRequest({
        providerId: account.uid,
        providerName: account.displayName,
        providerRole,
        amount: numAmount,
        paymentMethod: withdrawMethod,
        destination: withdrawDestination,
        secretPin: withdrawPin
      });
      setWithdrawPin('');
      setActiveModal(null);
      setSuccessMsg(
        `Retrait ${withdrawalId} de ${formatFCFA(numAmount)} envoyé (${withdrawMethod}). Statut : en attente.`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la demande de retrait.');
    } finally {
      setSubmittingWithdraw(false);
    }
  };

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText(referralCode).catch(() => {});
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const navItems: Array<{
    id: ProviderTab;
    label: string;
    icon: React.FC<{ className?: string }>;
    badge?: number;
  }> = [
    { id: 'home', label: 'Accueil', icon: Home },
    {
      id: 'missions',
      label: roleLabels.missionsTab,
      icon: ServiceIcon,
      badge: activeMissions.length + availableOrders.length
    },
    { id: 'settings', label: 'Paramètres', icon: Settings }
  ];

  const navigatingMission = useMemo(
    () =>
      navigatingMissionId
        ? assignedOrders.find(
            (m) =>
              m.id === navigatingMissionId &&
              (m.status === 'accepted' || m.status === 'arrived' || m.status === 'in_progress')
          ) || null
        : null,
    [navigatingMissionId, assignedOrders]
  );

  // Circle SVG math for profile completion ring
  const ringRadius = 24;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference - (profileCompletion / 100) * ringCircumference;

  if (navigatingMission) {
    return (
      <ProviderNavigationView
        mission={navigatingMission}
        account={account}
        onBack={() => setNavigatingMissionId(null)}
        onMissionCompleted={(creditedAmount, isPaidOnline) => {
          setNavigatingMissionId(null);
          setActiveTab('home');
          setSuccessMsg(
            isPaidOnline
              ? `Mission terminée avec succès ! Votre portefeuille a été crédité de +${formatFCFA(creditedAmount)}.`
              : 'Travail terminé — En attente du paiement Wave/Orange Money du client'
          );
        }}
      />
    );
  }

  return (
    <div className="min-h-dvh bg-[#F5F7FA] text-slate-900 md:flex">
      {/* ANDROID MOBILE TOP APPBAR (< 768px) */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="h-14 px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl bg-gradient-to-br ${providerTheme.brandGradient} text-white flex items-center justify-center shrink-0 shadow-xs`}
            >
              <ServiceIcon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-slate-900 truncate leading-tight">
                {roleLabels.spaceTitle}
              </p>
              <p className="text-[11px] font-medium text-slate-500 truncate leading-tight">
                {firstName} · {account.currentNeighborhood || uniqueCode}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleOnline}
              disabled={togglingOnline || account.isSuspended}
              className={`min-h-[36px] px-3 rounded-full text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 android-press ${
                account.isOnline
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  account.isOnline ? 'bg-white' : 'bg-slate-400'
                }`}
              />
              <span>{account.isOnline ? 'En ligne' : 'Hors ligne'}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveModal('notifications')}
              aria-label="Notifications"
              className="relative min-h-[38px] min-w-[38px] rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-800 cursor-pointer android-press"
            >
              <Bell className="w-4 h-4" />
              {notificationCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {notificationCount}
                </span>
              )}
            </button>
            {onSwitchAdminView && (
              <button
                type="button"
                onClick={onSwitchAdminView}
                className="min-h-[36px] px-2.5 rounded-xl bg-slate-900 text-white text-[11px] font-bold cursor-pointer android-press"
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
          <div className="flex items-center gap-3 px-1">
            <div
              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${providerTheme.brandGradient} text-white flex items-center justify-center shadow-xs shrink-0`}
            >
              <ServiceIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-slate-900 truncate">
                {roleLabels.spaceTitle}
              </p>
              <p className="text-xs font-medium text-slate-500 truncate">
                {catalog.providerLabel} · {uniqueCode}
              </p>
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
                      ? providerTheme.activeNavBg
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
                        active ? 'text-white/90' : providerTheme.primaryText
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Sidebar quick wallet summary */}
          <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200/90 p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-slate-500">Solde disponible</p>
              <Wallet className={`w-4 h-4 ${providerTheme.primaryText}`} />
            </div>
            <p className="text-xl font-extrabold font-mono tabular-nums text-slate-900">
              {formatFCFA(account.walletBalance)}
            </p>
            <button
              type="button"
              onClick={handleOpenWithdraw}
              disabled={!canWithdraw}
              className={`w-full min-h-[40px] rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold ${providerTheme.primaryText} disabled:opacity-50 cursor-pointer transition-colors`}
            >
              Retirer mon argent
            </button>
          </div>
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

      {/* MAIN CONTENT AREA */}
      <div className="flex-1 min-w-0 pb-24 md:pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 space-y-5">
          {/* Suspension / Error / Success Alerts */}
          {account.isSuspended && (
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-rose-900 text-sm font-semibold flex items-center gap-3">
              <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0" />
              <span>
                Votre compte est suspendu par l’administration. Vous ne pouvez pas accepter de missions ni retirer vos gains.
              </span>
            </div>
          )}

          {!account.isSuspended && !isCertified && (
            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-amber-950 text-sm font-semibold flex items-center gap-3">
              <Lock className="w-5 h-5 text-amber-600 shrink-0" />
              <span>
                Compte en attente de certification administrative pour accéder aux missions.
              </span>
            </div>
          )}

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

          {unreadProviderAlerts.map((alert) => {
            const isRemoval = alert.type === 'reassigned_removed';
            return (
              <div
                key={alert.id}
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs ${
                  isRemoval
                    ? 'bg-amber-50 border-amber-300 text-amber-950'
                    : 'bg-sky-50 border-sky-300 text-slate-900'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  {isRemoval ? (
                    <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  ) : (
                    <BellRing className="w-5 h-5 text-[#0052D4] shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-xs font-extrabold uppercase tracking-wide">
                      {alert.title}
                    </p>
                    <p className="text-sm font-medium leading-snug">{alert.message}</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {!isRemoval && (
                    <button
                      type="button"
                      onClick={() => {
                        stopLoopingMissionAlert();
                        setAlertAudioBlocked(false);
                        void markProviderAlertRead(alert.id);
                        setMissionsSubTab('history');
                        setHistoryFilter('accepted');
                        setActiveTab('missions');
                        setNavigatingMissionId(alert.orderId);
                      }}
                      className="min-h-[40px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Navigation className="w-3.5 h-3.5" />
                      <span>Ouvrir la mission</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      stopLoopingMissionAlert();
                      setAlertAudioBlocked(false);
                      void markProviderAlertRead(alert.id);
                    }}
                    className="min-h-[40px] px-3.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    {isRemoval ? 'Compris' : 'Fermer'}
                  </button>
                </div>
              </div>
            );
          })}

          {/* ============================================================== */}
          {/* TAB 1: ACCUEIL */}
          {/* ============================================================== */}
          {activeTab === 'home' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Role-Themed Gradient Header */}
              <div
                className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${providerTheme.brandGradient} text-white p-5 sm:p-6 shadow-md`}
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.22),transparent_58%)]" />
                <div className="relative flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 backdrop-blur-xs text-white flex items-center justify-center font-extrabold text-base shrink-0">
                      {initials || 'DK'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                        {roleLabels.spaceTitle}
                      </p>
                      <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight truncate">
                        Bonjour {firstName}
                      </h1>
                      <p className="text-xs text-white/85 truncate mt-0.5 flex items-center gap-1.5">
                        <span>{catalog.providerLabel} · {uniqueCode}</span>
                        {account.currentNeighborhood && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 font-bold text-white">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {account.currentNeighborhood}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveModal('notifications')}
                    aria-label="Notifications"
                    className="relative min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white transition-colors cursor-pointer shrink-0"
                  >
                    <Bell className="w-5 h-5" />
                    {notificationCount > 0 && (
                      <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                        {notificationCount}
                      </span>
                    )}
                  </button>
                </div>

                {/* Clickable Availability Status & Quick Install */}
                <div className="relative mt-5 pt-4 border-t border-white/15 flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={handleToggleOnline}
                    disabled={togglingOnline || account.isSuspended}
                    className={`min-h-[44px] px-4 rounded-full text-xs font-extrabold inline-flex items-center gap-2 transition-all cursor-pointer disabled:opacity-60 android-press ${
                      account.isOnline
                        ? 'bg-emerald-400 text-emerald-950 hover:bg-emerald-300 shadow-xs'
                        : 'bg-white/15 text-white hover:bg-white/25 border border-white/20'
                    }`}
                  >
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${
                        account.isOnline ? 'bg-emerald-900' : 'bg-slate-300'
                      }`}
                    />
                    <span>{account.isOnline ? 'En ligne · Prêt à recevoir' : 'Hors ligne'}</span>
                  </button>

                  <div className="flex items-center gap-2 md:hidden">
                    <PWAInstallButton variant="header" />
                  </div>
                </div>
              </div>

              {/* Stats Block: Note moyenne & Nombre de missions réalisées */}
              <div className="grid grid-cols-2 gap-3.5">
                <button
                  type="button"
                  onClick={() => setActiveModal('reviews')}
                  className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-xs text-left hover:border-amber-300 transition-colors cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-500">Note moyenne</p>
                    <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-slate-900">
                    {providerRatingStats.average !== null
                      ? `${providerRatingStats.average.toFixed(1)} ★`
                      : '—'}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    {providerRatingStats.totalReviews > 0
                      ? `${providerRatingStats.totalReviews} avis client${providerRatingStats.totalReviews > 1 ? 's' : ''}`
                      : 'En attente de premier avis'}
                  </p>
                </button>

                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 sm:p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold text-slate-500">Missions réalisées</p>
                    <ServiceIcon className={`w-4 h-4 ${providerTheme.primaryText}`} />
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-extrabold font-mono tabular-nums text-slate-900">
                    {completedMissions.length}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Gain net :{' '}
                    <span className="font-mono font-semibold text-slate-700">
                      {isOperator
                        ? `${formatFCFA(catalog.providerShare)} · ⚡ ${formatFCFA(urgentProviderShare)}`
                        : formatFCFA(catalog.providerShare)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Orange Alert Banner when Active Mission Exists */}
              {primaryActiveMission && (() => {
                const bannerLat = primaryActiveMission.location?.lat ?? primaryActiveMission.clientLat;
                const bannerLng = primaryActiveMission.location?.lng ?? primaryActiveMission.clientLng;
                const bannerMapsLink =
                  primaryActiveMission.location?.googleMapsLink ||
                  primaryActiveMission.googleMapsLink ||
                  (typeof bannerLat === 'number' && typeof bannerLng === 'number'
                    ? buildGoogleMapsSearchLink(bannerLat, bannerLng)
                    : '');
                const bannerLandmark =
                  primaryActiveMission.location?.landmark || primaryActiveMission.landmark || '';
                const bannerNeighborhood =
                  primaryActiveMission.location?.neighborhood || primaryActiveMission.neighborhood;
                const bannerGroup = getGroupVehicleSummary(primaryActiveMission);

                return (
                  <div className="rounded-2xl bg-orange-50/90 border border-orange-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-bold text-orange-700 font-mono">
                          Mission en cours · {primaryActiveMission.id}
                        </p>
                        {bannerGroup && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0052D4] text-white text-[11px] font-extrabold">
                            <Car className="w-3 h-3" />
                            <span>
                              {bannerGroup.count} véhicules
                              {primaryActiveMission.status === 'in_progress'
                                ? ` · ${bannerGroup.completed}/${bannerGroup.count} terminés`
                                : ''}
                            </span>
                          </span>
                        )}
                      </div>
                      <p className="text-base font-extrabold text-slate-900 truncate">
                        {roleLabels.activeBannerPrefix} - {primaryActiveMission.clientName}
                      </p>
                      <p className="text-xs text-slate-600 truncate">
                        {bannerNeighborhood} ·{' '}
                        {bannerGroup
                          ? `Commande groupée : ${bannerGroup.count} véhicules au total • Même adresse`
                          : primaryActiveMission.serviceDetail || catalog.name}
                      </p>
                      {bannerLandmark && (
                        <p className="text-xs font-semibold text-orange-800 truncate">
                          Repère : {bannerLandmark}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {bannerMapsLink && (
                        <a
                          href={bannerMapsLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[46px] px-4 rounded-xl bg-white border border-orange-300 hover:bg-orange-100 text-slate-900 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors android-press"
                        >
                          <MapPin className="w-4 h-4 text-[#0052D4]" />
                          <span>Ouvrir l’itinéraire GPS</span>
                          <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNavigatingMissionId(primaryActiveMission.id);
                        }}
                        className="min-h-[46px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 whitespace-nowrap transition-colors cursor-pointer android-press"
                      >
                        <Navigation className="w-4 h-4" />
                        <span>Continuer navigation</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })()}

              {/* Fintech Wallet Card */}
              <div
                className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${providerTheme.walletGradient} text-white p-5 sm:p-6 shadow-md space-y-5`}
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.16),transparent_60%)]" />
                <div className="relative flex items-start justify-between gap-3">
                  <div>
                    <p className={`text-xs font-semibold ${providerTheme.walletAccentText}`}>
                      Mon Solde disponible
                    </p>
                    <p className="mt-1.5 text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-white">
                      {formatFCFA(account.walletBalance)}
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center text-emerald-300 shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                </div>

                {account.walletBalance < 1000 && (
                  <div className="relative space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className={providerTheme.walletAccentText}>
                        Progression seuil retrait (1 000 FCFA)
                      </span>
                      <span className="font-mono font-bold text-white tabular-nums">
                        {Math.min(100, Math.round((account.walletBalance / 1000) * 100))}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(4, Math.round((account.walletBalance / 1000) * 100)))}%`
                        }}
                      />
                    </div>
                  </div>
                )}

                <div className="relative pt-4 border-t border-white/15 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <p className={`text-xs ${providerTheme.walletAccentText}`}>
                      Total gagné depuis le début
                    </p>
                    <p className="font-mono text-base font-bold text-white tabular-nums">
                      {formatFCFA(account.totalEarned)}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleOpenWithdraw}
                    disabled={!canWithdraw}
                    className={`min-h-[46px] px-5 rounded-xl bg-white hover:bg-slate-50 ${providerTheme.walletBtnText} text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed whitespace-nowrap android-press`}
                  >
                    <ArrowDownToLine className="w-4 h-4" />
                    <span>Retirer mon argent</span>
                  </button>
                </div>
              </div>

              {/* Referral Card */}
              <div className="rounded-3xl bg-slate-900 text-white p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold">
                    <Gift className="w-4 h-4" />
                    <span>Programme de parrainage Dokya</span>
                  </div>
                  <h2 className="text-base font-extrabold">Partagez votre code d’invitation</h2>
                  <p className="text-xs text-slate-300">
                    Invitez d’autres prestataires ou clients avec votre code unique.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="px-4 py-2.5 rounded-xl bg-white/10 border border-white/15 font-mono text-sm font-extrabold tracking-wider">
                    {referralCode}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyReferral}
                    className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-slate-950 hover:bg-emerald-400 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap android-press"
                  >
                    {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedCode ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 2: MES LAVAGES / MES NETTOYAGES */}
          {/* ============================================================== */}
          {activeTab === 'missions' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Role-Themed Header Bar for Missions */}
              <div
                className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${providerTheme.brandGradient} text-white p-5 sm:p-6 shadow-md space-y-4`}
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.20),transparent_58%)]" />
                <div className="relative flex items-center justify-between gap-3">
                  <div>
                    <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">{roleLabels.missionsTab}</h1>
                    <p className="text-xs text-white/85 mt-0.5">
                      {catalog.name} ·{' '}
                      <span className="font-mono font-bold text-white">
                        +{formatFCFA(catalog.providerShare)}
                        {isOperator ? ` / ⚡ +${formatFCFA(urgentProviderShare)}` : ''}
                      </span>{' '}
                      net par mission
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-white/95 shrink-0">
                    {account.isOnline ? 'En ligne' : 'Hors ligne'}
                  </span>
                </div>

                {/* 2 Sub-Tabs */}
                <div className="relative grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/15">
                  <button
                    type="button"
                    onClick={() => setMissionsSubTab('pending')}
                    className={`min-h-[42px] rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                      missionsSubTab === 'pending'
                        ? providerTheme.subTabActiveText
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    En attente ({availableOrders.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMissionsSubTab('history')}
                    className={`min-h-[42px] rounded-lg text-xs font-extrabold transition-colors cursor-pointer whitespace-nowrap ${
                      missionsSubTab === 'history'
                        ? providerTheme.subTabActiveText
                        : 'text-white/90 hover:bg-white/10'
                    }`}
                  >
                    Mes missions ({assignedOrders.length})
                  </button>
                </div>
              </div>

              {/* SUB-TAB 1: EN ATTENTE (PAID ORDERS READY TO ACCEPT) */}
              {missionsSubTab === 'pending' && (
                <div className="space-y-3.5">
                  {!isCertified ? (
                    <div className="rounded-3xl bg-amber-50/80 border border-amber-200 p-8 text-center shadow-xs space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
                        <Lock className="w-6 h-6" />
                      </div>
                      <p className="text-sm sm:text-base font-extrabold text-slate-900">
                        Compte en attente de certification administrative pour accéder aux missions.
                      </p>
                      <p className="text-xs text-slate-600 max-w-md mx-auto">
                        Dès que l’administration Dokya valide la certification de votre profil, les commandes disponibles apparaîtront automatiquement ici.
                      </p>
                    </div>
                  ) : availableOrders.length === 0 ? (
                    <div className="rounded-3xl bg-white border border-slate-200/80 p-8 text-center shadow-xs">
                      <div className={`w-12 h-12 rounded-2xl ${providerTheme.softIconBg} flex items-center justify-center mx-auto mb-3`}>
                        <ServiceIcon className="w-6 h-6" />
                      </div>
                      <p className="text-sm font-extrabold text-slate-900">
                        Aucune demande en attente pour le moment
                      </p>
                      <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                        {account.isOnline
                          ? `Dès qu’un client commande un ${catalog.name.toLowerCase()}, sa mission apparaît ici instantanément.`
                          : 'Passez « En ligne » pour recevoir instantanément les nouvelles demandes de votre secteur.'}
                      </p>
                      {!account.isOnline && !account.isSuspended && (
                        <button
                          type="button"
                          onClick={handleToggleOnline}
                          disabled={togglingOnline}
                          className={`mt-4 min-h-[44px] px-5 rounded-xl ${providerTheme.primaryBg} text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer android-press`}
                        >
                          {togglingOnline && <Loader2 className="w-4 h-4 animate-spin" />}
                          <span>Passer En ligne maintenant</span>
                        </button>
                      )}
                    </div>
                  ) : (
                    availableOrders.map((order) => {
                      const busy = busyOrderId === order.id;
                      const orderNeighborhood = order.location?.neighborhood || order.neighborhood;
                      const orderAddress = order.location?.address || order.address;
                      const orderLandmark = order.location?.landmark || order.landmark || '';
                      const orderLat = order.location?.lat ?? order.clientLat;
                      const orderLng = order.location?.lng ?? order.clientLng;
                      const orderGoogleMapsLink =
                        order.location?.googleMapsLink ||
                        order.googleMapsLink ||
                        (typeof orderLat === 'number' && typeof orderLng === 'number'
                          ? buildGoogleMapsSearchLink(orderLat, orderLng)
                          : '');
                      const orderGroup = getGroupVehicleSummary(order);

                      return (
                        <div
                          key={order.id}
                          className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className={`w-11 h-11 rounded-2xl ${providerTheme.softIconBg} flex items-center justify-center shrink-0`}>
                                <ServiceIcon className="w-5 h-5" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-500">
                                  <span className="font-mono">{order.id}</span> ·{' '}
                                  {order.paymentStatus === 'paid' ||
                                  (order.hasPaidOnline === true &&
                                    order.paymentStatus !== 'unpaid' &&
                                    order.paymentStatus !== 'pending') ? (
                                    <span className="text-emerald-600 font-bold">
                                      Paiement validé (Séquestre OK)
                                    </span>
                                  ) : (
                                    <span className="text-orange-600 font-bold">
                                      Paiement Wave/OM après acceptation
                                    </span>
                                  )}
                                </p>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                  <h3 className="text-base font-extrabold text-slate-900">
                                    {orderNeighborhood}
                                  </h3>
                                  {orderGroup && (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md bg-[#0052D4] text-white text-[11px] font-extrabold">
                                      <Car className="w-3 h-3" />
                                      <span>{orderGroup.count} véhicules</span>
                                    </span>
                                  )}
                                  {order.isUrgent && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                                      <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                                      <span>Lavage Urgent</span>
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">{orderAddress}</p>
                                {orderLandmark && (
                                  <p className="text-xs font-semibold text-slate-800 mt-1">
                                    Point de repère : {orderLandmark}
                                  </p>
                                )}
                              </div>
                            </div>
                            <div className="text-right shrink-0">
                              <p className="text-xs text-slate-500">Votre gain net</p>
                              <p className="text-lg font-extrabold font-mono tabular-nums text-emerald-600">
                                +{formatFCFA(order.providerShare)}
                              </p>
                            </div>
                          </div>

                          {orderGroup && (
                            <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                              <span className="font-extrabold text-[#0052D4]">
                                Commande groupée : {orderGroup.count} véhicules au total • Même adresse
                              </span>
                              <span className="font-semibold text-slate-700">
                                {orderGroup.std > 0 ? `${orderGroup.std} Standard` : ''}
                                {orderGroup.std > 0 && orderGroup.urg > 0 ? ' · ' : ''}
                                {orderGroup.urg > 0 ? `${orderGroup.urg} Urgent` : ''}
                                {orderGroup.durationLabel ? ` · ~${orderGroup.durationLabel}` : ''}
                              </span>
                            </div>
                          )}

                          <div className="grid grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs text-slate-600">
                            <div>
                              <span className="text-slate-400 block">{roleLabels.detailLabel}</span>
                              <span className="font-semibold text-slate-900">
                                {orderGroup
                                  ? `${orderGroup.count} véhicules (${orderGroup.std} Std / ${orderGroup.urg} Urg)`
                                  : order.serviceDetail || catalog.name}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 block">Date / Heure</span>
                              <span className="font-semibold text-slate-900">
                                {order.scheduledAt || 'Dès que possible'}
                              </span>
                            </div>
                          </div>

                          <div className="flex flex-col sm:flex-row gap-2.5">
                            {orderGoogleMapsLink && (
                              <a
                                href={orderGoogleMapsLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="sm:w-auto min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors android-press"
                              >
                                <MapPin className="w-4 h-4 text-[#0052D4]" />
                                <span>Ouvrir l’itinéraire GPS</span>
                                <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                              </a>
                            )}

                            <button
                              type="button"
                              onClick={() => handleAcceptMission(order.id)}
                              disabled={busy || account.isSuspended || !isCertified}
                              className={`flex-1 min-h-[48px] rounded-xl ${providerTheme.primaryBg} text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 android-press`}
                            >
                              {busy ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <span>Accepter la mission ({formatFCFA(order.providerShare)})</span>
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* SUB-TAB 2: MES MISSIONS */}
              {missionsSubTab === 'history' && (
                <div className="space-y-4">
                  {/* Filters */}
                  <div className="flex items-center gap-1.5 p-1 bg-white rounded-xl border border-slate-200 overflow-x-auto">
                    {[
                      { id: 'all', label: 'Tout' },
                      { id: 'accepted', label: 'Acceptées' },
                      { id: 'completed', label: 'Terminées' },
                      { id: 'cancelled', label: 'Annulées' }
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setHistoryFilter(f.id as HistoryFilter)}
                        className={`flex-1 min-h-[38px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                          historyFilter === f.id
                            ? providerTheme.activeNavBg
                            : 'text-slate-600 hover:bg-slate-100'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>

                  {filteredAssignedOrders.length === 0 ? (
                    <div className="rounded-3xl bg-white border border-slate-200/80 p-8 text-center text-sm text-slate-500 shadow-xs">
                      Aucune mission dans ce filtre.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredAssignedOrders.map((mission) => {
                        const isActive =
                          mission.status === 'accepted' ||
                          mission.status === 'arrived' ||
                          mission.status === 'in_progress';
                        const isPayoutDone = mission.payoutDone === true;
                        const isFinished =
                          mission.status === 'completed' ||
                          mission.status === 'cancelled_refunded' ||
                          isPayoutDone;
                        const displayDate = mission.completedAt || mission.createdAt;
                        const missionGroup = getGroupVehicleSummary(mission);
                        return (
                          <div
                            key={mission.id}
                            className={`rounded-3xl bg-white p-5 sm:p-6 space-y-4 shadow-xs border ${
                              isActive ? 'border-orange-300 ring-1 ring-orange-200/60' : 'border-slate-200/80'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className={`w-11 h-11 rounded-2xl ${providerTheme.softIconBg} flex items-center justify-center shrink-0`}>
                                  <ServiceIcon className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-500">
                                    <span className="font-mono text-slate-700">Réf {mission.id}</span> ·{' '}
                                    <span
                                      className={
                                        mission.status === 'completed'
                                          ? 'text-emerald-600 font-bold'
                                          : mission.status === 'cancelled_refunded'
                                            ? 'text-rose-600 font-bold'
                                            : 'text-orange-600 font-bold'
                                      }
                                    >
                                      {mission.status === 'accepted'
                                        ? 'Acceptée (En route)'
                                        : mission.status === 'arrived'
                                          ? 'Arrivé sur place'
                                          : mission.status === 'in_progress'
                                            ? 'En cours sur place'
                                            : mission.status === 'completed'
                                              ? isPayoutDone
                                                ? 'Terminée & Créditée'
                                                : 'Travail terminé — En attente du paiement Wave/Orange Money du client'
                                              : 'Annulée'}
                                    </span>
                                  </p>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-extrabold text-slate-900">
                                      {mission.clientName}
                                    </h3>
                                    {missionGroup && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#0052D4] text-white text-[11px] font-extrabold">
                                        <Car className="w-3 h-3" />
                                        <span>
                                          {missionGroup.count} véhicules
                                          {mission.status === 'in_progress'
                                            ? ` (${missionGroup.completed}/${missionGroup.count})`
                                            : ''}
                                        </span>
                                      </span>
                                    )}
                                    {mission.isUrgent && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                                        <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                                        <span>Urgent</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="text-right shrink-0">
                                <p className="text-xs text-slate-500">
                                  {isPayoutDone ? 'Somme gagnée' : 'Gain net'}
                                </p>
                                <p className="font-mono text-lg font-extrabold text-emerald-600 tabular-nums">
                                  +{formatFCFA(mission.providerShare)}
                                </p>
                              </div>
                            </div>

                            {/* Mission structured details (Once completed, show only client name, service performed, date, amount earned, and duration) */}
                            <div className="pt-3.5 border-t border-slate-100 space-y-2.5 text-xs">
                              <div className="flex items-start justify-between gap-3">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <ServiceIcon className={`w-3.5 h-3.5 ${providerTheme.primaryText}`} />
                                  <span>Service</span>
                                </span>
                                <span className="font-bold text-slate-900 text-right">
                                  {mission.serviceName}
                                  {missionGroup
                                    ? ` · ${missionGroup.count} véhicules`
                                    : !isFinished && mission.serviceDetail
                                      ? ` · ${mission.serviceDetail}`
                                      : ''}
                                </span>
                              </div>

                              <div className="flex items-start justify-between gap-3">
                                <span className="text-slate-500 flex items-center gap-1.5">
                                  <Calendar className={`w-3.5 h-3.5 ${providerTheme.primaryText}`} />
                                  <span>Date</span>
                                </span>
                                <span className="font-semibold text-slate-900 text-right">
                                  {new Date(displayDate).toLocaleString('fr-FR', {
                                    day: '2-digit',
                                    month: 'short',
                                    year: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit'
                                  })}
                                </span>
                              </div>

                              {(mission.status === 'completed' ||
                                (typeof mission.durationSeconds === 'number' && mission.durationSeconds > 0)) && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-slate-500 flex items-center gap-1.5">
                                    <Clock className={`w-3.5 h-3.5 ${providerTheme.primaryText}`} />
                                    <span>Temps réalisé</span>
                                  </span>
                                  <span className="font-mono font-bold text-slate-900 text-right tabular-nums">
                                    {formatDurationHMS(mission.durationSeconds || 0)}
                                  </span>
                                </div>
                              )}

                              {!isFinished && (mission.location?.neighborhood || mission.neighborhood || mission.location?.address || mission.address) && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-slate-500 flex items-center gap-1.5 shrink-0">
                                    <MapPin className={`w-3.5 h-3.5 ${providerTheme.primaryText}`} />
                                    <span>Quartier & Adresse</span>
                                  </span>
                                  <span className="font-semibold text-slate-900 text-right">
                                    {mission.location?.neighborhood || mission.neighborhood} — {mission.location?.address || mission.address}
                                  </span>
                                </div>
                              )}

                              {!isFinished && (mission.location?.landmark || mission.landmark) && (
                                <div className="flex items-start justify-between gap-3">
                                  <span className="text-slate-500 shrink-0">Point de repère</span>
                                  <span className="font-bold text-slate-900 text-right">
                                    {mission.location?.landmark || mission.landmark}
                                  </span>
                                </div>
                              )}

                              {!isFinished && mission.clientPhone && (
                                <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100">
                                  <span className="text-slate-500">Téléphone client</span>
                                  <a
                                    href={`tel:${mission.clientPhone}`}
                                    className={`inline-flex items-center gap-1.5 font-mono font-bold ${providerTheme.primaryText} hover:underline`}
                                  >
                                    <Phone className="w-3.5 h-3.5" />
                                    <span>{mission.clientPhone}</span>
                                  </a>
                                </div>
                              )}
                            </div>

                            {/* Client Vehicle Identification Card (Single vehicle or sequential grouped summary while active) */}
                            {isOperator && !isFinished && mission.serviceType === 'car_wash' && (
                              missionGroup ? (
                                <div className="rounded-2xl bg-sky-50/75 border border-sky-200 p-3.5 flex items-center gap-3.5 text-xs">
                                  <div className="w-12 h-12 rounded-xl bg-[#0052D4] text-white flex items-center justify-center font-mono font-extrabold text-sm shrink-0">
                                    {missionGroup.count}x
                                  </div>
                                  <div className="min-w-0 flex-1 space-y-0.5">
                                    <p className="font-extrabold text-[#0052D4]">
                                      Commande groupée : {missionGroup.count} véhicules au total • Même adresse
                                    </p>
                                    <p className="text-slate-700">
                                      {mission.status === 'in_progress'
                                        ? `Progression : ${missionGroup.completed}/${missionGroup.count} terminés · Gérez le véhicule actif dans Navigation.`
                                        : 'Les fiches véhicules s’affichent une par une dès le démarrage du service.'}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <div className="rounded-2xl bg-sky-50/75 border border-sky-200 p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5">
                                  {mission.vehiclePhotoBase64 ? (
                                    <img
                                      src={mission.vehiclePhotoBase64}
                                      alt={mission.vehicleModel || mission.serviceDetail || 'Véhicule client'}
                                      className="w-full sm:w-32 h-24 rounded-xl object-cover border border-sky-200 bg-white shrink-0"
                                    />
                                  ) : (
                                    <div className="w-16 h-16 rounded-xl bg-white border border-sky-200 text-[#0052D4] flex items-center justify-center shrink-0">
                                      <Car className="w-7 h-7" />
                                    </div>
                                  )}
                                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#0052D4]">
                                      Véhicule du client à laver
                                    </p>
                                    <p className="font-bold text-slate-900">
                                      Client : {mission.clientName}
                                    </p>
                                    <p className="text-slate-700">
                                      Modèle :{' '}
                                      <span className="font-semibold text-slate-900">
                                        {mission.vehicleModel || mission.serviceDetail || 'Standard'}
                                      </span>
                                    </p>
                                    <p className="text-slate-700">
                                      Matricule :{' '}
                                      <span className="font-mono font-extrabold text-slate-900">
                                        {mission.vehiclePlate || 'Non renseigné'}
                                      </span>
                                    </p>
                                  </div>
                                </div>
                              )
                            )}

                            {/* Live Payment Status Banner */}
                            {isActive && (
                              mission.paymentStatus === 'paid' ||
                              (mission.hasPaidOnline === true &&
                                mission.paymentStatus !== 'unpaid' &&
                                mission.paymentStatus !== 'pending') ? (
                                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                                  <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                                  <span>Paiement en ligne validé (Séquestre OK)</span>
                                </div>
                              ) : (
                                <div className="rounded-xl bg-orange-500 text-white px-3.5 py-2.5 text-xs font-extrabold flex items-center gap-2">
                                  <AlertTriangle className="w-4 h-4 shrink-0" />
                                  <span>En attente du paiement Wave/Orange Money du client</span>
                                </div>
                              )
                            )}

                            {mission.status === 'completed' && !isPayoutDone && (
                              <div className="rounded-xl bg-amber-50 border border-amber-300 px-3.5 py-2.5 text-xs font-bold text-amber-950 flex items-center gap-2">
                                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                                <span>
                                  Travail terminé — En attente du paiement Wave/Orange Money du client (+{formatFCFA(mission.providerShare)})
                                </span>
                              </div>
                            )}

                            {/* Action Steps -> Direct GPS Route Link + Live 3-Step Workflow */}
                            {isActive && (() => {
                              const mLat = mission.location?.lat ?? mission.clientLat;
                              const mLng = mission.location?.lng ?? mission.clientLng;
                              const mMapsLink =
                                mission.location?.googleMapsLink ||
                                mission.googleMapsLink ||
                                (typeof mLat === 'number' && typeof mLng === 'number'
                                  ? buildGoogleMapsSearchLink(mLat, mLng)
                                  : '');
                              return (
                                <div className="flex flex-col sm:flex-row gap-2.5">
                                  {mMapsLink && (
                                    <a
                                      href={mMapsLink}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="sm:w-auto min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-2 transition-colors android-press"
                                    >
                                      <MapPin className="w-4 h-4 text-[#0052D4]" />
                                      <span>Ouvrir l’itinéraire GPS</span>
                                      <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                                    </a>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => setNavigatingMissionId(mission.id)}
                                    className={`flex-1 min-h-[48px] rounded-xl text-white text-sm font-extrabold flex items-center justify-center gap-2 transition-colors cursor-pointer android-press ${
                                      mission.status === 'accepted'
                                        ? 'bg-emerald-600 hover:bg-emerald-700'
                                        : providerTheme.primaryBg
                                    }`}
                                  >
                                    <Navigation className="w-4 h-4" />
                                    <span>
                                      {mission.status === 'accepted'
                                        ? 'Ouvrir Navigation & « Je suis arrivé »'
                                        : mission.status === 'arrived'
                                          ? 'Démarrer le service'
                                          : 'Chronomètre & Terminer le service'}
                                    </span>
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ============================================================== */}
          {/* TAB 3: PARAMÈTRES */}
          {/* ============================================================== */}
          {activeTab === 'settings' && (
            <div className="space-y-5 animate-fadeIn">
              {/* Role-Themed Header */}
              <div
                className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${providerTheme.brandGradient} text-white p-5 sm:p-6 shadow-md`}
              >
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.20),transparent_58%)]" />
                <div className="relative">
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                    Paramètres & Performances
                  </h1>
                  <p className="text-xs text-white/85 mt-0.5">
                    {account.displayName} ·{' '}
                    {isPhoneAuthEmail(account.email)
                      ? account.phoneNumber || account.phone || 'Téléphone vérifié'
                      : account.email}
                  </p>
                </div>
              </div>

              {/* Status Card with Verification, Unique Code, Toggle & Completion Ring */}
              <div className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-5">
                <div className="flex items-center justify-between gap-4">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 text-xs font-bold">
                      {isCertified ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-600">
                          <ShieldCheck className="w-4 h-4" />
                          <span>Compte certifié</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-amber-600">
                          <Clock className="w-4 h-4" />
                          <span>En attente de certification</span>
                        </span>
                      )}
                      <span className="text-slate-300">·</span>
                      <span className={`font-mono font-extrabold ${providerTheme.primaryText}`}>
                        {uniqueCode}
                      </span>
                    </div>
                    <h2 className="text-base font-extrabold text-slate-900 truncate">
                      {account.displayName}
                    </h2>
                    <p className="text-xs text-slate-500">
                      {catalog.providerLabel} · {account.phone || 'Téléphone non renseigné'}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-700">
                        <MapPin className={`w-3.5 h-3.5 ${providerTheme.primaryText}`} />
                        <span>
                          Quartier actuel :{' '}
                          <strong className="text-slate-900">
                            {account.currentNeighborhood || 'Non détecté'}
                          </strong>
                        </span>
                      </span>
                      {isRealProviderAccount && (
                        <button
                          type="button"
                          onClick={() => void syncProviderGpsLocation()}
                          disabled={geoSyncState === 'locating'}
                          className={`text-xs font-bold ${providerTheme.primaryText} hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-60`}
                        >
                          {geoSyncState === 'locating' ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : null}
                          <span>{geoSyncState === 'locating' ? 'Détection...' : 'Actualiser GPS'}</span>
                        </button>
                      )}
                    </div>
                    {geoErrorNote && (
                      <p className="text-[11px] font-medium text-amber-700">{geoErrorNote}</p>
                    )}
                  </div>

                  {/* SVG Profile Completion Circle */}
                  <div className="relative w-16 h-16 flex items-center justify-center shrink-0">
                    <svg className="w-16 h-16 -rotate-90" viewBox="0 0 60 60">
                      <circle
                        cx="30"
                        cy="30"
                        r={ringRadius}
                        stroke="#E2E8F0"
                        strokeWidth="5"
                        fill="none"
                      />
                      <circle
                        cx="30"
                        cy="30"
                        r={ringRadius}
                        stroke={providerTheme.ringStroke}
                        strokeWidth="5"
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray={ringCircumference}
                        strokeDashoffset={ringOffset}
                      />
                    </svg>
                    <span className="absolute font-mono text-xs font-extrabold text-slate-900 tabular-nums">
                      {profileCompletion}%
                    </span>
                  </div>
                </div>

                {/* Availability Switch Row */}
                <div className="pt-4 border-t border-slate-100 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-bold text-slate-900">Disponibilité en direct</p>
                    <p className="text-xs text-slate-500">
                      Recevez les nouvelles commandes dans votre catégorie
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleOnline}
                    disabled={togglingOnline || account.isSuspended}
                    aria-label="Basculer la disponibilité"
                    className={`relative w-14 h-8 rounded-full transition-colors cursor-pointer disabled:opacity-50 shrink-0 ${
                      account.isOnline ? 'bg-emerald-500' : 'bg-slate-300'
                    }`}
                  >
                    <span
                      className={`absolute top-1 left-1 w-6 h-6 rounded-full bg-white shadow-xs transition-transform ${
                        account.isOnline ? 'translate-x-6' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>

              {/* 2x2 Performance Grid */}
              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">Taux de complétion</p>
                  <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                    {completionRate}
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">Ponctualité</p>
                  <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-emerald-600">
                    {completedMissions.length > 0 ? '98%' : '100%'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">Satisfaction</p>
                  <p className="mt-1.5 text-2xl font-extrabold font-mono tabular-nums text-slate-900">
                    {completedMissions.length > 0 ? '96%' : '100%'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white border border-slate-200/80 p-4 shadow-xs">
                  <p className="text-xs font-semibold text-slate-500">Temps moyen</p>
                  <p className={`mt-1.5 text-2xl font-extrabold font-mono tabular-nums ${providerTheme.primaryText}`}>
                    {roleLabels.avgDuration}
                  </p>
                </div>
              </div>

              {/* Action List */}
              <div className="rounded-3xl bg-white border border-slate-200/80 divide-y divide-slate-100 overflow-hidden shadow-xs">
                {[
                  {
                    label: 'Historique des gains',
                    sub: `${completedMissions.length} missions · ${formatFCFA(account.totalEarned)}`,
                    icon: TrendingUp,
                    onClick: () => setActiveModal('earnings')
                  },
                  {
                    label: 'Mes avis clients',
                    sub:
                      providerRatingStats.average !== null
                        ? `${providerRatingStats.average.toFixed(1)} ★ · ${providerRatingStats.totalReviews} avis`
                        : 'Aucun avis reçu pour le moment',
                    icon: MessageSquare,
                    onClick: () => setActiveModal('reviews')
                  },
                  ...(notifPermission === 'default'
                    ? [
                        {
                          label: 'Activer alertes sonores & notifications',
                          sub: 'Recevoir les commandes style Yango même en arrière-plan',
                          icon: BellRing,
                          onClick: () => {
                            void handleEnableSystemNotifications();
                          }
                        }
                      ]
                    : []),
                  {
                    label: 'Demande de retrait (min 1 000 FCFA)',
                    sub: `Solde disponible : ${formatFCFA(account.walletBalance)}`,
                    icon: ArrowDownToLine,
                    onClick: handleOpenWithdraw
                  },
                  {
                    label: 'Code secret de sécurité (4 chiffres)',
                    sub: account.hasSecretPin ? 'Configuré (••••) · Modifier' : 'Configurer mon code secret',
                    icon: KeyRound,
                    onClick: () => setActiveModal('change_pin')
                  },
                  {
                    label: 'Programme de parrainage',
                    sub: `Code : ${referralCode}`,
                    icon: Gift,
                    onClick: () => setActiveModal('referral')
                  },
                  {
                    label: 'Aide & Support',
                    sub: 'Assistance Dokya & questions séquestre / retraits',
                    icon: HelpCircle,
                    onClick: () => setActiveModal('support')
                  }
                ].map((row) => {
                  const Icon = row.icon;
                  return (
                    <button
                      key={row.label}
                      type="button"
                      onClick={row.onClick}
                      className="w-full min-h-[60px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 text-left transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <div className={`w-9 h-9 rounded-xl ${providerTheme.softIconBg} flex items-center justify-center shrink-0`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">{row.label}</p>
                          <p className="text-xs text-slate-500 truncate">{row.sub}</p>
                        </div>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full min-h-[56px] px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-rose-50/70 text-left transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                      <LogOut className="w-4 h-4" />
                    </div>
                    <span className="text-sm font-bold text-rose-600">Déconnexion</span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-rose-400 shrink-0" />
                </button>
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
                  active ? providerTheme.bottomNavActive : 'text-slate-500'
                }`}
              >
                <div
                  className={`relative px-5 py-1 rounded-full transition-colors ${
                    active ? providerTheme.bottomNavPill : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-0.5 right-1 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[104px]">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ================================================================== */}
      {/* MODALS & ANDROID BOTTOM SHEETS */}
      {/* ================================================================== */}
      {activeModal === 'withdraw' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-5 animate-sheetUp max-h-[92dvh] overflow-y-auto"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Fermer"
              className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <p className="text-xs font-bold text-[#0052D4]">Retrait de gains</p>
              <h3 className="mt-1 text-xl font-extrabold text-slate-900">Transférer vers mon compte</h3>
              <p className="mt-1 text-xs text-slate-500">
                Solde disponible :{' '}
                <strong className="font-mono text-slate-900">{formatFCFA(account.walletBalance)}</strong>
              </p>
            </div>

            <form onSubmit={handleSubmitWithdraw} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Montant à retirer (min 1 000 FCFA)
                  </label>
                  <button
                    type="button"
                    onClick={() => setWithdrawAmount(String(account.walletBalance))}
                    className="text-xs font-bold text-[#0052D4] hover:underline cursor-pointer"
                  >
                    Tout retirer
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={1000}
                  max={account.walletBalance}
                  step={50}
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono font-bold text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Moyen de paiement
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['Wave', 'Orange Money', 'Crypto'] as WithdrawalMethod[]).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setWithdrawMethod(method)}
                      className={`min-h-[44px] px-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                        withdrawMethod === method
                          ? 'border-[#0052D4] bg-[#0052D4] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {withdrawMethod === 'Crypto'
                    ? 'Adresse wallet (TRC20 / BEP20 / SOL)'
                    : `Numéro ${withdrawMethod} de réception`}
                </label>
                <input
                  type="text"
                  required
                  value={withdrawDestination}
                  onChange={(e) => setWithdrawDestination(e.target.value)}
                  placeholder={withdrawMethod === 'Crypto' ? 'T... ou 0x...' : '+221 77 123 45 67'}
                  className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Votre code secret de sécurité (4 chiffres)
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showWithdrawPin ? 'text' : 'password'}
                    inputMode="numeric"
                    pattern="\d{4}"
                    maxLength={4}
                    required
                    value={withdrawPin}
                    onChange={(e) => setWithdrawPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    placeholder="••••"
                    className="w-full min-h-[46px] pl-10 pr-12 rounded-xl border border-slate-300 bg-white text-slate-900 font-mono text-lg font-extrabold tracking-[0.35em] text-center focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowWithdrawPin((v) => !v)}
                    aria-label={showWithdrawPin ? 'Masquer le code' : 'Afficher le code'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    {showWithdrawPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submittingWithdraw || !PIN_REGEX.test(withdrawPin)}
                className="w-full min-h-[48px] rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {submittingWithdraw ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Confirmer la demande de retrait</span>
                )}
              </button>
            </form>
          </div>
        </div>
      )}

      {activeModal === 'change_pin' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-5 animate-sheetUp max-h-[92dvh] overflow-y-auto"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              aria-label="Fermer"
              className="absolute top-4 right-4 min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center text-slate-400 hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
            <div>
              <p className="text-xs font-bold text-[#0052D4]">Sécurité du portefeuille</p>
              <h3 className="mt-1 text-xl font-extrabold text-slate-900">
                Modifier votre code secret
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Ce code à 4 chiffres vous est demandé lors de chaque retrait d’argent.
              </p>
            </div>
            <SecretPinSetupForm
              requireCurrentPin={account.hasSecretPin && isPhoneAuthEmail(account.email)}
              submitLabel="Mettre à jour mon code secret"
              onSubmitPin={async (pinCode, currentPin) => {
                await saveUserSecretPin(account.uid, pinCode, {
                  phoneNumber: account.phoneNumber || account.phone,
                  currentPin
                });
                setActiveModal(null);
                setSuccessMsg('Votre code secret à 4 chiffres a été mis à jour.');
              }}
            />
          </div>
        </div>
      )}

      {activeModal === 'earnings' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 max-h-[88dvh] flex flex-col animate-sheetUp"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1 shrink-0" />
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Historique des gains & retraits</h3>
                <p className="text-xs text-slate-500">
                  Total cumulé : <strong className="font-mono text-slate-900">{formatFCFA(account.totalEarned)}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto space-y-3 pr-1">
              {completedMissions.length === 0 && withdrawals.length === 0 ? (
                <p className="text-sm text-slate-500 py-6 text-center">
                  Aucun gain ou retrait enregistré pour l’instant.
                </p>
              ) : (
                <>
                  {completedMissions.map((m) => {
                    const missionDate = m.completedAt || m.createdAt;
                    const isCredited =
                      m.payoutDone === true ||
                      (m.hasPaidOnline !== false && m.paymentStatus === 'paid');
                    return (
                      <div
                        key={m.id}
                        className="rounded-xl bg-[#F5F7FA] p-3.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {m.clientName} · <span className="font-semibold text-[#0052D4]">{m.serviceName}</span>
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {new Date(missionDate).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}{' '}
                            · Temps : <span className="font-mono font-semibold text-slate-700">{formatDurationHMS(m.durationSeconds || 0)}</span>
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-sm font-extrabold tabular-nums block ${
                              isCredited ? 'text-emerald-600' : 'text-amber-600'
                            }`}
                          >
                            +{formatFCFA(m.providerShare)}
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              isCredited ? 'text-emerald-700' : 'text-amber-700'
                            }`}
                          >
                            {isCredited ? 'Crédité' : 'En attente paiement client'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  {withdrawals.map((w) => (
                    <div
                      key={w.id}
                      className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-mono text-slate-500">{w.id} · {w.paymentMethod}</p>
                        <p className="text-xs font-semibold text-slate-700">{w.destination}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                          -{formatFCFA(w.amount)}
                        </p>
                        <p className="text-[11px] font-bold text-slate-500">
                          {w.status === 'paid' ? 'Payé' : w.status === 'rejected' ? 'Rejeté' : 'En attente'}
                        </p>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {activeModal === 'reviews' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheetUp max-h-[88dvh] flex flex-col"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1 shrink-0" />
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-lg font-extrabold text-slate-900">Mes avis clients</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-xl bg-[#F5F7FA] p-4 flex items-center justify-between shrink-0">
              <div>
                <p className="text-xs text-slate-500">
                  Note globale ({providerRatingStats.totalReviews} avis)
                </p>
                <p className="text-2xl font-extrabold font-mono text-slate-900 tabular-nums">
                  {providerRatingStats.average !== null
                    ? `${providerRatingStats.average.toFixed(1)} / 5`
                    : '— / 5'}
                </p>
              </div>
              <div className="flex items-center gap-1">
                {[1, 2, 3, 4, 5].map((s) => {
                  const filled =
                    providerRatingStats.average !== null &&
                    s <= Math.round(providerRatingStats.average);
                  return (
                    <Star
                      key={s}
                      className={`w-5 h-5 ${
                        filled ? 'text-amber-400 fill-amber-400' : 'text-slate-300'
                      }`}
                    />
                  );
                })}
              </div>
            </div>
            <div className="overflow-y-auto space-y-2.5 pr-1">
              {ratedMissionsList.length === 0 ? (
                <p className="text-xs text-slate-600 leading-relaxed py-3 text-center">
                  Les notes et commentaires de vos clients apparaîtront ici automatiquement après chaque intervention notée.
                </p>
              ) : (
                ratedMissionsList.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-slate-200 p-3.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-900 truncate">
                        {m.clientName} · {m.serviceName}
                      </span>
                      <span className="font-mono text-xs font-extrabold text-amber-600 inline-flex items-center gap-1 shrink-0 tabular-nums">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                        {m.rating}/5
                      </span>
                    </div>
                    {m.reviewTags && m.reviewTags.length > 0 && (
                      <p className="text-[11px] font-semibold text-slate-600">
                        {m.reviewTags.join(' · ')}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="w-full min-h-[44px] rounded-xl bg-[#0052D4] text-white text-sm font-bold cursor-pointer shrink-0"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {activeModal === 'referral' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheetUp"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Programme de parrainage</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-slate-600">
              Partagez votre code personnel avec de nouveaux clients ou prestataires Dokya.
            </p>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 flex items-center justify-between">
              <span className="font-mono text-lg font-extrabold text-emerald-800">{referralCode}</span>
              <button
                type="button"
                onClick={handleCopyReferral}
                className="min-h-[40px] px-4 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                {copiedCode ? 'Copié' : 'Copier'}
              </button>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'support' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheetUp"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Aide & Support Dokya</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-slate-600">
              <p>
                <strong>Comment être crédité ?</strong> Validez votre arrivée, lancez le service puis cliquez sur « Terminer le service ». Dès que le client a payé en ligne, vos gains sont immédiatement crédités sur votre Wallet.
              </p>
              <p>
                <strong>Retrait minimum :</strong> 1 000 FCFA vers Wave, Orange Money ou Crypto (validé par votre code secret à 4 chiffres).
              </p>
              <p>
                <strong>Email support :</strong>{' '}
                <span className="font-mono text-slate-900">peter25ngouala@gmail.com</span>
              </p>
              <a
                href={SUPPORT_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors"
              >
                <MessageSquare className="w-4 h-4 shrink-0" />
                <span>Service client WhatsApp · {SUPPORT_WHATSAPP_DISPLAY}</span>
              </a>
            </div>
            <button
              type="button"
              onClick={() => setActiveModal(null)}
              className="w-full min-h-[44px] rounded-xl bg-[#0052D4] text-white text-sm font-bold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}

      {activeModal === 'notifications' && (
        <div
          onClick={() => setActiveModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-sm p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 p-6 pb-safe sm:pb-6 shadow-2xl space-y-4 animate-sheetUp"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Notifications en direct</h3>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-2.5 max-h-72 overflow-y-auto">
              {activeMissions.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setActiveModal(null);
                    setActiveTab('missions');
                    setMissionsSubTab('history');
                  }}
                  className="w-full text-left rounded-xl bg-orange-50 border border-orange-200 p-3.5 cursor-pointer"
                >
                  <p className="text-xs font-bold text-orange-700">Mission active · {m.id}</p>
                  <p className="text-sm font-bold text-slate-900">{m.clientName} · {m.neighborhood}</p>
                </button>
              ))}
              {isCertified &&
                availableOrders.map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setActiveModal(null);
                      setActiveTab('missions');
                      setMissionsSubTab('pending');
                    }}
                    className="w-full text-left rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 cursor-pointer"
                  >
                    <p className="text-xs font-bold text-[#0052D4]">
                      {o.isUrgent ? '⚡ Lavage Urgent' : 'Nouvelle commande payée'} · +{formatFCFA(o.providerShare)}
                    </p>
                    <p className="text-sm font-bold text-slate-900">{o.neighborhood} · {o.serviceDetail || o.serviceName}</p>
                  </button>
                ))}
              {!isCertified && activeMissions.length === 0 && (
                <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3.5 text-center">
                  Compte en attente de certification administrative pour accéder aux missions.
                </p>
              )}
              {isCertified && notificationCount === 0 && (
                <p className="text-sm text-slate-500 py-4 text-center">
                  Aucune nouvelle notification pour le moment.
                </p>
              )}
            </div>
            {notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
              <button
                type="button"
                onClick={() => void handleEnableSystemNotifications()}
                className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
              >
                <BellRing className="w-4 h-4 text-amber-400" />
                <span>Activer alertes sonores & notifications système</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* FULL-SCREEN YANGO-STYLE LIVE INCOMING MISSION ALERT */}
      {incomingAlertOrder && !navigatingMission && (() => {
        const alertGroup = getGroupVehicleSummary(incomingAlertOrder);
        return (
          <div className="fixed inset-0 z-[60] bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-4 animate-fadeIn">
            <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-sheetUp">
              <div
                className={`bg-gradient-to-br ${providerTheme.brandGradient} text-white p-6 text-center space-y-3`}
              >
                <div className="w-16 h-16 rounded-full bg-white/20 border-2 border-white/50 flex items-center justify-center mx-auto animate-pulse">
                  <BellRing className="w-8 h-8 text-white" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 mb-2">
                    {alertGroup && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white text-[#0052D4] text-xs font-extrabold shadow-xs">
                        <Car className="w-3.5 h-3.5" />
                        <span>COMMANDE GROUPÉE · {alertGroup.count} VÉHICULES</span>
                      </span>
                    )}
                    {incomingAlertOrder.isUrgent && (
                      <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-amber-400 text-slate-950 text-xs font-extrabold shadow-xs">
                        <Zap className="w-3.5 h-3.5 fill-slate-950" />
                        <span>LAVAGE URGENT PRIORITAIRE</span>
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] font-extrabold uppercase tracking-widest text-white/85">
                    Nouvelle commande en direct · {incomingAlertOrder.id}
                  </p>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight">
                    {alertGroup
                      ? `${incomingAlertOrder.serviceName} (${alertGroup.count} véhicules)`
                      : incomingAlertOrder.serviceName}
                  </h2>
                  <p className="mt-1 font-mono text-3xl font-extrabold text-emerald-300 tabular-nums">
                    +{formatFCFA(incomingAlertOrder.providerShare)}
                  </p>
                </div>
              </div>

              <div className="p-6 space-y-4">
                {alertAudioBlocked && (
                  <button
                    type="button"
                    onClick={() => {
                      void startLoopingMissionAlert().then(({ audioBlocked }) =>
                        setAlertAudioBlocked(audioBlocked)
                      );
                    }}
                    className="w-full min-h-[42px] rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Volume2 className="w-4 h-4 text-amber-600" />
                    <span>Sonnerie bloquée par le navigateur · Toucher pour activer le son</span>
                  </button>
                )}

                {alertGroup && (
                  <div className="rounded-xl bg-sky-50 border border-sky-200 px-3.5 py-2.5 text-xs text-center space-y-0.5">
                    <p className="font-extrabold text-[#0052D4]">
                      Commande groupée : {alertGroup.count} véhicules au total • Même adresse
                    </p>
                    <p className="font-semibold text-slate-700">
                      {alertGroup.std > 0 ? `${alertGroup.std} Standard` : ''}
                      {alertGroup.std > 0 && alertGroup.urg > 0 ? ' · ' : ''}
                      {alertGroup.urg > 0 ? `${alertGroup.urg} Urgent` : ''}
                      {alertGroup.durationLabel ? ` · Durée estimée : ~${alertGroup.durationLabel}` : ''}
                    </p>
                  </div>
                )}

                <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3 text-sm">
                  <div className="flex items-start gap-2.5">
                    <MapPin className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-500">Secteur & Adresse</p>
                      <p className="font-extrabold text-slate-900">
                        {incomingAlertOrder.location?.neighborhood || incomingAlertOrder.neighborhood}
                      </p>
                      <p className="text-xs text-slate-600">
                        {incomingAlertOrder.location?.address || incomingAlertOrder.address}
                      </p>
                      {(incomingAlertOrder.location?.landmark || incomingAlertOrder.landmark) && (
                        <p className="text-xs font-semibold text-slate-800 mt-1">
                          Repère : {incomingAlertOrder.location?.landmark || incomingAlertOrder.landmark}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-200/80 text-xs">
                    <div>
                      <p className="text-slate-500">{roleLabels.detailLabel}</p>
                      <p className="font-bold text-slate-900">
                        {alertGroup
                          ? `${alertGroup.count} véhicules sur place`
                          : incomingAlertOrder.serviceDetail || catalog.name}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Intervention prévue</p>
                      <p className="font-bold text-[#0052D4]">
                        {incomingAlertOrder.scheduledAt || 'Dès que possible'}
                      </p>
                    </div>
                  </div>

                <div className="pt-2 border-t border-slate-200/80 text-xs flex items-center justify-between">
                  <span className="text-slate-500">Statut paiement</span>
                  {incomingAlertOrder.paymentStatus === 'paid' ||
                  (incomingAlertOrder.hasPaidOnline === true &&
                    incomingAlertOrder.paymentStatus !== 'unpaid' &&
                    incomingAlertOrder.paymentStatus !== 'pending') ? (
                    <span className="font-extrabold text-emerald-600">
                      Payée (Séquestre OK)
                    </span>
                  ) : (
                    <span className="font-extrabold text-orange-600">
                      Wave/OM après acceptation
                    </span>
                  )}
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={busyOrderId === incomingAlertOrder.id}
                  onClick={() => void handleAcceptMission(incomingAlertOrder.id)}
                  className="w-full min-h-[54px] rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-base font-extrabold flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer disabled:opacity-60 android-press"
                >
                  {busyOrderId === incomingAlertOrder.id ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5" />
                      <span>Accepter la mission (+{formatFCFA(incomingAlertOrder.providerShare)})</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={busyOrderId === incomingAlertOrder.id}
                  onClick={() => handleDismissIncomingAlert(incomingAlertOrder.id)}
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-bold cursor-pointer transition-colors"
                >
                  Ignorer
                </button>
              </div>
            </div>
          </div>
          </div>
        );
      })()}
    </div>
  );
};
