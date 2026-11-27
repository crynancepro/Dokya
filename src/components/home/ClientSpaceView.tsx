import React, { useEffect, useMemo, useState } from 'react';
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
  Eye,
  EyeOff,
  Copy,
  Check,
  Smartphone,
  Coins,
  UserCheck,
  ExternalLink,
  Gift,
  HelpCircle,
  Calendar,
  Save,
  X,
  Video,
  LocateFixed,
  AlertTriangle
} from 'lucide-react';
import {
  HomeServiceType,
  HomeUserAccount,
  ServiceOrder,
  formatFCFA
} from '../../types/homeServices';
import {
  confirmPendingOrderOnlinePayment,
  createPaidServiceOrder,
  getOrderSecretPin,
  saveUserSecretPin,
  subscribeToClientOrders,
  updateUserPhoneAndName
} from '../../lib/homeServicesDb';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { isPhoneAuthEmail } from '../../lib/secretPin';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { SecretPinSetupForm } from './SecretPinSetupForm';

interface ClientSpaceViewProps {
  account: HomeUserAccount;
  onSignOut: () => void;
  onSwitchAdminView?: () => void;
}

type ClientTab = 'home' | 'bookings' | 'profile';
type BookingFilter = 'all' | 'active' | 'completed';

const MOBILE_OPERATORS = [
  { id: 'wave', label: 'Wave' },
  { id: 'orange_money', label: 'Orange Money' },
  { id: 'free_money', label: 'Free Money' },
  { id: 'mtn', label: 'MTN / Moov' }
];

const CRYPTO_NETWORKS = [
  { id: 'USDTTRC20', label: 'USDT (TRC20)' },
  { id: 'USDTBSC', label: 'USDT (BEP20)' },
  { id: 'SOL', label: 'Solana (SOL)' },
  { id: 'USDCBSC', label: 'USDC (BEP20)' }
];

export const ClientSpaceView: React.FC<ClientSpaceViewProps> = ({
  account,
  onSignOut,
  onSwitchAdminView
}) => {
  const [activeTab, setActiveTab] = useState<ClientTab>('home');
  const [bookingFilter, setBookingFilter] = useState<BookingFilter>('all');

  const [selectedService, setSelectedService] = useState<HomeServiceType>('car_wash');
  const [neighborhood, setNeighborhood] = useState('');
  const [address, setAddress] = useState('');
  const [serviceDetail, setServiceDetail] = useState('');
  const [scheduleMode, setScheduleMode] = useState<'now' | 'later'>('now');
  const [scheduledDateTime, setScheduledDateTime] = useState('');
  const [phone, setPhone] = useState(account.phone || '');
  const [paymentMethodType, setPaymentMethodType] = useState<'mobile_money' | 'crypto'>('mobile_money');
  const [operator, setOperator] = useState('wave');
  const [cryptoNetwork, setCryptoNetwork] = useState('USDTTRC20');

  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [orderPins, setOrderPins] = useState<Record<string, string>>({});
  const [hiddenPins, setHiddenPins] = useState<Record<string, boolean>>({});
  const [copiedPinOrderId, setCopiedPinOrderId] = useState<string | null>(null);
  const [copiedReferral, setCopiedReferral] = useState(false);

  // Profile editing
  const [profileName, setProfileName] = useState(account.displayName || '');
  const [profilePhone, setProfilePhone] = useState(account.phone || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const [isInitiating, setIsInitiating] = useState(false);
  const [isVerifying, setIsVerifying] = useState(false);
  const [capturingGps, setCapturingGps] = useState(false);
  const [clientCoords, setClientCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [payNowMode, setPayNowMode] = useState<'immediate' | 'on_site'>('immediate');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [checkoutSession, setCheckoutSession] = useState<{
    mode: 'moneyfusion' | 'sandbox';
    transactionId: string;
    token?: string;
    serverToken?: string;
    checkoutUrl?: string;
    amount: number;
    serviceType: HomeServiceType;
    paymentMethodLabel: string;
    existingOrderId?: string;
  } | null>(null);

  const firstName = (account.displayName || 'Client').trim().split(' ')[0];
  const referralCode = account.referralCode || `DOK-${account.uid.slice(0, 6).toUpperCase()}`;

  useEffect(() => {
    if (account.phone && !phone) setPhone(account.phone);
    setProfileName(account.displayName || '');
    setProfilePhone(account.phone || '');
  }, [account.displayName, account.phone, phone]);

  useEffect(() => {
    const unsub = subscribeToClientOrders(account.uid, (list) => {
      setOrders(list);
    });
    return () => unsub();
  }, [account.uid]);

  useEffect(() => {
    let active = true;
    const missing = orders.filter((o) => !orderPins[o.id]);
    if (missing.length === 0) return;

    Promise.all(
      missing.map(async (o) => {
        const pin = await getOrderSecretPin(o.id);
        return { id: o.id, pin };
      })
    ).then((results) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      results.forEach((r) => {
        if (r.pin) updates[r.id] = r.pin;
      });
      if (Object.keys(updates).length > 0) {
        setOrderPins((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [orders, orderPins]);

  const { catalog: dynamicCatalog } = useDynamicPricing();
  const activeCatalog = dynamicCatalog[selectedService];
  const activeOrdersCount = useMemo(
    () =>
      orders.filter(
        (o) => o.status === 'paid_pending_dispatch' || o.status === 'accepted' || o.status === 'in_progress'
      ).length,
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (bookingFilter === 'all') return orders;
    if (bookingFilter === 'active') {
      return orders.filter(
        (o) => o.status === 'paid_pending_dispatch' || o.status === 'accepted' || o.status === 'in_progress'
      );
    }
    return orders.filter((o) => o.status === 'completed' || o.status === 'cancelled_refunded');
  }, [orders, bookingFilter]);

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setErrorMsg('La géolocalisation n’est pas disponible sur ce navigateur.');
      return;
    }
    setCapturingGps(true);
    setErrorMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setClientCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6))
        });
        setCapturingGps(false);
        setSuccessMsg('Position GPS enregistrée pour guider le prestataire.');
      },
      () => {
        setCapturingGps(false);
        setErrorMsg('Autorisez la localisation GPS dans votre navigateur ou saisissez votre adresse.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleStartCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (neighborhood.trim().length < 2) {
      setErrorMsg('Veuillez indiquer votre quartier.');
      return;
    }
    if (address.trim().length < 3) {
      setErrorMsg('Veuillez préciser votre adresse exacte ou point de repère.');
      return;
    }
    if (phone.trim().length < 6) {
      setErrorMsg('Veuillez renseigner un numéro de téléphone joignable.');
      return;
    }
    if (scheduleMode === 'later' && !scheduledDateTime) {
      setErrorMsg('Veuillez choisir la date et l’heure souhaitées.');
      return;
    }

    const scheduledLabel =
      scheduleMode === 'later' && scheduledDateTime
        ? new Date(scheduledDateTime).toLocaleString('fr-FR', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit'
          })
        : 'Dès que possible';

    if (payNowMode === 'on_site') {
      setIsInitiating(true);
      try {
        const { orderId, validationPin } = await createPaidServiceOrder({
          clientId: account.uid,
          clientName: account.displayName,
          clientPhone: phone.trim(),
          neighborhood: neighborhood.trim(),
          address: address.trim(),
          clientLat: clientCoords?.lat,
          clientLng: clientCoords?.lng,
          serviceType: selectedService,
          serviceDetail:
            serviceDetail.trim() ||
            (selectedService === 'car_wash' ? 'Véhicule standard' : 'Logement standard'),
          scheduledAt: scheduledLabel,
          hasPaidOnline: false,
          paymentMethod: 'En attente de règlement en ligne',
          paymentRef: 'PENDING_ONLINE'
        });
        setOrderPins((prev) => ({ ...prev, [orderId]: validationPin }));
        setNeighborhood('');
        setAddress('');
        setServiceDetail('');
        setClientCoords(null);
        setActiveTab('bookings');
        setBookingFilter('all');
        setSuccessMsg(
          `Demande ${orderId} diffusée ! Réglez en ligne depuis « Mes Réservations » pour débloquer la clôture.`
        );
      } catch (err: any) {
        setErrorMsg(err?.message || 'Impossible de créer la commande.');
      } finally {
        setIsInitiating(false);
      }
      return;
    }

    setIsInitiating(true);
    try {
      const res = await fetch('/api/home-services/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          serviceType: selectedService,
          amount: activeCatalog.clientPrice,
          customerName: account.displayName,
          customerPhone: phone.trim(),
          neighborhood: neighborhood.trim(),
          address: address.trim(),
          phoneNumber: phone.trim(),
          userId: account.uid,
          userEmail: account.email,
          userName: account.displayName,
          paymentMethodType,
          operator,
          cryptoNetwork
        })
      });
      const rawText = await res.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        throw new Error(`Réponse serveur invalide (HTTP ${res.status}). Vérifiez le endpoint /api/home-services/checkout.`);
      }
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Impossible de préparer le paiement en ligne.');
      }

      const resolvedCheckoutUrl = data.paymentUrl || data.checkoutUrl || undefined;
      setCheckoutSession({
        mode: data.mode,
        transactionId: data.transactionId,
        token: data.token,
        serverToken: data.serverToken,
        checkoutUrl: resolvedCheckoutUrl,
        amount: data.amount,
        serviceType: selectedService,
        paymentMethodLabel:
          data.paymentMethodLabel ||
          (paymentMethodType === 'crypto' ? `Crypto · ${cryptoNetwork}` : `Mobile Money · ${operator}`)
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l’initialisation du paiement.');
    } finally {
      setIsInitiating(false);
    }
  };

  const handlePayExistingOrderOnline = async (order: ServiceOrder) => {
    setIsInitiating(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await fetch('/api/home-services/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          bookingId: order.id,
          amount: order.totalAmount,
          serviceType: order.serviceType,
          customerName: order.clientName || account.displayName,
          customerPhone: order.clientPhone,
          neighborhood: order.neighborhood,
          address: order.address,
          phoneNumber: order.clientPhone,
          userId: account.uid,
          userEmail: account.email,
          userName: account.displayName,
          paymentMethodType,
          operator,
          cryptoNetwork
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
      setCheckoutSession({
        mode: data.mode,
        transactionId: data.transactionId,
        token: data.token,
        serverToken: data.serverToken,
        checkoutUrl: resolvedCheckoutUrl,
        amount: data.amount,
        serviceType: order.serviceType,
        paymentMethodLabel:
          data.paymentMethodLabel ||
          (paymentMethodType === 'crypto' ? `Crypto · ${cryptoNetwork}` : `Mobile Money · ${operator}`),
        existingOrderId: order.id
      });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de l’initialisation du paiement.');
    } finally {
      setIsInitiating(false);
    }
  };

  const handleConfirmGatewayPayment = async () => {
    if (!checkoutSession) return;
    setIsVerifying(true);
    setErrorMsg(null);

    try {
      const verifyRes = await fetch('/api/home-services/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          mode: checkoutSession.mode,
          bookingId: checkoutSession.existingOrderId || undefined,
          transactionId: checkoutSession.transactionId,
          token: checkoutSession.token,
          serverToken: checkoutSession.serverToken,
          serviceType: checkoutSession.serviceType,
          amount: checkoutSession.amount,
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
        throw new Error(verifyData.error || 'Le paiement n’a pas encore été confirmé par l’opérateur.');
      }

      if (checkoutSession.existingOrderId) {
        await confirmPendingOrderOnlinePayment(checkoutSession.existingOrderId, {
          paymentMethod: checkoutSession.paymentMethodLabel,
          paymentRef: verifyData.paymentRef
        });
        const paidOrderId = checkoutSession.existingOrderId;
        setCheckoutSession(null);
        setSuccessMsg(
          `Paiement en ligne validé pour ${paidOrderId} ! Le séquestre est confirmé et le prestataire est notifié en direct.`
        );
        return;
      }

      const scheduledLabel =
        scheduleMode === 'later' && scheduledDateTime
          ? new Date(scheduledDateTime).toLocaleString('fr-FR', {
              day: '2-digit',
              month: 'short',
              hour: '2-digit',
              minute: '2-digit'
            })
          : 'Dès que possible';

      const { orderId, validationPin } = await createPaidServiceOrder({
        clientId: account.uid,
        clientName: account.displayName,
        clientPhone: phone.trim(),
        neighborhood: neighborhood.trim(),
        address: address.trim(),
        clientLat: clientCoords?.lat,
        clientLng: clientCoords?.lng,
        serviceType: checkoutSession.serviceType,
        serviceDetail:
          serviceDetail.trim() ||
          (checkoutSession.serviceType === 'car_wash' ? 'Véhicule standard' : 'Logement standard'),
        scheduledAt: scheduledLabel,
        hasPaidOnline: true,
        paymentMethod: checkoutSession.paymentMethodLabel,
        paymentRef: verifyData.paymentRef
      });

      setOrderPins((prev) => ({ ...prev, [orderId]: validationPin }));
      setCheckoutSession(null);
      setNeighborhood('');
      setAddress('');
      setServiceDetail('');
      setClientCoords(null);
      setActiveTab('bookings');
      setBookingFilter('all');
      setSuccessMsg(
        `Réservation ${orderId} confirmée ! Paiement en ligne validé (Séquestre OK).`
      );
    } catch (err: any) {
      setErrorMsg(err?.message || 'Erreur lors de la validation du paiement.');
    } finally {
      setIsVerifying(false);
    }
  };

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

  const handleCopyPin = (orderId: string, pin: string) => {
    navigator.clipboard?.writeText(pin).catch(() => {});
    setCopiedPinOrderId(orderId);
    setTimeout(() => setCopiedPinOrderId(null), 2000);
  };

  const handleCopyReferral = () => {
    navigator.clipboard?.writeText(referralCode).catch(() => {});
    setCopiedReferral(true);
    setTimeout(() => setCopiedReferral(false), 2000);
  };

  const renderStatusMeta = (status: ServiceOrder['status']) => {
    switch (status) {
      case 'paid_pending_dispatch':
        return { label: 'Payée · Recherche prestataire', color: 'text-amber-600' };
      case 'accepted':
        return { label: 'Prestataire en route', color: 'text-[#0052D4]' };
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
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900 md:flex">
      {/* DESKTOP SIDEBAR (>= 768px) */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:justify-between bg-white border-r border-slate-200/80 p-5 sticky top-0 h-screen shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#0052D4] to-[#1E3A8A] text-white flex items-center justify-center font-extrabold shadow-xs shrink-0">
              D
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-slate-900 truncate">Dokya Client</p>
              <p className="text-xs font-medium text-slate-500 truncate">{account.displayName}</p>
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
              {/* Blue Gradient Header */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                    Bonjour {firstName}
                  </h1>
                  <p className="text-xs text-blue-100 mt-0.5">
                    Réservez à tarif fixe avec paiement sécurisé en séquestre
                  </p>
                </div>

                <div className="flex items-center gap-2 md:hidden">
                  <PWAInstallButton variant="header" />
                  {onSwitchAdminView && (
                    <button
                      type="button"
                      onClick={onSwitchAdminView}
                      className="min-h-[40px] px-3 rounded-xl bg-white/15 text-xs font-bold text-white cursor-pointer"
                    >
                      Admin
                    </button>
                  )}
                </div>
              </div>

              {/* Active Booking Banner if any */}
              {activeOrdersCount > 0 && (
                <div className="rounded-2xl bg-orange-50 border border-orange-200 p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-orange-700">
                      {activeOrdersCount} réservation{activeOrdersCount > 1 ? 's' : ''} active{activeOrdersCount > 1 ? 's' : ''}
                    </p>
                    <p className="text-sm font-bold text-slate-900">
                      Consultez votre code PIN secret à 4 chiffres
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('bookings')}
                    className="min-h-[42px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold shrink-0 cursor-pointer"
                  >
                    Voir PIN
                  </button>
                </div>
              )}

              {/* 2 Quick Booking Service Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {(['car_wash', 'home_cleaning'] as HomeServiceType[]).map((sKey) => {
                  const item = dynamicCatalog[sKey];
                  const selected = selectedService === sKey;
                  const Icon = sKey === 'car_wash' ? Car : Sparkles;
                  return (
                    <button
                      key={sKey}
                      type="button"
                      onClick={() => setSelectedService(sKey)}
                      className={`p-5 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between min-h-[148px] bg-white ${
                        selected
                          ? 'border-[#0052D4] ring-2 ring-[#0052D4]/15 shadow-sm'
                          : 'border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                            selected
                              ? 'bg-[#0052D4] text-white'
                              : sKey === 'car_wash'
                                ? 'bg-blue-50 text-[#0052D4]'
                                : 'bg-emerald-50 text-emerald-600'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <span className="font-mono text-lg font-extrabold text-slate-900 tabular-nums">
                          {formatFCFA(item.clientPrice)}
                        </span>
                      </div>
                      <div className="mt-4">
                        <p className="text-base font-extrabold text-slate-900">{item.name}</p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {item.tagline} · {item.durationEstimate}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Booking Form */}
              <form
                onSubmit={handleStartCheckout}
                className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs"
              >
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">Prestation sélectionnée</p>
                    <p className="text-base font-extrabold text-slate-900">{activeCatalog.name}</p>
                  </div>
                  <p className="text-xl font-extrabold font-mono text-[#0052D4] tabular-nums">
                    {formatFCFA(activeCatalog.clientPrice)}
                  </p>
                </div>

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
                        className="w-full min-h-[46px] pl-10 pr-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                      />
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
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      Adresse exacte / Point de repère
                    </label>
                    <button
                      type="button"
                      onClick={handleCaptureGps}
                      disabled={capturingGps}
                      className="text-xs font-bold text-[#0052D4] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      {capturingGps ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <LocateFixed className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {clientCoords ? 'Position GPS enregistrée ✓' : 'Ma position GPS'}
                      </span>
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Rue, immeuble, villa, parking ou repère précis..."
                    className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {selectedService === 'car_wash' ? 'Modèle de véhicule' : 'Taille du logement'}
                    </label>
                    <input
                      type="text"
                      value={serviceDetail}
                      onChange={(e) => setServiceDetail(e.target.value)}
                      placeholder={
                        selectedService === 'car_wash'
                          ? 'Ex: Toyota Corolla, 4x4 Prado...'
                          : 'Ex: Appartement 3 pièces, Villa...'
                      }
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Date & heure souhaitée
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setScheduleMode('now')}
                        className={`min-h-[46px] px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          scheduleMode === 'now'
                            ? 'border-[#0052D4] bg-blue-50 text-[#0052D4]'
                            : 'border-slate-300 bg-white text-slate-700'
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

                {scheduleMode === 'later' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Choisir date et heure
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={scheduledDateTime}
                      onChange={(e) => setScheduledDateTime(e.target.value)}
                      className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 bg-white text-slate-900 text-sm focus:outline-none focus:border-[#0052D4] focus:ring-2 focus:ring-[#0052D4]/15"
                    />
                  </div>
                )}

                {/* Timing Choice: Pay immediately vs Pay online when provider finishes */}
                <div className="pt-2 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Moment du paiement en ligne
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPayNowMode('immediate')}
                      className={`min-h-[46px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        payNowMode === 'immediate'
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <p className="text-xs font-extrabold">Payer maintenant (Séquestre OK)</p>
                      <p className="text-[11px] opacity-80">Validé immédiatement en ligne</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayNowMode('on_site')}
                      className={`min-h-[46px] px-3.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        payNowMode === 'on_site'
                          ? 'border-orange-500 bg-orange-50 text-orange-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <p className="text-xs font-extrabold">Commander & payer en direct</p>
                      <p className="text-[11px] opacity-80">Régler en ligne à la fin du travail</p>
                    </button>
                  </div>
                </div>

                {/* Payment Method Selection */}
                <div className="pt-1 space-y-3">
                  <label className="block text-xs font-semibold text-slate-700">
                    Passerelle Mobile Money / Crypto
                  </label>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethodType('mobile_money')}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        paymentMethodType === 'mobile_money'
                          ? 'border-[#0052D4] bg-[#0052D4] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Smartphone className="w-4 h-4" />
                      <span>Mobile Money</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethodType('crypto')}
                      className={`min-h-[44px] px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                        paymentMethodType === 'crypto'
                          ? 'border-[#0052D4] bg-[#0052D4] text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <Coins className="w-4 h-4" />
                      <span>Crypto (USDT / SOL)</span>
                    </button>
                  </div>

                  {paymentMethodType === 'mobile_money' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {MOBILE_OPERATORS.map((op) => (
                        <button
                          key={op.id}
                          type="button"
                          onClick={() => setOperator(op.id)}
                          className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                            operator === op.id
                              ? 'border-[#0052D4] bg-blue-50 text-[#0052D4]'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {op.label}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {CRYPTO_NETWORKS.map((net) => (
                        <button
                          key={net.id}
                          type="button"
                          onClick={() => setCryptoNetwork(net.id)}
                          className={`min-h-[40px] px-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                            cryptoNetwork === net.id
                              ? 'border-[#0052D4] bg-blue-50 text-[#0052D4]'
                              : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                        >
                          {net.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl bg-[#F5F7FA] border border-slate-200 p-3.5 text-xs text-slate-600 flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-[#0052D4] shrink-0 mt-0.5" />
                  <span>
                    Le prestataire filme obligatoirement une vidéo de 10s à son arrivée et une vidéo de 10s à la fin que vous recevez directement dans « Mes Réservations ».
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={isInitiating}
                  className={`w-full min-h-[50px] rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
                    payNowMode === 'immediate'
                      ? 'bg-[#0052D4] hover:bg-[#1E3A8A]'
                      : 'bg-orange-600 hover:bg-orange-700'
                  }`}
                >
                  {isInitiating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>
                        {payNowMode === 'immediate'
                          ? `Payer en ligne (${formatFCFA(activeCatalog.clientPrice)})`
                          : `Commander maintenant (${formatFCFA(activeCatalog.clientPrice)} à régler)`}
                      </span>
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
              <div className="rounded-2xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white p-5 sm:p-6 shadow-md space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h1 className="text-lg sm:text-xl font-extrabold">Mes Réservations</h1>
                    <p className="text-xs text-blue-100">
                      Suivi en temps réel et code PIN de validation à 4 chiffres
                    </p>
                  </div>
                  <span className="font-mono text-xs font-bold text-blue-100 tabular-nums">
                    {orders.length} total
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-white/15">
                  {[
                    { id: 'all', label: 'Toutes' },
                    { id: 'active', label: 'En cours' },
                    { id: 'completed', label: 'Terminées' }
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setBookingFilter(f.id as BookingFilter)}
                      className={`min-h-[40px] rounded-lg text-xs font-extrabold transition-colors cursor-pointer ${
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

              {filteredOrders.length === 0 ? (
                <div className="rounded-2xl bg-white border border-slate-200/80 p-8 text-center">
                  <Clock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-sm font-bold text-slate-900">Aucune réservation trouvée</p>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                    Commandez un Lavage Auto ou un Nettoyage Maison dans l’onglet Accueil pour suivre votre intervention ici.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="mt-4 min-h-[44px] px-5 rounded-xl bg-[#0052D4] text-white text-xs font-bold cursor-pointer"
                  >
                    Nouvelle réservation
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {filteredOrders.map((order) => {
                    const statusMeta = renderStatusMeta(order.status);
                    const pin = orderPins[order.id];
                    const isHidden = Boolean(hiddenPins[order.id]);
                    const isActiveEscrow =
                      order.status === 'paid_pending_dispatch' ||
                      order.status === 'accepted' ||
                      order.status === 'in_progress';

                    return (
                      <div
                        key={order.id}
                        className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div>
                            <p className="text-xs font-semibold text-slate-500">
                              <span className="font-mono text-slate-700">{order.id}</span> ·{' '}
                              <span className={`font-bold ${statusMeta.color}`}>{statusMeta.label}</span>
                            </p>
                            <h3 className="mt-1 text-base font-extrabold text-slate-900">
                              {order.serviceName}
                            </h3>
                            <p className="mt-0.5 text-xs text-slate-600">
                              {order.neighborhood} · {order.address}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {order.serviceDetail || 'Standard'} · {order.scheduledAt || 'Dès que possible'}
                            </p>
                          </div>

                          <div className="text-right">
                            <p className="font-mono text-base font-extrabold text-slate-900 tabular-nums">
                              {formatFCFA(order.totalAmount)}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">{order.paymentMethod}</p>
                          </div>
                        </div>

                        {/* Live Online Payment Banner / Delayed Checkout */}
                        {order.status !== 'cancelled_refunded' && (
                          order.hasPaidOnline === false ? (
                            <div className="rounded-xl bg-orange-50 border border-orange-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-start gap-2.5">
                                <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5 animate-pulse" />
                                <div>
                                  <p className="text-xs font-extrabold text-orange-800">
                                    Paiement en attente de confirmation en ligne
                                  </p>
                                  <p className="text-xs text-orange-700 mt-0.5">
                                    Réglez en ligne pour valider le séquestre et permettre la clôture de la mission.
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isInitiating}
                                onClick={() => handlePayExistingOrderOnline(order)}
                                className="min-h-[44px] px-4 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-extrabold shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                              >
                                <ShieldCheck className="w-4 h-4" />
                                <span>Payer en ligne ({formatFCFA(order.totalAmount)})</span>
                              </button>
                            </div>
                          ) : (
                            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-center gap-2">
                              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                              <span>Paiement en ligne validé (Séquestre OK)</span>
                            </div>
                          )
                        )}

                        {/* Before / After 10s Proof Videos sent by Provider */}
                        {(order.arrivalVideoUrl || order.completionVideoUrl) && (
                          <div className="rounded-2xl bg-[#F5F7FA] border border-slate-200 p-4 space-y-3">
                            <p className="text-xs font-extrabold text-slate-900 flex items-center gap-1.5">
                              <Video className="w-4 h-4 text-[#0052D4]" />
                              <span>Preuves vidéo du prestataire (10s)</span>
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {order.arrivalVideoUrl && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-bold text-slate-600">
                                    1. Vidéo d’arrivée (Avant)
                                  </p>
                                  <video
                                    src={order.arrivalVideoUrl}
                                    controls
                                    playsInline
                                    className="w-full rounded-xl bg-black aspect-video object-cover border border-slate-200"
                                  />
                                </div>
                              )}
                              {order.completionVideoUrl && (
                                <div className="space-y-1.5">
                                  <p className="text-[11px] font-bold text-emerald-700">
                                    2. Vidéo de clôture (Après)
                                  </p>
                                  <video
                                    src={order.completionVideoUrl}
                                    controls
                                    playsInline
                                    className="w-full rounded-xl bg-black aspect-video object-cover border border-emerald-200"
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Active Mission Secret PIN Reminder + Order Tracking Code */}
                        {isActiveEscrow && (
                          <div className="rounded-2xl bg-gradient-to-r from-[#0F2758] to-[#1E3A8A] text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div>
                              <div className="flex items-center gap-1.5 text-emerald-400 text-xs font-bold">
                                <KeyRound className="w-4 h-4" />
                                <span>Validation par votre code secret (4 chiffres)</span>
                              </div>
                              <p className="mt-1 text-xs text-blue-100 leading-relaxed">
                                À la fin de la prestation, saisissez <strong className="text-white">votre code secret personnel à 4 chiffres</strong> sur l’écran du prestataire pour libérer le paiement.
                              </p>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <span className="px-4 py-2 rounded-xl bg-white/15 border border-white/25 font-mono text-2xl font-extrabold tracking-[0.28em] text-white tabular-nums">
                                {pin ? (isHidden ? '••••' : pin) : '••••'}
                              </span>
                              {pin && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setHiddenPins((prev) => ({ ...prev, [order.id]: !prev[order.id] }))
                                    }
                                    aria-label={isHidden ? 'Afficher le code PIN' : 'Masquer le code PIN'}
                                    className="min-h-[44px] min-w-[44px] rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center text-white cursor-pointer"
                                  >
                                    {isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleCopyPin(order.id, pin)}
                                    aria-label="Copier le code PIN"
                                    className="min-h-[44px] min-w-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 flex items-center justify-center text-white cursor-pointer"
                                  >
                                    {copiedPinOrderId === order.id ? (
                                      <Check className="w-4 h-4" />
                                    ) : (
                                      <Copy className="w-4 h-4" />
                                    )}
                                  </button>
                                </>
                              )}
                            </div>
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
                                className="font-mono font-bold text-[#0052D4] hover:underline"
                              >
                                {order.providerPhone}
                              </a>
                            )}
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
              <div className="rounded-2xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white p-5 sm:p-6 shadow-md">
                <h1 className="text-lg sm:text-xl font-extrabold">Mon Profil Client</h1>
                <p className="text-xs text-blue-100 mt-0.5">
                  Gérez vos coordonnées, votre code de parrainage et l’assistance Dokya
                </p>
              </div>

              {/* Personal Info Form */}
              <form
                onSubmit={handleSaveProfile}
                className="rounded-2xl bg-white border border-slate-200/80 p-5 sm:p-6 space-y-4 shadow-xs"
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
                      Ce code à 4 chiffres est exigé lorsque le prestataire clique sur « Terminer le travail » pour confirmer que le service est bien fait.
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
                      En cas d’annulation ou de litige avant validation du code PIN, l’équipe Dokya rembourse intégralement votre commande. Contact :{' '}
                      <span className="font-mono font-bold text-slate-900">peter25ngouala@gmail.com</span>
                    </p>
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

      {/* MOBILE BOTTOM TAB BAR (< 768px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe">
        <div className="grid grid-cols-3 h-16">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[11px] font-bold transition-colors cursor-pointer ${
                  active ? 'text-[#0052D4]' : 'text-slate-500'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono font-bold flex items-center justify-center">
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

      {/* Online Payment Gateway Modal */}
      {checkoutSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-4 animate-fadeIn">
          <div className="relative w-full max-w-md rounded-2xl bg-white border border-slate-200 p-6 shadow-2xl space-y-5">
            <button
              type="button"
              onClick={() => setCheckoutSession(null)}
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
                  {dynamicCatalog[checkoutSession.serviceType].name}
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

            {checkoutSession.mode === 'moneyfusion' && checkoutSession.checkoutUrl ? (
              <div className="space-y-3">
                <a
                  href={checkoutSession.checkoutUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[48px] rounded-xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] text-white text-sm font-bold flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
                >
                  <span>Ouvrir le guichet Money Fusion</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <button
                  type="button"
                  onClick={handleConfirmGatewayPayment}
                  disabled={isVerifying}
                  className="w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {isVerifying ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>J’ai terminé le paiement · Vérifier et diffuser</span>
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
    </div>
  );
};
