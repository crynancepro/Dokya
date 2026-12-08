import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Wallet,
  Lock,
  TrendingUp,
  Users,
  ArrowDownToLine,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Ban,
  BadgeCheck,
  SlidersHorizontal,
  LogOut,
  Car,
  Sparkles,
  Search,
  Loader2,
  AlertCircle,
  X,
  RotateCcw,
  Check,
  Trash2,
  Star,
  Timer,
  ShieldAlert,
  Tag,
  Save,
  UserCheck,
  ArrowRight,
  Zap,
  MapPin,
  RefreshCw,
  UserPlus,
  Phone,
  ExternalLink,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { buildGoogleMapsSearchLink } from '../../lib/geolocation';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_PRICING_CONFIG,
  DynamicPricingConfig,
  HomeServiceTransaction,
  HomeServiceType,
  HomeUserAccount,
  PlatformRevenue,
  ServiceOrder,
  ServicePricingEntry,
  WithdrawalRequest,
  formatDurationHMS,
  formatFCFA
} from '../../types/homeServices';
import {
  adminAdjustProviderBalance,
  adminAssignOrderToProvider,
  adminCancelAndRefundOrder,
  adminDeleteUserAccount,
  adminForceValidateOrder,
  adminMarkWithdrawalPaid,
  adminReassignOrderProvider,
  adminRejectWithdrawalAndRefund,
  adminToggleProviderCertification,
  adminToggleProviderSuspension,
  adminUpdatePricingConfig,
  adminUpdateServiceAvailability,
  ensureDefaultPricingConfig,
  subscribeToAllOrders,
  subscribeToAllUsers,
  subscribeToAllWithdrawals,
  subscribeToPlatformRevenues,
  subscribeToTransactions
} from '../../lib/homeServicesDb';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import { isPhoneAuthEmail } from '../../lib/secretPin';
import { isAdminEmail } from '../../lib/adminAuth';

interface AdminSpaceViewProps {
  account: HomeUserAccount;
  onSignOut: () => void;
  onPreviewRole: (role: 'client' | 'operator' | 'cleaner') => void;
}

type AdminTab = 'overview' | 'withdrawals' | 'users' | 'orders' | 'pricing';
type UserRoleFilter = 'all' | 'client' | 'operator' | 'cleaner';
type OrderTabFilter = 'all' | 'pending' | 'in_progress' | 'completed' | 'disputes';

const STATUS_LABELS: Record<ServiceOrder['status'], { label: string; colorClass: string }> = {
  pending: {
    label: 'En attente de prestataire',
    colorClass: 'text-amber-700'
  },
  paid_pending_dispatch: {
    label: 'Disponible · À assigner',
    colorClass: 'text-amber-700'
  },
  accepted: {
    label: 'Acceptée',
    colorClass: 'text-sky-700'
  },
  arrived: {
    label: 'Arrivé sur place',
    colorClass: 'text-blue-700'
  },
  in_progress: {
    label: 'En cours',
    colorClass: 'text-indigo-700'
  },
  completed: {
    label: 'Terminée & Validée',
    colorClass: 'text-emerald-700'
  },
  cancelled_refunded: {
    label: 'Annulée & Remboursée',
    colorClass: 'text-rose-700'
  }
};

export const AdminSpaceView: React.FC<AdminSpaceViewProps> = ({
  account,
  onSignOut,
  onPreviewRole
}) => {
  const isAuthorizedAdmin = account.role === 'admin' && isAdminEmail(account.email);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [users, setUsers] = useState<HomeUserAccount[]>([]);
  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [withdrawals, setWithdrawals] = useState<WithdrawalRequest[]>([]);
  const [revenues, setRevenues] = useState<PlatformRevenue[]>([]);
  const [transactions, setTransactions] = useState<HomeServiceTransaction[]>([]);

  const [userFilter, setUserFilter] = useState<UserRoleFilter>('all');
  const [userNeighborhoodFilter, setUserNeighborhoodFilter] = useState<string>('all');
  const [userSearch, setUserSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all');
  const [orderFilter, setOrderFilter] = useState<OrderTabFilter>('all');
  const [orderServiceFilter, setOrderServiceFilter] = useState<'all' | HomeServiceType>('all');
  const [orderSearch, setOrderSearch] = useState('');
  const [showDispatchProvidersPanel, setShowDispatchProvidersPanel] = useState(true);
  const [directoryRoleFilter, setDirectoryRoleFilter] = useState<'all' | 'operator' | 'cleaner'>('all');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { pricing: livePricing, catalog: dynamicCatalog } = useDynamicPricing();
  type PricingFormKey = 'car_wash' | 'car_wash_urgent' | 'home_cleaning';
  type PricingDraftEntry = {
    clientPrice: string;
    providerShare: string;
    commissionAmount: string;
  };
  const toPricingDrafts = (
    form: Pick<DynamicPricingConfig, 'car_wash' | 'car_wash_urgent' | 'home_cleaning'>
  ): Record<PricingFormKey, PricingDraftEntry> => ({
    car_wash: {
      clientPrice: String(form.car_wash.clientPrice),
      providerShare: String(form.car_wash.providerShare),
      commissionAmount: String(form.car_wash.commissionAmount)
    },
    car_wash_urgent: {
      clientPrice: String(form.car_wash_urgent.clientPrice),
      providerShare: String(form.car_wash_urgent.providerShare),
      commissionAmount: String(form.car_wash_urgent.commissionAmount)
    },
    home_cleaning: {
      clientPrice: String(form.home_cleaning.clientPrice),
      providerShare: String(form.home_cleaning.providerShare),
      commissionAmount: String(form.home_cleaning.commissionAmount)
    }
  });

  const [pricingForm, setPricingForm] = useState<
    Pick<DynamicPricingConfig, 'car_wash' | 'car_wash_urgent' | 'home_cleaning'>
  >({
    car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
    car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
    home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning }
  });
  const [pricingDrafts, setPricingDrafts] = useState<Record<PricingFormKey, PricingDraftEntry>>(() =>
    toPricingDrafts({
      car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
      car_wash_urgent: { ...DEFAULT_PRICING_CONFIG.car_wash_urgent },
      home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning }
    })
  );
  const [maintenanceMessageDraft, setMaintenanceMessageDraft] = useState<string>(
    DEFAULT_MAINTENANCE_MESSAGE
  );
  const [savingPricing, setSavingPricing] = useState(false);
  const [togglingAvailabilityKey, setTogglingAvailabilityKey] = useState<
    HomeServiceType | 'message' | null
  >(null);

  // Manual Balance Adjustment Modal
  const [adjustModalUser, setAdjustModalUser] = useState<HomeUserAccount | null>(null);
  const [adjustType, setAdjustType] = useState<'credit' | 'debit'>('credit');
  const [adjustAmount, setAdjustAmount] = useState<string>('1000');
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustingBalance, setAdjustingBalance] = useState(false);

  // Dispute / Cancel / Delete Reason Modal
  const [confirmAction, setConfirmAction] = useState<{
    type: 'force_validate' | 'cancel_refund' | 'reject_withdrawal' | 'delete_user';
    targetId: string;
    title: string;
    subtitle: string;
    reason: string;
  } | null>(null);

  // Admin Manual Dispatch & Reassignment State
  const [selectedAssignProviderByOrder, setSelectedAssignProviderByOrder] = useState<
    Record<string, string>
  >({});
  const [reassigningOrderId, setReassigningOrderId] = useState<string | null>(null);
  const [selectedReassignProviderId, setSelectedReassignProviderId] = useState<string>('');

  useEffect(() => {
    const nextForm = {
      car_wash: { ...livePricing.car_wash },
      car_wash_urgent: { ...livePricing.car_wash_urgent },
      home_cleaning: { ...livePricing.home_cleaning }
    };
    setPricingForm(nextForm);
    setPricingDrafts(toPricingDrafts(nextForm));
  }, [
    livePricing.car_wash.clientPrice,
    livePricing.car_wash.providerShare,
    livePricing.car_wash.commissionAmount,
    livePricing.car_wash_urgent.clientPrice,
    livePricing.car_wash_urgent.providerShare,
    livePricing.car_wash_urgent.commissionAmount,
    livePricing.home_cleaning.clientPrice,
    livePricing.home_cleaning.providerShare,
    livePricing.home_cleaning.commissionAmount
  ]);

  useEffect(() => {
    setMaintenanceMessageDraft(livePricing.maintenance_message || DEFAULT_MAINTENANCE_MESSAGE);
  }, [livePricing.maintenance_message]);

  useEffect(() => {
    if (!isAuthorizedAdmin) return;
    ensureDefaultPricingConfig(account.email);
    const unsubUsers = subscribeToAllUsers(setUsers);
    const unsubOrders = subscribeToAllOrders(setOrders);
    const unsubWithdrawals = subscribeToAllWithdrawals(setWithdrawals);
    const unsubRevenues = subscribeToPlatformRevenues(setRevenues);
    const unsubTransactions = subscribeToTransactions(setTransactions);
    return () => {
      unsubUsers();
      unsubOrders();
      unsubWithdrawals();
      unsubRevenues();
      unsubTransactions();
    };
  }, [isAuthorizedAdmin, account.email]);

  const providers = useMemo(
    () => users.filter((u) => u.role === 'operator' || u.role === 'cleaner'),
    [users]
  );

  const userMissionStats = useMemo(() => {
    const map: Record<string, { missionsCount: number; ratingSum: number; ratingCount: number }> = {};
    const ensure = (uid: string) => {
      if (!map[uid]) map[uid] = { missionsCount: 0, ratingSum: 0, ratingCount: 0 };
      return map[uid];
    };
    orders.forEach((o) => {
      if (o.clientId) {
        const entry = ensure(o.clientId);
        entry.missionsCount += 1;
      }
      if (o.providerId) {
        const entry = ensure(o.providerId);
        entry.missionsCount += 1;
        const rawRating = Number((o as any).clientRating ?? (o as any).rating);
        if (Number.isFinite(rawRating) && rawRating > 0 && rawRating <= 5) {
          entry.ratingSum += rawRating;
          entry.ratingCount += 1;
        }
      }
    });
    return map;
  }, [orders]);

  const providersById = useMemo(() => {
    const map: Record<string, HomeUserAccount> = {};
    providers.forEach((p) => {
      map[p.uid] = p;
    });
    return map;
  }, [providers]);

  const providerNeighborhoodOptions = useMemo(() => {
    const set = new Set<string>();
    providers.forEach((p) => {
      const area = (p.currentNeighborhood || '').trim();
      if (area) set.add(area);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [providers]);

  const directoryProviders = useMemo(() => {
    return providers
      .filter((p) => directoryRoleFilter === 'all' || p.role === directoryRoleFilter)
      .sort((a, b) => {
        const aActive = !a.isSuspended && (a.isAvailable ?? a.isOnline) ? 1 : 0;
        const bActive = !b.isSuspended && (b.isAvailable ?? b.isOnline) ? 1 : 0;
        if (aActive !== bActive) return bActive - aActive;
        const aCert = a.isCertified ? 1 : 0;
        const bCert = b.isCertified ? 1 : 0;
        if (aCert !== bCert) return bCert - aCert;
        return a.displayName.localeCompare(b.displayName, 'fr');
      });
  }, [providers, directoryRoleFilter]);

  const stats = useMemo(() => {
    const isPaidOrder = (o: ServiceOrder) =>
      o.paymentStatus === 'paid' ||
      (o.hasPaidOnline === true &&
        o.paymentStatus !== 'unpaid' &&
        o.paymentStatus !== 'pending');
    const validOrders = orders.filter(
      (o) => o.status !== 'cancelled_refunded' && isPaidOrder(o)
    );
    const totalCollectedClients = validOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

    const escrowOrders = validOrders.filter(
      (o) =>
        o.status === 'pending' ||
        o.status === 'paid_pending_dispatch' ||
        o.status === 'accepted' ||
        o.status === 'arrived' ||
        o.status === 'in_progress'
    );
    const escrowAmount = escrowOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);
    const pendingDispatchCount = orders.filter(
      (o) => o.status === 'pending' || o.status === 'paid_pending_dispatch'
    ).length;
    const activeOrdersCount = orders.filter(
      (o) =>
        o.status === 'pending' ||
        o.status === 'paid_pending_dispatch' ||
        o.status === 'accepted' ||
        o.status === 'arrived' ||
        o.status === 'in_progress'
    ).length;

    const netDokyaRevenue =
      revenues.length > 0
        ? revenues.reduce((acc, r) => acc + (Number(r.amount) || 0), 0)
        : orders
            .filter((o) => o.status === 'completed')
            .reduce((acc, o) => acc + (Number(o.commissionAmount) || 0), 0);

    const paidWithdrawals = withdrawals.filter((w) => w.status === 'paid');
    const paidWithdrawalsAmount = paidWithdrawals.reduce((acc, w) => acc + (Number(w.amount) || 0), 0);
    const pendingWithdrawals = withdrawals.filter((w) => w.status === 'pending');
    const pendingWithdrawalsAmount = pendingWithdrawals.reduce((acc, w) => acc + (Number(w.amount) || 0), 0);
    const totalProviderWallets = providers.reduce((acc, p) => acc + (Number(p.walletBalance) || 0), 0);

    const carWashStandardOrders = validOrders.filter(
      (o) => o.serviceType === 'car_wash' && !o.isUrgent
    );
    const carWashUrgentOrders = validOrders.filter(
      (o) => o.serviceType === 'car_wash' && o.isUrgent === true
    );
    const homeCleaningOrders = validOrders.filter((o) => o.serviceType === 'home_cleaning');
    const disputesCount = orders.filter(
      (o) => o.status === 'cancelled_refunded' || Boolean(o.refundReason)
    ).length;

    return {
      totalCollectedClients,
      escrowAmount,
      escrowCount: escrowOrders.length,
      pendingDispatchCount,
      activeOrdersCount,
      netDokyaRevenue,
      completedCount: orders.filter((o) => o.status === 'completed').length,
      paidWithdrawalsCount: paidWithdrawals.length,
      paidWithdrawalsAmount,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsAmount,
      totalProviderWallets,
      onlineProvidersCount: providers.filter((p) => (p.isAvailable ?? p.isOnline) && !p.isSuspended).length,
      carWashCount: carWashStandardOrders.length,
      carWashVolume: carWashStandardOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0),
      urgentWashCount: carWashUrgentOrders.length,
      urgentWashVolume: carWashUrgentOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0),
      homeCleaningCount: homeCleaningOrders.length,
      homeCleaningVolume: homeCleaningOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0),
      disputesCount
    };
  }, [orders, revenues, withdrawals, providers]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter !== 'all' && u.role !== userFilter) return false;
      if (userNeighborhoodFilter !== 'all') {
        if (userNeighborhoodFilter === '__none__') {
          if ((u.currentNeighborhood || '').trim()) return false;
        } else if ((u.currentNeighborhood || '').trim().toLowerCase() !== userNeighborhoodFilter.toLowerCase()) {
          return false;
        }
      }
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q) ||
          (u.currentNeighborhood || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, userFilter, userNeighborhoodFilter, userSearch]);

  const filteredWithdrawals = useMemo(() => {
    if (withdrawalFilter === 'all') return withdrawals;
    return withdrawals.filter((w) => w.status === withdrawalFilter);
  }, [withdrawals, withdrawalFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderServiceFilter !== 'all' && o.serviceType !== orderServiceFilter) return false;
      if (
        orderFilter === 'pending' &&
        o.status !== 'pending' &&
        o.status !== 'paid_pending_dispatch'
      ) {
        return false;
      }
      if (
        orderFilter === 'in_progress' &&
        o.status !== 'accepted' &&
        o.status !== 'arrived' &&
        o.status !== 'in_progress'
      ) {
        return false;
      }
      if (orderFilter === 'completed' && o.status !== 'completed') return false;
      if (
        orderFilter === 'disputes' &&
        o.status !== 'cancelled_refunded' &&
        !o.refundReason
      ) {
        return false;
      }
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        return (
          o.id.toLowerCase().includes(q) ||
          (o.clientName || '').toLowerCase().includes(q) ||
          (o.clientPhone || '').toLowerCase().includes(q) ||
          (o.neighborhood || '').toLowerCase().includes(q) ||
          (o.address || '').toLowerCase().includes(q) ||
          (o.providerName || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [orders, orderFilter, orderServiceFilter, orderSearch]);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  const handleToggleCertify = async (provider: HomeUserAccount) => {
    setBusyId(`certify-${provider.uid}`);
    const nextCertified = !provider.isCertified;
    try {
      await adminToggleProviderCertification(provider.uid, nextCertified);
      notify(
        'success',
        nextCertified
          ? `${provider.displayName} est maintenant certifié.`
          : `Certification révoquée pour ${provider.displayName}.`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Erreur lors de la mise à jour.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleSuspend = async (provider: HomeUserAccount) => {
    setBusyId(`suspend-${provider.uid}`);
    try {
      await adminToggleProviderSuspension(provider.uid, !provider.isSuspended);
      notify(
        'success',
        !provider.isSuspended
          ? `Compte de ${provider.displayName} suspendu.`
          : `Compte de ${provider.displayName} réactivé.`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Erreur lors de la mise à jour.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdjustBalanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustModalUser) return;
    const numeric = Math.round(Number(adjustAmount) || 0);
    if (numeric <= 0) {
      notify('error', 'Veuillez saisir un montant valide supérieur à 0 FCFA.');
      return;
    }
    setAdjustingBalance(true);
    try {
      const nextBal = await adminAdjustProviderBalance({
        providerId: adjustModalUser.uid,
        amount: numeric,
        type: adjustType,
        reason: adjustReason || 'Ajustement manuel administrateur',
        adminEmail: account.email
      });
      notify(
        'success',
        `Solde de ${adjustModalUser.displayName} mis à jour : ${formatFCFA(nextBal)}.`
      );
      setAdjustModalUser(null);
      setAdjustReason('');
    } catch (err: any) {
      notify('error', err?.message || 'Erreur lors de l’ajustement du solde.');
    } finally {
      setAdjustingBalance(false);
    }
  };

  const handleMarkWithdrawalPaid = async (w: WithdrawalRequest) => {
    setBusyId(`w-pay-${w.id}`);
    try {
      await adminMarkWithdrawalPaid(w.id, account.email);
      notify('success', `Retrait ${w.id} (${formatFCFA(w.amount)}) validé et marqué comme payé.`);
    } catch (err: any) {
      notify('error', err?.message || 'Erreur lors du traitement.');
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmActionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmAction) return;
    setBusyId(`confirm-${confirmAction.targetId}`);
    try {
      if (confirmAction.type === 'force_validate') {
        await adminForceValidateOrder(confirmAction.targetId, account.email);
        notify('success', `Commande ${confirmAction.targetId} validée manuellement et prestataire payé.`);
      } else if (confirmAction.type === 'cancel_refund') {
        await adminCancelAndRefundOrder(
          confirmAction.targetId,
          account.email,
          confirmAction.reason || 'Annulation & remboursement administrateur'
        );
        notify('success', `Commande ${confirmAction.targetId} annulée et remboursée au client.`);
      } else if (confirmAction.type === 'reject_withdrawal') {
        await adminRejectWithdrawalAndRefund(
          confirmAction.targetId,
          account.email,
          confirmAction.reason || 'Rejet administrateur et recrédit du solde'
        );
        notify('success', `Retrait ${confirmAction.targetId} rejeté et recrédité sur le Wallet.`);
      } else if (confirmAction.type === 'delete_user') {
        await adminDeleteUserAccount(confirmAction.targetId);
        notify('success', 'Compte utilisateur supprimé définitivement.');
      }
      setConfirmAction(null);
    } catch (err: any) {
      notify('error', err?.message || 'Action impossible.');
    } finally {
      setBusyId(null);
    }
  };

  const getProviderRatingValue = (user: HomeUserAccount): number | null => {
    const mStats = userMissionStats[user.uid] || { missionsCount: 0, ratingSum: 0, ratingCount: 0 };
    const reviewCount =
      typeof user.totalReviews === 'number' && user.totalReviews > 0
        ? user.totalReviews
        : mStats.ratingCount;
    if (typeof user.ratingSum === 'number' && user.ratingSum > 0 && reviewCount > 0) {
      return Math.round((user.ratingSum / reviewCount) * 10) / 10;
    }
    if (typeof user.averageRating === 'number' && user.averageRating > 0 && reviewCount > 0) {
      return Math.round(user.averageRating * 10) / 10;
    }
    if (mStats.ratingCount > 0) {
      return Math.round((mStats.ratingSum / mStats.ratingCount) * 10) / 10;
    }
    return null;
  };

  const getEligibleProvidersForOrder = (order: ServiceOrder): HomeUserAccount[] => {
    const targetRole = order.serviceType === 'car_wash' ? 'operator' : 'cleaner';
    return providers
      .filter((p) => !p.isSuspended && p.isCertified === true && p.role === targetRole)
      .sort((a, b) => {
        const aOnline = a.isAvailable ?? a.isOnline ? 1 : 0;
        const bOnline = b.isAvailable ?? b.isOnline ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        const aRating = getProviderRatingValue(a) ?? 0;
        const bRating = getProviderRatingValue(b) ?? 0;
        if (aRating !== bRating) return bRating - aRating;
        return a.displayName.localeCompare(b.displayName, 'fr');
      });
  };

  const formatProviderOptionLabel = (provider: HomeUserAccount): string => {
    const ratingVal = getProviderRatingValue(provider);
    const ratingStr = ratingVal !== null ? `${ratingVal.toFixed(1)} ★` : 'Nouveau ★';
    const areaStr = provider.currentNeighborhood || 'Quartier non détecté';
    const phoneStr = provider.phone ? ` · ${provider.phone}` : '';
    const onlineTag = provider.isAvailable ?? provider.isOnline ? 'En ligne' : 'Hors ligne';
    return `${provider.displayName} — ${areaStr}${phoneStr} (${ratingStr}) · ${onlineTag}`;
  };

  const handleAssignOrderSubmit = async (order: ServiceOrder, providerId: string) => {
    if (!providerId) {
      notify('error', 'Veuillez sélectionner un prestataire certifié.');
      return;
    }
    setBusyId(`assign-${order.id}`);
    try {
      const res = await adminAssignOrderToProvider({
        orderId: order.id,
        providerId,
        adminEmail: account.email
      });
      setSelectedAssignProviderByOrder((prev) => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
      notify('success', `Mission ${order.id} assignée à ${res.providerName}.`);
    } catch (err: any) {
      notify('error', err?.message || 'Impossible d’assigner cette mission.');
    } finally {
      setBusyId(null);
    }
  };

  const handleReassignOrderSubmit = async (order: ServiceOrder, newProviderId: string) => {
    if (!newProviderId) {
      notify('error', 'Veuillez sélectionner un nouveau prestataire certifié.');
      return;
    }
    setBusyId(`reassign-${order.id}`);
    try {
      const res = await adminReassignOrderProvider({
        orderId: order.id,
        newProviderId,
        adminEmail: account.email
      });
      setReassigningOrderId(null);
      setSelectedReassignProviderId('');
      notify(
        'success',
        `Mission ${order.id} réaffectée à ${res.newProviderName}${
          res.previousProviderName ? ` (retirée à ${res.previousProviderName})` : ''
        }.`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Impossible de réaffecter cette mission.');
    } finally {
      setBusyId(null);
    }
  };

  if (!isAuthorizedAdmin) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="max-w-md w-full rounded-3xl bg-white border border-rose-200 p-8 text-center space-y-4 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">Accès strictement refusé</h1>
          <p className="text-sm text-slate-600">
            Ce tableau de bord est réservé exclusivement au compte Super-Administrateur autorisé.
          </p>
          <button
            type="button"
            onClick={onSignOut}
            className="w-full min-h-[46px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
          >
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  const handleUpdatePricingField = (
    serviceKey: PricingFormKey,
    field: keyof ServicePricingEntry,
    rawValue: string
  ) => {
    const cleaned = rawValue.replace(/[^\d]/g, '');
    const parsed = cleaned === '' ? 0 : Math.max(0, Math.round(Number(cleaned) || 0));

    const current = pricingForm[serviceKey];
    const next: ServicePricingEntry = { ...current };
    const currentDraft = pricingDrafts[serviceKey];
    const nextDraft: PricingDraftEntry = { ...currentDraft };

    if (field === 'clientPrice') {
      next.clientPrice = parsed;
      nextDraft.clientPrice = cleaned;
      if (parsed >= current.providerShare) {
        next.commissionAmount = parsed - current.providerShare;
        nextDraft.commissionAmount = String(next.commissionAmount);
      } else {
        next.commissionAmount = 0;
        nextDraft.commissionAmount = '0';
      }
    } else if (field === 'providerShare') {
      next.providerShare = parsed;
      nextDraft.providerShare = cleaned;
      next.commissionAmount = Math.max(0, current.clientPrice - parsed);
      nextDraft.commissionAmount = String(next.commissionAmount);
    } else if (field === 'commissionAmount') {
      next.commissionAmount = parsed;
      nextDraft.commissionAmount = cleaned;
      next.clientPrice = current.providerShare + parsed;
      nextDraft.clientPrice = String(next.clientPrice);
    }

    setPricingForm((prev) => ({
      ...prev,
      [serviceKey]: next
    }));
    setPricingDrafts((prev) => ({
      ...prev,
      [serviceKey]: nextDraft
    }));
  };

  const handleSavePricingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPricing(true);
    try {
      await adminUpdatePricingConfig(
        {
          ...pricingForm,
          car_wash_available: livePricing.car_wash_available,
          home_cleaning_available: livePricing.home_cleaning_available,
          maintenance_message: maintenanceMessageDraft
        },
        account.email
      );
      notify(
        'success',
        'Nouveaux tarifs et paramètres enregistrés et appliqués en direct côté Clients & Prestataires.'
      );
    } catch (err: any) {
      notify('error', err?.message || 'Impossible d’enregistrer les nouveaux tarifs.');
    } finally {
      setSavingPricing(false);
    }
  };

  const handleToggleServiceAvailability = async (serviceKey: HomeServiceType) => {
    const currentAvailable =
      serviceKey === 'car_wash'
        ? livePricing.car_wash_available !== false
        : livePricing.home_cleaning_available !== false;
    const nextAvailable = !currentAvailable;
    const serviceLabel =
      serviceKey === 'car_wash' ? 'Lavage de Voiture' : 'Nettoyage de Maison';

    setTogglingAvailabilityKey(serviceKey);
    try {
      await adminUpdateServiceAvailability(
        serviceKey === 'car_wash'
          ? { car_wash_available: nextAvailable, maintenance_message: maintenanceMessageDraft }
          : { home_cleaning_available: nextAvailable, maintenance_message: maintenanceMessageDraft },
        account.email
      );
      notify(
        'success',
        `${serviceLabel} : ${
          nextAvailable
            ? 'marqué Disponible sur l’application Client.'
            : 'désactivé (Indisponible) sur l’application Client.'
        }`
      );
    } catch (err: any) {
      notify('error', err?.message || 'Impossible de modifier la disponibilité du service.');
    } finally {
      setTogglingAvailabilityKey(null);
    }
  };

  const handleSaveMaintenanceMessage = async () => {
    setTogglingAvailabilityKey('message');
    try {
      await adminUpdateServiceAvailability(
        { maintenance_message: maintenanceMessageDraft },
        account.email
      );
      notify('success', 'Message de maintenance mis à jour en temps réel sur l’application Client.');
    } catch (err: any) {
      notify('error', err?.message || 'Impossible de mettre à jour le message.');
    } finally {
      setTogglingAvailabilityKey(null);
    }
  };

  const navTabs: Array<{
    id: AdminTab;
    label: string;
    mobileLabel: string;
    badge?: number;
    icon: React.FC<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'Vue Financière & Revenus', mobileLabel: 'Revenus', icon: TrendingUp },
    {
      id: 'withdrawals',
      label: 'Demandes de Retrait',
      mobileLabel: 'Retraits',
      badge: stats.pendingWithdrawalsCount > 0 ? stats.pendingWithdrawalsCount : undefined,
      icon: ArrowDownToLine
    },
    { id: 'users', label: 'Utilisateurs & Quartiers', mobileLabel: 'Comptes', badge: users.length, icon: Users },
    {
      id: 'orders',
      label: 'Commandes & Dispatching',
      mobileLabel: 'Commandes',
      badge: stats.activeOrdersCount > 0 ? stats.activeOrdersCount : undefined,
      icon: ClipboardList
    },
    { id: 'pricing', label: 'Tarifs & Offres', mobileLabel: 'Tarifs', icon: Tag }
  ];

  const activeTabMeta = navTabs.find((t) => t.id === activeTab) || navTabs[0];

  return (
    <div className="min-h-dvh bg-[#F5F7FA] text-slate-900 lg:flex">
      {/* EXECUTIVE DESKTOP SIDEBAR (>= 1024px) */}
      <aside className="hidden lg:flex lg:w-64 xl:w-72 lg:flex-col lg:justify-between bg-white border-r border-slate-200/80 p-5 sticky top-0 h-screen shrink-0">
        <div className="space-y-6">
          <div className="flex items-center gap-3 px-1">
            <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0 shadow-xs">
              <ShieldCheck className="w-5 h-5 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-base font-extrabold tracking-tight text-slate-900 truncate">
                Dokya Admin
              </p>
              <p className="text-[11px] font-medium text-slate-500 truncate">{account.email}</p>
            </div>
          </div>

          <nav className="space-y-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full min-h-[44px] px-3.5 rounded-xl flex items-center justify-between text-xs font-bold transition-colors cursor-pointer ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-emerald-400' : ''}`} />
                    <span className="truncate">{tab.label}</span>
                  </span>
                  {tab.badge !== undefined && (
                    <span
                      className={`font-mono text-xs font-extrabold tabular-nums ${
                        active ? 'text-emerald-300' : 'text-slate-500'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <p className="px-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Aperçu des espaces
            </p>
            <div className="grid grid-cols-1 gap-1.5">
              <button
                type="button"
                onClick={() => onPreviewRole('client')}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <UserCheck className="w-3.5 h-3.5 text-[#0052D4]" />
                  <span>Espace Client</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => onPreviewRole('operator')}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Car className="w-3.5 h-3.5 text-[#0052D4]" />
                  <span>Opérateur Lavage</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={() => onPreviewRole('cleaner')}
                className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 bg-slate-50/70 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center justify-between cursor-pointer transition-colors"
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Agent Entretien</span>
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-2 pt-4 border-t border-slate-100">
          <PWAInstallButton variant="header" className="w-full justify-center min-h-[42px]" />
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

      <div className="flex-1 min-w-0 pb-24 md:pb-14">
        {/* Mobile & Tablet Top Header (< 1024px) */}
        <header className="lg:hidden sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-5 h-5 text-emerald-400" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-slate-900 truncate">Dokya · Admin</p>
                  <p className="text-[11px] text-slate-500 font-medium truncate">
                    {account.email}
                  </p>
                </div>
              </div>

              <div className="flex sm:hidden items-center gap-1.5 shrink-0">
                <PWAInstallButton variant="header" />
                <button
                  type="button"
                  onClick={onSignOut}
                  aria-label="Déconnexion"
                  className="min-h-[38px] min-w-[38px] rounded-xl border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center justify-center cursor-pointer android-press"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 sm:pb-0">
              <PWAInstallButton variant="header" className="hidden sm:inline-flex" />
              <button
                type="button"
                onClick={() => onPreviewRole('client')}
                className="shrink-0 min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap android-press"
              >
                Client
              </button>
              <button
                type="button"
                onClick={() => onPreviewRole('operator')}
                className="shrink-0 min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap android-press"
              >
                Opérateur Auto
              </button>
              <button
                type="button"
                onClick={() => onPreviewRole('cleaner')}
                className="shrink-0 min-h-[36px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer whitespace-nowrap android-press"
              >
                Agent Entretien
              </button>
              <button
                type="button"
                onClick={onSignOut}
                className="hidden sm:inline-flex min-h-[36px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 items-center gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>Déconnexion</span>
              </button>
            </div>
          </div>

          {/* Tablet Navigation Tabs (768px - 1023px) */}
          <div className="hidden md:flex max-w-7xl mx-auto px-6 border-t border-slate-100 items-center gap-1 overflow-x-auto no-scrollbar">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[46px] px-4 inline-flex items-center gap-2 text-xs font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-slate-900 text-slate-900'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span className="text-xs font-mono tabular-nums text-slate-500">({tab.badge})</span>
                  )}
                </button>
              );
            })}
          </div>
        </header>

        {/* Desktop Executive Sub-Header (>= 1024px) */}
        <div className="hidden lg:flex items-center justify-between gap-4 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-8 py-4 sticky top-0 z-20">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              {activeTabMeta.label}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Supervision en temps réel ·{' '}
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {stats.onlineProvidersCount}
              </span>{' '}
              prestataires en ligne ·{' '}
              <span className="font-mono font-semibold text-slate-700 tabular-nums">
                {users.length}
              </span>{' '}
              comptes
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs font-semibold text-slate-600">
            <span>
              En séquestre :{' '}
              <strong className="font-mono text-amber-700 tabular-nums">
                {formatFCFA(stats.escrowAmount)}
              </strong>
            </span>
            <span className="text-slate-300">·</span>
            <span>
              Revenus Dokya :{' '}
              <strong className="font-mono text-emerald-700 tabular-nums">
                {formatFCFA(stats.netDokyaRevenue)}
              </strong>
            </span>
          </div>
        </div>

        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 space-y-6">
          {feedback && (
            <div
              className={`rounded-2xl border p-4 flex items-center justify-between gap-3 text-sm ${
                feedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}
            >
              <div className="flex items-center gap-2.5 font-medium">
                {feedback.type === 'success' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* TAB 1: FINANCIAL OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-6">
              {/* Pending Attention Strip */}
              {(stats.pendingWithdrawalsCount > 0 || stats.activeOrdersCount > 0) && (
                <div className="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-semibold text-amber-950 flex flex-wrap items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Activité en direct :{' '}
                      {stats.pendingDispatchCount > 0 && (
                        <strong className="font-mono tabular-nums text-[#0052D4]">
                          {stats.pendingDispatchCount} commande{stats.pendingDispatchCount > 1 ? 's' : ''} disponible{stats.pendingDispatchCount > 1 ? 's' : ''} à assigner
                        </strong>
                      )}
                      {stats.pendingDispatchCount > 0 && stats.activeOrdersCount > stats.pendingDispatchCount ? ' · ' : ''}
                      {stats.activeOrdersCount > stats.pendingDispatchCount && (
                        <strong className="font-mono tabular-nums">
                          {stats.activeOrdersCount - stats.pendingDispatchCount} mission{stats.activeOrdersCount - stats.pendingDispatchCount > 1 ? 's' : ''} en cours
                        </strong>
                      )}
                      {stats.pendingWithdrawalsCount > 0 && (stats.activeOrdersCount > 0 ? ' · ' : '')}
                      {stats.pendingWithdrawalsCount > 0 && (
                        <strong className="font-mono tabular-nums">
                          {stats.pendingWithdrawalsCount} retrait{stats.pendingWithdrawalsCount > 1 ? 's' : ''} à traiter
                        </strong>
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {stats.activeOrdersCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrderFilter(stats.pendingDispatchCount > 0 ? 'pending' : 'all');
                          setActiveTab('orders');
                        }}
                        className="min-h-[36px] px-3.5 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-bold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <UserPlus className="w-3.5 h-3.5" />
                        <span>Dispatcher / Réaffecter ({stats.activeOrdersCount})</span>
                      </button>
                    )}
                    {stats.pendingWithdrawalsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setWithdrawalFilter('pending');
                          setActiveTab('withdrawals');
                        }}
                        className="min-h-[36px] px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                      >
                        Voir retraits
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Primary Financial KPIs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Total encaissé clients
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-sky-50 text-[#0052D4] flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                    {formatFCFA(stats.totalCollectedClients)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {orders.filter((o) => o.status !== 'cancelled_refunded').length}
                    </span>{' '}
                    commandes encaissées
                  </p>
                </div>

                <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-amber-700">
                      Montant en séquestre
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                    {formatFCFA(stats.escrowAmount)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-700 tabular-nums">
                      {stats.escrowCount}
                    </span>{' '}
                    mission{stats.escrowCount > 1 ? 's' : ''} active{stats.escrowCount > 1 ? 's' : ''}
                  </p>
                </div>

                <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-slate-900 to-[#0F2758] text-white p-5 shadow-md">
                  <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(16,185,129,0.20),transparent_60%)]" />
                  <div className="relative flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                      Revenus nets Dokya
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-white/10 text-emerald-400 flex items-center justify-center shrink-0">
                      <TrendingUp className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="relative mt-3 text-2xl sm:text-3xl font-extrabold text-white font-mono tabular-nums">
                    {formatFCFA(stats.netDokyaRevenue)}
                  </p>
                  <p className="relative mt-1.5 text-xs text-slate-300">
                    <span className="font-mono font-bold text-white tabular-nums">
                      {stats.completedCount}
                    </span>{' '}
                    missions · {formatFCFA(dynamicCatalog.car_wash.commissionAmount)} /{' '}
                    {formatFCFA(dynamicCatalog.home_cleaning.commissionAmount)}
                  </p>
                </div>

                <div className="rounded-3xl bg-white border border-slate-200/80 p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Retraits versés
                    </span>
                    <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                      <ArrowDownToLine className="w-4 h-4" />
                    </div>
                  </div>
                  <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                    {formatFCFA(stats.paidWithdrawalsAmount)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-500">
                    {stats.paidWithdrawalsCount} payé{stats.paidWithdrawalsCount > 1 ? 's' : ''} · En attente :{' '}
                    <span className="font-mono font-semibold text-amber-700 tabular-nums">
                      {formatFCFA(stats.pendingWithdrawalsAmount)}
                    </span>
                  </p>
                </div>
              </div>

              {/* Service Breakdown + Recent Commissions Ledger */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-slate-900">Répartition par service</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Volume & commissions dynamiques en vigueur
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('pricing')}
                      className="min-h-[36px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Tarifs
                    </button>
                  </div>

                  <div className="divide-y divide-slate-100">
                    <div className="py-3.5 first:pt-0 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-sky-50 text-[#0052D4] flex items-center justify-center shrink-0">
                          <Car className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {dynamicCatalog.car_wash.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono font-semibold tabular-nums">{stats.carWashCount}</span>{' '}
                            commande{stats.carWashCount > 1 ? 's' : ''} · Comm.{' '}
                            <span className="font-mono tabular-nums">
                              {formatFCFA(dynamicCatalog.car_wash.commissionAmount)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900 shrink-0">
                        {formatFCFA(stats.carWashVolume)}
                      </p>
                    </div>

                    <div className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                          <Zap className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            ⚡ Lavage Urgent
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono font-semibold tabular-nums">{stats.urgentWashCount}</span>{' '}
                            commande{stats.urgentWashCount > 1 ? 's' : ''} · Laveur{' '}
                            <span className="font-mono tabular-nums">
                              {formatFCFA(livePricing.car_wash_urgent.providerShare)}
                            </span>{' '}
                            / Dokya{' '}
                            <span className="font-mono tabular-nums">
                              {formatFCFA(livePricing.car_wash_urgent.commissionAmount)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-amber-700 shrink-0">
                        {formatFCFA(stats.urgentWashVolume)}
                      </p>
                    </div>

                    <div className="py-3.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                          <Sparkles className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {dynamicCatalog.home_cleaning.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            <span className="font-mono font-semibold tabular-nums">{stats.homeCleaningCount}</span>{' '}
                            commande{stats.homeCleaningCount > 1 ? 's' : ''} · Comm.{' '}
                            <span className="font-mono tabular-nums">
                              {formatFCFA(dynamicCatalog.home_cleaning.commissionAmount)}
                            </span>
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900 shrink-0">
                        {formatFCFA(stats.homeCleaningVolume)}
                      </p>
                    </div>

                    <div className="pt-4 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Prestataires & Wallets
                        </p>
                        <p className="text-sm font-semibold text-slate-900 mt-0.5">
                          <span className="font-mono tabular-nums">{stats.onlineProvidersCount}</span> en ligne ·{' '}
                          <span className="font-mono tabular-nums">{users.length}</span> comptes ·{' '}
                          <span className="font-mono font-bold text-[#0052D4] tabular-nums">
                            {formatFCFA(stats.totalProviderWallets)}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setActiveTab('users')}
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Gérer
                      </button>
                    </div>
                  </div>
                </div>

              <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      Journal des transactions & répartitions
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Ventilation automatique en temps réel : Total payé, Part Opérateur et Marge Dokya
                    </p>
                  </div>
                </div>

                {transactions.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                          <th className="py-2.5 pr-3">Commande</th>
                          <th className="py-2.5 pr-3">Offre</th>
                          <th className="py-2.5 pr-3 text-right">Total</th>
                          <th className="py-2.5 pr-3 text-right">Laveur</th>
                          <th className="py-2.5 pr-3 text-right">Marge Dokya</th>
                          <th className="py-2.5 text-right">Statut</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {transactions.slice(0, 12).map((tx) => {
                          const isSuccess = tx.status === 'SUCCESS';
                          return (
                            <tr key={tx.id}>
                              <td className="py-3 pr-3 font-mono text-xs text-slate-600">
                                {tx.orderId}
                              </td>
                              <td className="py-3 pr-3 font-semibold text-slate-900">
                                {tx.isUrgent ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                                    <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                                    <span>Lavage Urgent</span>
                                  </span>
                                ) : tx.serviceType === 'home_cleaning' ? (
                                  'Nettoyage Maison'
                                ) : (
                                  'Lavage Standard'
                                )}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                                {formatFCFA(tx.totalAmount)}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono font-semibold text-[#0052D4] tabular-nums">
                                {formatFCFA(tx.providerShare)}
                              </td>
                              <td className="py-3 pr-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                                +{formatFCFA(tx.adminMargin)}
                              </td>
                              <td className="py-3 text-right text-xs font-bold">
                                <span
                                  className={
                                    isSuccess
                                      ? 'text-emerald-700'
                                      : tx.status === 'REFUNDED'
                                        ? 'text-rose-700'
                                        : 'text-amber-700'
                                  }
                                >
                                  {isSuccess
                                    ? 'Crédité'
                                    : tx.status === 'REFUNDED'
                                      ? 'Remboursé'
                                      : 'Séquestre'}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : revenues.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                    Aucune transaction ni commission enregistrée pour le moment.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                          <th className="py-2.5 pr-4">Commande</th>
                          <th className="py-2.5 pr-4">Service</th>
                          <th className="py-2.5 pr-4">Date</th>
                          <th className="py-2.5 text-right">Commission</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {revenues.slice(0, 12).map((rev) => (
                          <tr key={rev.id}>
                            <td className="py-3 pr-4 font-mono text-xs text-slate-600">{rev.orderId}</td>
                            <td className="py-3 pr-4 font-semibold text-slate-900">
                              {rev.serviceType === 'car_wash' ? 'Lavage Auto Mobile' : 'Nettoyage Maison'}
                            </td>
                            <td className="py-3 pr-4 text-xs text-slate-500">
                              {new Date(rev.createdAt).toLocaleString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                hour: '2-digit',
                                minute: '2-digit'
                              })}
                            </td>
                            <td className="py-3 text-right font-mono font-bold text-emerald-700 tabular-nums">
                              +{formatFCFA(rev.amount)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: WITHDRAWALS MANAGEMENT */}
        {activeTab === 'withdrawals' && (
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Gestion des Demandes de Retrait (seuil ≥ 1 000 FCFA)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Effectuez le virement Wave, Orange Money ou Crypto puis validez la demande, ou rejetez pour recréditer le Wallet.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                {[
                  { id: 'all', label: 'Toutes' },
                  { id: 'pending', label: 'En attente' },
                  { id: 'paid', label: 'Payées' },
                  { id: 'rejected', label: 'Rejetées' }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setWithdrawalFilter(f.id as 'all' | 'pending' | 'paid' | 'rejected')}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      withdrawalFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredWithdrawals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucune demande de retrait dans cette catégorie.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
                {filteredWithdrawals.map((w) => {
                  const isCarOperator = w.providerRole === 'operator';
                  const RoleIcon = isCarOperator ? Car : Sparkles;

                  return (
                    <div
                      key={w.id}
                      className="p-4 sm:p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            isCarOperator
                              ? 'bg-sky-50 text-[#0052D4]'
                              : 'bg-emerald-50 text-emerald-600'
                          }`}
                        >
                          <RoleIcon className="w-5 h-5" />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono text-xs text-slate-500">{w.id}</span>
                            <span className="font-bold text-slate-900">{w.providerName}</span>
                            <span className="text-xs font-semibold text-slate-500">
                              · {isCarOperator ? 'Opérateur Lavage Auto' : "Agent d'Entretien"}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700">
                            Méthode : <span className="font-bold">{w.paymentMethod}</span> · Réception :{' '}
                            <span className="font-mono font-semibold text-slate-900">{w.destination}</span>
                          </p>
                          <p className="text-xs text-slate-500">
                            Demandé le{' '}
                            {new Date(w.createdAt).toLocaleString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit'
                            })}
                            {w.adminNote ? ` · Note : ${w.adminNote}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        <div className="mr-2 text-left lg:text-right">
                          <p className="text-lg font-extrabold font-mono tabular-nums text-slate-900">
                            {formatFCFA(w.amount)}
                          </p>
                          <p
                            className={`text-xs font-bold ${
                              w.status === 'paid'
                                ? 'text-emerald-700'
                                : w.status === 'rejected'
                                  ? 'text-rose-700'
                                  : 'text-amber-700'
                            }`}
                          >
                            {w.status === 'paid'
                              ? 'Payé'
                              : w.status === 'rejected'
                                ? 'Rejeté & Remboursé'
                                : 'En attente de paiement'}
                          </p>
                        </div>

                        {w.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === `w-pay-${w.id}`}
                              onClick={() => handleMarkWithdrawalPaid(w)}
                              className="min-h-[42px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {busyId === `w-pay-${w.id}` ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Check className="w-4 h-4" />
                              )}
                              <span>Valider & Payé</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmAction({
                                  type: 'reject_withdrawal',
                                  targetId: w.id,
                                  title: `Rejeter le retrait ${w.id} ?`,
                                  subtitle: `Le montant de ${formatFCFA(w.amount)} sera immédiatement remboursé sur le Wallet de ${w.providerName}.`,
                                  reason: 'Numéro / adresse invalide ou vérification requise'
                                })
                              }
                              className="min-h-[42px] px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>Rejeter & Rembourser</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: FULL USERS CONTROL (CLIENTS, OPERATORS, CLEANERS) */}
        {activeTab === 'users' && (
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Utilisateurs & Localisation des Prestataires ({filteredUsers.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Consultez en direct le quartier exact, téléphone, note et disponibilité de chaque Laveur et Nettoyeur.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Rechercher nom, quartier, tél..."
                    className="h-11 pl-9 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <select
                  value={userNeighborhoodFilter}
                  onChange={(e) => setUserNeighborhoodFilter(e.target.value)}
                  aria-label="Filtrer par quartier"
                  className="h-11 px-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                >
                  <option value="all">Tous les quartiers</option>
                  {providerNeighborhoodOptions.map((area) => (
                    <option key={area} value={area}>
                      Quartier : {area}
                    </option>
                  ))}
                  <option value="__none__">Quartier non détecté</option>
                </select>
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50">
                  {[
                    { id: 'all', label: 'Tout' },
                    { id: 'client', label: 'Clients' },
                    { id: 'operator', label: 'Laveurs Auto' },
                    { id: 'cleaner', label: 'Nettoyeurs' }
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setUserFilter(item.id as UserRoleFilter)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        userFilter === item.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucun utilisateur trouvé pour ces critères.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
                {filteredUsers.map((user) => {
                  const isProvider = user.role === 'operator' || user.role === 'cleaner';
                  const providerCode =
                    user.role === 'operator'
                      ? `OP-${user.uid.slice(0, 6).toUpperCase()}`
                      : user.role === 'cleaner'
                        ? `AG-${user.uid.slice(0, 6).toUpperCase()}`
                        : `CL-${user.uid.slice(0, 6).toUpperCase()}`;
                  const professionTag =
                    user.role === 'operator'
                      ? 'Laveur'
                      : user.role === 'cleaner'
                        ? 'Nettoyeur'
                        : 'Client';
                  const roleLabel =
                    user.role === 'operator'
                      ? 'Laveur Auto (Opérateur)'
                      : user.role === 'cleaner'
                        ? "Nettoyeur (Agent d'Entretien)"
                        : 'Client';
                  const RoleIcon =
                    user.role === 'operator' ? Car : user.role === 'cleaner' ? Sparkles : UserCheck;
                  const roleIconClass =
                    user.role === 'operator'
                      ? 'bg-sky-50 text-[#0052D4]'
                      : user.role === 'cleaner'
                        ? 'bg-emerald-50 text-emerald-600'
                        : 'bg-slate-100 text-slate-700';
                  const mStats = userMissionStats[user.uid] || { missionsCount: 0, ratingSum: 0, ratingCount: 0 };
                  const reviewCount =
                    typeof user.totalReviews === 'number' && user.totalReviews > 0
                      ? user.totalReviews
                      : mStats.ratingCount;
                  const avgRating =
                    typeof user.ratingSum === 'number' && user.ratingSum > 0 && reviewCount > 0
                      ? (user.ratingSum / reviewCount).toFixed(1)
                      : typeof user.averageRating === 'number' && user.averageRating > 0 && reviewCount > 0
                        ? user.averageRating.toFixed(1)
                        : mStats.ratingCount > 0
                          ? (mStats.ratingSum / mStats.ratingCount).toFixed(1)
                          : null;
                  const isAvailableLive = Boolean(user.isAvailable ?? user.isOnline) && !user.isSuspended;
                  const gpsLink =
                    user.lastLocation &&
                    typeof user.lastLocation.lat === 'number' &&
                    typeof user.lastLocation.lng === 'number'
                      ? buildGoogleMapsSearchLink(user.lastLocation.lat, user.lastLocation.lng)
                      : null;

                  return (
                    <div
                      key={user.uid}
                      className="p-4 sm:p-5 bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-4 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <div className={`w-10 h-10 rounded-xl ${roleIconClass} flex items-center justify-center shrink-0 mt-0.5`}>
                          <RoleIcon className="w-5 h-5" />
                        </div>
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="font-bold text-slate-900">{user.displayName}</span>
                            <span className="font-mono text-[11px] font-bold text-slate-500">
                              {providerCode}
                            </span>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                                user.role === 'operator'
                                  ? 'bg-sky-50 text-[#0052D4] border border-sky-200'
                                  : user.role === 'cleaner'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-700 border border-slate-200'
                              }`}
                            >
                              {professionTag}
                            </span>
                            <span className="text-xs font-medium text-slate-500">· {roleLabel}</span>
                            {isProvider && (
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  isAvailableLive
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                                }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    isAvailableLive ? 'bg-emerald-500' : 'bg-slate-400'
                                  }`}
                                />
                                {isAvailableLive ? 'En ligne · Disponible' : 'Hors ligne'}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              {user.phone ? (
                                <a
                                  href={`tel:${user.phone}`}
                                  className="font-mono font-semibold text-[#0052D4] hover:underline"
                                >
                                  {user.phone}
                                </a>
                              ) : (
                                <span className="font-mono font-semibold text-slate-500">Non renseigné</span>
                              )}
                              {!isPhoneAuthEmail(user.email) && user.email ? ` · ${user.email}` : ''}
                            </span>
                            {isProvider && (
                              <span className="inline-flex flex-wrap items-center gap-1.5 font-semibold text-slate-800">
                                <MapPin className="w-3.5 h-3.5 text-[#0052D4] shrink-0" />
                                <span>
                                  Quartier :{' '}
                                  <strong className="text-slate-900">
                                    {user.currentNeighborhood || 'Quartier non détecté'}
                                  </strong>
                                </span>
                                {user.lastLocation?.updatedAt && (
                                  <span className="text-[11px] font-normal text-slate-400">
                                    ({new Date(user.lastLocation.updatedAt).toLocaleTimeString('fr-FR', {
                                      hour: '2-digit',
                                      minute: '2-digit'
                                    })})
                                  </span>
                                )}
                                {gpsLink && (
                                  <a
                                    href={gpsLink}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0052D4] hover:bg-sky-100"
                                  >
                                    <span>GPS</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <Star
                                className={`w-3.5 h-3.5 ${
                                  avgRating ? 'text-amber-500 fill-amber-400' : 'text-slate-300'
                                }`}
                              />
                              <span className="font-mono tabular-nums font-bold text-slate-900">
                                {avgRating ? `${avgRating} ★` : '—'}
                              </span>
                              {reviewCount > 0 && (
                                <span className="text-[11px] text-slate-500">
                                  ({reviewCount} avis)
                                </span>
                              )}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span>
                              Missions : <strong className="font-mono text-slate-900 tabular-nums">{mStats.missionsCount}</strong>
                            </span>
                            {isProvider && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span>
                                  Total gagné :{' '}
                                  <strong className="font-mono text-slate-900 tabular-nums">
                                    {formatFCFA(user.totalEarned)}
                                  </strong>
                                </span>
                                <span className="text-slate-300">·</span>
                                <span className={user.isCertified ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                                  {user.isCertified ? 'Certifié' : 'Non certifié'}
                                </span>
                              </>
                            )}
                            <span className="text-slate-300">·</span>
                            <span className={user.isSuspended ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}>
                              {user.isSuspended ? 'Suspendu' : 'Actif'}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="text-[11px] text-slate-400">
                              Inscrit le{' '}
                              {new Date(user.createdAt).toLocaleDateString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="mr-2 text-left xl:text-right">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            Solde Wallet
                          </p>
                          <p className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                            {formatFCFA(user.walletBalance)}
                          </p>
                        </div>

                        {isProvider && (
                          <button
                            type="button"
                            disabled={busyId === `certify-${user.uid}`}
                            onClick={() => handleToggleCertify(user)}
                            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              user.isCertified
                                ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {busyId === `certify-${user.uid}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BadgeCheck className="w-3.5 h-3.5" />
                            )}
                            <span>{user.isCertified ? 'Révoquer' : 'Certifier'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            setAdjustModalUser(user);
                            setAdjustType('credit');
                            setAdjustAmount('1000');
                            setAdjustReason('');
                          }}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Solde</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === `suspend-${user.uid}`}
                          onClick={() => handleToggleSuspend(user)}
                          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            user.isSuspended
                              ? 'border-sky-300 bg-sky-50 text-sky-800 hover:bg-sky-100'
                              : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                          }`}
                        >
                          {busyId === `suspend-${user.uid}` ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Ban className="w-3.5 h-3.5" />
                          )}
                          <span>{user.isSuspended ? 'Réactiver' : 'Suspendre'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setConfirmAction({
                              type: 'delete_user',
                              targetId: user.uid,
                              title: `Supprimer le compte de ${user.displayName} ?`,
                              subtitle: `Le profil Firestore (${roleLabel} · ${user.phone || user.email}) sera supprimé définitivement.`,
                              reason: ''
                            })
                          }
                          className="min-h-[40px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Supprimer</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: ORDERS, DISPATCHING & PROVIDER NEIGHBORHOODS */}
        {activeTab === 'orders' && (
          <div className="space-y-6">
            {/* Live Laveurs & Nettoyeurs Neighborhood Directory inside Dispatching */}
            <div className="rounded-3xl bg-white border border-slate-200/80 p-5 sm:p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[#0052D4]" />
                    <span>
                      Quartiers & Infos en direct des Laveurs et Nettoyeurs ({directoryProviders.length})
                    </span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Repérez le quartier actuel, le téléphone, la note et la disponibilité de chaque prestataire avant d’assigner ou de réaffecter une commande.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                    {[
                      { id: 'all', label: `Tous (${providers.length})` },
                      {
                        id: 'operator',
                        label: `Laveurs (${providers.filter((p) => p.role === 'operator').length})`
                      },
                      {
                        id: 'cleaner',
                        label: `Nettoyeurs (${providers.filter((p) => p.role === 'cleaner').length})`
                      }
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          setDirectoryRoleFilter(item.id as 'all' | 'operator' | 'cleaner')
                        }
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                          directoryRoleFilter === item.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDispatchProvidersPanel((v) => !v)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>{showDispatchProvidersPanel ? 'Masquer' : 'Afficher'}</span>
                    {showDispatchProvidersPanel ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {showDispatchProvidersPanel && (
                directoryProviders.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    Aucun laveur ni nettoyeur inscrit dans cette catégorie.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pr-1">
                    {directoryProviders.map((p) => {
                      const isOnlineLive = Boolean(p.isAvailable ?? p.isOnline) && !p.isSuspended;
                      const ratingVal = getProviderRatingValue(p);
                      const pStats = userMissionStats[p.uid] || {
                        missionsCount: 0,
                        ratingSum: 0,
                        ratingCount: 0
                      };
                      const pGpsLink =
                        p.lastLocation &&
                        typeof p.lastLocation.lat === 'number' &&
                        typeof p.lastLocation.lng === 'number'
                          ? buildGoogleMapsSearchLink(p.lastLocation.lat, p.lastLocation.lng)
                          : null;

                      return (
                        <div
                          key={p.uid}
                          className={`rounded-2xl border p-3.5 space-y-2 ${
                            isOnlineLive
                              ? 'border-emerald-200 bg-emerald-50/30'
                              : 'border-slate-200 bg-slate-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-sm font-extrabold text-slate-900 truncate">
                                  {p.displayName}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-extrabold ${
                                    p.role === 'operator'
                                      ? 'bg-sky-100 text-[#0052D4]'
                                      : 'bg-emerald-100 text-emerald-700'
                                  }`}
                                >
                                  {p.role === 'operator' ? 'Laveur' : 'Nettoyeur'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5 flex-wrap">
                                {p.phone ? (
                                  <a
                                    href={`tel:${p.phone}`}
                                    className="font-mono font-semibold text-[#0052D4] hover:underline"
                                  >
                                    {p.phone}
                                  </a>
                                ) : (
                                  <span>Sans tél</span>
                                )}
                                <span>·</span>
                                <span className="font-mono font-bold text-slate-800">
                                  {ratingVal !== null ? `${ratingVal.toFixed(1)} ★` : 'Nouveau ★'}
                                </span>
                                <span>·</span>
                                <span>{pStats.missionsCount} missions</span>
                              </p>
                            </div>

                            <span
                              className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                p.isSuspended
                                  ? 'bg-rose-100 text-rose-700'
                                  : isOnlineLive
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-200 text-slate-600'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  p.isSuspended
                                    ? 'bg-rose-500'
                                    : isOnlineLive
                                      ? 'bg-emerald-500'
                                      : 'bg-slate-400'
                                }`}
                              />
                              {p.isSuspended ? 'Suspendu' : isOnlineLive ? 'En ligne' : 'Hors ligne'}
                            </span>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 text-xs">
                            <span className="inline-flex items-center gap-1 font-bold text-slate-800 min-w-0 truncate">
                              <MapPin className="w-3.5 h-3.5 text-[#0052D4] shrink-0" />
                              <span className="truncate">
                                {p.currentNeighborhood || 'Quartier non détecté'}
                              </span>
                            </span>

                            <div className="flex items-center gap-1.5 shrink-0">
                              {pGpsLink && (
                                <a
                                  href={pGpsLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="px-2 py-1 rounded-lg bg-white border border-slate-200 text-[10px] font-bold text-[#0052D4] hover:bg-sky-50 inline-flex items-center gap-1"
                                >
                                  <span>GPS</span>
                                  <ExternalLink className="w-2.5 h-2.5" />
                                </a>
                              )}
                              {!p.isCertified && !p.isSuspended ? (
                                <button
                                  type="button"
                                  disabled={busyId === `certify-${p.uid}`}
                                  onClick={() => void handleToggleCertify(p)}
                                  className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-extrabold cursor-pointer"
                                >
                                  {busyId === `certify-${p.uid}` ? '...' : 'Certifier'}
                                </button>
                              ) : p.isCertified ? (
                                <span className="text-[10px] font-bold text-emerald-700">
                                  Certifié
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </div>

            {/* Client Orders & Manual Dispatch / Reassignment */}
            <div className="rounded-3xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    Toutes les Commandes Clients & Dispatching (<span className="font-mono tabular-nums">{filteredOrders.length}</span>)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Visualisez toutes les commandes disponibles, choisissez un Laveur ou un Nettoyeur selon son quartier et réaffectez une mission en direct.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Client, quartier, prestataire..."
                      className="h-10 pl-9 pr-3 rounded-xl border border-slate-300 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                    />
                  </div>

                  <div className="inline-flex rounded-xl border border-slate-200 p-1 bg-slate-50">
                    {[
                      { id: 'all', label: 'Tous services' },
                      { id: 'car_wash', label: 'Lavage Auto' },
                      { id: 'home_cleaning', label: 'Nettoyage' }
                    ].map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setOrderServiceFilter(s.id as 'all' | HomeServiceType)}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                          orderServiceFilter === s.id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50">
                {[
                  { id: 'all', label: `Toutes (${orders.length})` },
                  { id: 'pending', label: `À assigner (${stats.pendingDispatchCount})` },
                  {
                    id: 'in_progress',
                    label: `Assignées / En cours (${orders.filter((o) => o.status === 'accepted' || o.status === 'arrived' || o.status === 'in_progress').length})`
                  },
                  { id: 'completed', label: `Terminées (${stats.completedCount})` },
                  { id: 'disputes', label: `Litiges${stats.disputesCount > 0 ? ` (${stats.disputesCount})` : ''}` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id as OrderTabFilter)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      orderFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucune commande correspondante.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
                {filteredOrders.map((order) => {
                  const statusMeta = STATUS_LABELS[order.status];
                  const isFinalized = order.status === 'completed' || order.status === 'cancelled_refunded';
                  const OrderIcon = order.serviceType === 'car_wash' ? Car : Sparkles;
                  const specialtyNoun = order.serviceType === 'car_wash' ? 'laveur' : 'nettoyeur';
                  const eligibleProviders = !isFinalized ? getEligibleProvidersForOrder(order) : [];
                  const uncertifiedSpecialtyCount = providers.filter(
                    (p) =>
                      !p.isSuspended &&
                      !p.isCertified &&
                      p.role === (order.serviceType === 'car_wash' ? 'operator' : 'cleaner')
                  ).length;
                  const selectedAssignId =
                    selectedAssignProviderByOrder[order.id] || eligibleProviders[0]?.uid || '';
                  const reassignCandidates = eligibleProviders.filter(
                    (p) => p.uid !== order.providerId
                  );
                  const isReassignOpen = reassigningOrderId === order.id;
                  const assignedProviderObj = order.providerId ? providersById[order.providerId] : undefined;
                  const clientLat = order.location?.lat ?? order.clientLat;
                  const clientLng = order.location?.lng ?? order.clientLng;
                  const clientMapsLink =
                    order.location?.googleMapsLink ||
                    order.googleMapsLink ||
                    (typeof clientLat === 'number' && typeof clientLng === 'number'
                      ? buildGoogleMapsSearchLink(clientLat, clientLng)
                      : '');

                  return (
                    <div
                      key={order.id}
                      className="p-4 sm:p-5 bg-white space-y-3.5 hover:bg-slate-50/50 transition-colors"
                    >
                      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                        <div className="flex items-start gap-3.5 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                              order.serviceType === 'car_wash'
                                ? 'bg-sky-50 text-[#0052D4]'
                                : 'bg-emerald-50 text-emerald-600'
                            }`}
                          >
                            <OrderIcon className="w-5 h-5" />
                          </div>
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono text-xs text-slate-500">{order.id}</span>
                              <span className="font-bold text-slate-900">{order.serviceName}</span>
                              {order.serviceType === 'car_wash' &&
                                ((order.activeVehicleCount ?? order.vehicleCount ?? 1) >= 2 || order.isGroupOrder) && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-100 text-[#0052D4] text-[11px] font-extrabold border border-sky-200">
                                    <Car className="w-3 h-3" />
                                    <span>
                                      {order.activeVehicleCount ?? order.vehicleCount ?? 1} véhicules
                                      {order.status === 'in_progress' || order.status === 'completed'
                                        ? ` (${order.completedVehicleCount ?? 0}/${order.activeVehicleCount ?? order.vehicleCount ?? 1} terminés)`
                                        : ''}
                                      {order.estimatedDurationMinutes
                                        ? ` · ~${order.estimatedDurationMinutes} min`
                                        : ''}
                                    </span>
                                  </span>
                                )}
                              {order.serviceDetail && (
                                <span className="text-xs font-medium text-slate-500">
                                  ({order.serviceDetail}
                                  {order.vehiclePlate ? ` · ${order.vehiclePlate}` : ''})
                                </span>
                              )}
                              {order.isUrgent && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[11px] font-extrabold border border-amber-200">
                                  <Zap className="w-3 h-3 fill-amber-500 text-amber-600" />
                                  <span>Lavage Urgent</span>
                                </span>
                              )}
                              <span className={`text-xs font-bold ${statusMeta.colorClass}`}>
                                · {statusMeta.label}
                              </span>
                              <span
                                className={`text-xs font-bold ${
                                  order.paymentStatus === 'paid' ||
                                  (order.hasPaidOnline === true &&
                                    order.paymentStatus !== 'unpaid' &&
                                    order.paymentStatus !== 'pending')
                                    ? 'text-emerald-700'
                                    : 'text-orange-600'
                                }`}
                              >
                                ·{' '}
                                {order.paymentStatus === 'paid' ||
                                (order.hasPaidOnline === true &&
                                  order.paymentStatus !== 'unpaid' &&
                                  order.paymentStatus !== 'pending')
                                  ? 'Payée · Séquestre OK'
                                  : 'Paiement Wave/OM en attente'}
                              </span>
                            </div>
                            <p className="text-sm text-slate-700 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                              <span>
                                Client : <span className="font-semibold text-slate-900">{order.clientName}</span>
                              </span>
                              {order.clientPhone && (
                                <a
                                  href={`tel:${order.clientPhone}`}
                                  className="font-mono text-xs font-semibold text-[#0052D4] hover:underline"
                                >
                                  ({order.clientPhone})
                                </a>
                              )}
                              <span>
                                · Quartier : <span className="font-semibold">{order.location?.neighborhood || order.neighborhood}</span> — {order.location?.address || order.address}
                              </span>
                              {(order.location?.landmark || order.landmark) && (
                                <span className="text-xs text-slate-500">
                                  (Repère : {order.location?.landmark || order.landmark})
                                </span>
                              )}
                              {clientMapsLink && (
                                <a
                                  href={clientMapsLink}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[11px] font-bold text-[#0052D4] hover:bg-sky-100"
                                >
                                  <span>Maps client</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span>
                                Prestataire :{' '}
                                <span className="font-semibold text-slate-700">
                                  {order.providerName ? (
                                    <>
                                      {order.providerName}
                                      {order.providerPhone ? (
                                        <>
                                          {' '}
                                          (
                                          <a
                                            href={`tel:${order.providerPhone}`}
                                            className="font-mono text-[#0052D4] hover:underline"
                                          >
                                            {order.providerPhone}
                                          </a>
                                          )
                                        </>
                                      ) : null}
                                      {assignedProviderObj?.currentNeighborhood
                                        ? ` · Quartier : ${assignedProviderObj.currentNeighborhood}`
                                        : ''}
                                    </>
                                  ) : (
                                    'En attente d’assignation'
                                  )}
                                </span>
                              </span>
                              <span>·</span>
                              <span>
                                Paiement : {order.paymentMethod} ({order.paymentRef})
                              </span>
                              {order.scheduledAt ? <span>· Prévue : {order.scheduledAt}</span> : null}
                              {typeof order.durationSeconds === 'number' && order.durationSeconds > 0 && (
                                <span className="inline-flex items-center gap-1 font-mono font-bold text-slate-700 tabular-nums">
                                  <Timer className="w-3 h-3 text-[#0052D4]" />
                                  {formatDurationHMS(order.durationSeconds)}
                                </span>
                              )}
                            </p>
                            {order.rated && typeof order.rating === 'number' && (
                              <p className="text-xs font-semibold text-amber-700 inline-flex items-center gap-1.5">
                                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-400" />
                                <span className="font-mono tabular-nums">{order.rating}/5</span>
                                {order.reviewTags && order.reviewTags.length > 0 && (
                                  <span className="text-slate-600 font-medium">
                                    · {order.reviewTags.join(' · ')}
                                  </span>
                                )}
                              </p>
                            )}
                            {order.refundReason && (
                              <p className="text-xs text-rose-700 font-medium">Motif litige : {order.refundReason}</p>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                          <div className="mr-2 text-left lg:text-right">
                            <p className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                              {formatFCFA(order.totalAmount)}
                            </p>
                            <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                              Prest. {formatFCFA(order.providerShare)} · Dokya {formatFCFA(order.commissionAmount)}
                            </p>
                          </div>

                          {!isFinalized && (
                            <>
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type: 'force_validate',
                                    targetId: order.id,
                                    title: `Forcer la validation de ${order.id} ?`,
                                    subtitle: order.providerId
                                      ? `La mission passera en statut terminé, le prestataire recevra ${formatFCFA(order.providerShare)} et Dokya encaissera ${formatFCFA(order.commissionAmount)}.`
                                      : `Aucun prestataire n'est assigné : la commande sera clôturée avec commission Dokya de ${formatFCFA(order.commissionAmount)}.`,
                                    reason: ''
                                  })
                                }
                                className="min-h-[40px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Forcer & Payer</span>
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmAction({
                                    type: 'cancel_refund',
                                    targetId: order.id,
                                    title: `Annuler & Rembourser ${order.id} ?`,
                                    subtitle: `Le montant séquestré de ${formatFCFA(order.totalAmount)} sera marqué remboursé au client.`,
                                    reason: 'Litige client ou indisponibilité prestataire'
                                  })
                                }
                                className="min-h-[40px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Annuler & Rembourser</span>
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Admin Dispatching (status === 'pending' | 'paid_pending_dispatch') */}
                      {(order.status === 'pending' || order.status === 'paid_pending_dispatch') && (
                        <div className="rounded-2xl bg-sky-50/80 border border-sky-200/80 p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
                          <div className="text-xs font-bold text-[#0F2758] flex items-center gap-2">
                            <UserPlus className="w-4 h-4 text-[#0052D4] shrink-0" />
                            <span>
                              Choisir un {specialtyNoun} certifié à assigner :
                            </span>
                          </div>
                          {eligibleProviders.length === 0 ? (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-semibold text-amber-800">
                                Aucun {specialtyNoun} certifié disponible
                                {uncertifiedSpecialtyCount > 0
                                  ? ` (${uncertifiedSpecialtyCount} en attente de certification ci-dessus)`
                                  : ''}
                              </span>
                              {uncertifiedSpecialtyCount > 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDirectoryRoleFilter(
                                      order.serviceType === 'car_wash' ? 'operator' : 'cleaner'
                                    );
                                    setShowDispatchProvidersPanel(true);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-bold cursor-pointer"
                                >
                                  Voir & certifier
                                </button>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 md:max-w-xl justify-end">
                              <select
                                value={selectedAssignId}
                                onChange={(e) =>
                                  setSelectedAssignProviderByOrder((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value
                                  }))
                                }
                                className="flex-1 min-h-[40px] px-3 rounded-xl border border-sky-200 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052D4]/20"
                              >
                                {eligibleProviders.map((p) => (
                                  <option key={p.uid} value={p.uid}>
                                    {formatProviderOptionLabel(p)}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={busyId === `assign-${order.id}` || !selectedAssignId}
                                onClick={() => void handleAssignOrderSubmit(order, selectedAssignId)}
                                className="min-h-[40px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                {busyId === `assign-${order.id}` ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <UserPlus className="w-3.5 h-3.5" />
                                )}
                                <span>Assigner ce {specialtyNoun}</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Admin Reassignment (status === 'accepted' | 'arrived' | 'in_progress') */}
                      {(order.status === 'accepted' ||
                        order.status === 'arrived' ||
                        order.status === 'in_progress') && (
                        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2.5">
                            <p className="text-xs text-slate-700 flex flex-wrap items-center gap-1.5">
                              <span>
                                {specialtyNoun === 'laveur' ? 'Laveur' : 'Nettoyeur'} actuel :{' '}
                                <strong className="text-slate-900">
                                  {order.providerName || 'Prestataire assigné'}
                                </strong>
                              </span>
                              {assignedProviderObj?.currentNeighborhood && (
                                <span className="inline-flex items-center gap-1 text-slate-600">
                                  · <MapPin className="w-3 h-3 text-[#0052D4]" />
                                  {assignedProviderObj.currentNeighborhood}
                                </span>
                              )}
                              {(assignedProviderObj?.phone || order.providerPhone) && (
                                <a
                                  href={`tel:${assignedProviderObj?.phone || order.providerPhone}`}
                                  className="font-mono font-semibold text-[#0052D4] hover:underline"
                                >
                                  · {assignedProviderObj?.phone || order.providerPhone}
                                </a>
                              )}
                            </p>
                            {!isReassignOpen && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReassigningOrderId(order.id);
                                  setSelectedReassignProviderId(reassignCandidates[0]?.uid || '');
                                }}
                                className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RefreshCw className="w-3.5 h-3.5 text-[#0052D4]" />
                                <span>Réaffecter à un autre {specialtyNoun}</span>
                              </button>
                            )}
                          </div>

                          {isReassignOpen && (
                            <div className="pt-2 border-t border-slate-200/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              {reassignCandidates.length === 0 ? (
                                <div className="flex items-center justify-between gap-2 w-full">
                                  <span className="text-xs font-semibold text-amber-800">
                                    Aucun autre {specialtyNoun} certifié disponible pour réaffectation.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReassigningOrderId(null);
                                      setSelectedReassignProviderId('');
                                    }}
                                    className="min-h-[36px] px-3 rounded-lg border border-slate-300 bg-white text-xs font-bold text-slate-700 cursor-pointer"
                                  >
                                    Fermer
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <select
                                    value={selectedReassignProviderId}
                                    onChange={(e) => setSelectedReassignProviderId(e.target.value)}
                                    className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0052D4]/20"
                                  >
                                    {reassignCandidates.map((p) => (
                                      <option key={p.uid} value={p.uid}>
                                        {formatProviderOptionLabel(p)}
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={
                                      busyId === `reassign-${order.id}` || !selectedReassignProviderId
                                    }
                                    onClick={() =>
                                      void handleReassignOrderSubmit(order, selectedReassignProviderId)
                                    }
                                    className="min-h-[40px] px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                                  >
                                    {busyId === `reassign-${order.id}` ? (
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                      <RefreshCw className="w-3.5 h-3.5" />
                                    )}
                                    <span>Confirmer réaffectation</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setReassigningOrderId(null);
                                      setSelectedReassignProviderId('');
                                    }}
                                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                                  >
                                    Annuler
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
          </div>
        )}

        {/* TAB 5: DYNAMIC PRICING & COMMISSIONS */}
        {activeTab === 'pricing' && (
          <form onSubmit={handleSavePricingSubmit} className="space-y-6">
            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Tarifs & Commissions Dynamiques (<span className="font-mono text-sm">settings/pricing</span>)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Les tarifs enregistrés ici mettent à jour instantanément les écrans Client, Opérateur Lavage et Agent d’Entretien ainsi que le checkout en ligne.
                  </p>
                </div>
                {livePricing.updatedAt && (
                  <p className="text-xs text-slate-500">
                    Dernière mise à jour :{' '}
                    <span className="font-semibold text-slate-700">
                      {new Date(livePricing.updatedAt).toLocaleString('fr-FR')}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {/* Service Availability ON/OFF Controls */}
            <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Disponibilité des services sur l’application Client
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Activez ou désactivez chaque service en un clic. Chaque changement est immédiatement répercuté en direct dans Firestore et bloque les nouvelles réservations côté client.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {([
                  {
                    key: 'car_wash' as HomeServiceType,
                    label: 'Lavage de Voiture',
                    fieldLabel: 'car_wash_available',
                    available: livePricing.car_wash_available !== false,
                    icon: Car
                  },
                  {
                    key: 'home_cleaning' as HomeServiceType,
                    label: 'Nettoyage de Maison',
                    fieldLabel: 'home_cleaning_available',
                    available: livePricing.home_cleaning_available !== false,
                    icon: Sparkles
                  }
                ]).map((item) => {
                  const Icon = item.icon;
                  const isBusy = togglingAvailabilityKey === item.key;

                  return (
                    <div
                      key={item.key}
                      className={`rounded-2xl border p-4 flex items-center justify-between gap-4 transition-colors ${
                        item.available
                          ? 'border-emerald-200 bg-emerald-50/40'
                          : 'border-rose-200 bg-rose-50/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                            item.available
                              ? 'bg-emerald-100 text-emerald-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 truncate">
                            {item.label}
                          </p>
                          <p className="text-xs font-bold mt-0.5 flex items-center gap-2">
                            <span
                              className={
                                item.available ? 'text-emerald-700' : 'text-rose-700'
                              }
                            >
                              {item.available ? 'Disponible' : 'Indisponible'}
                            </span>
                            <span className="text-slate-300">·</span>
                            <span className="font-mono text-[11px] font-medium text-slate-500">
                              {item.fieldLabel}: {String(item.available)}
                            </span>
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        role="switch"
                        aria-checked={item.available}
                        aria-label={`${item.label} : ${item.available ? 'Disponible' : 'Indisponible'}`}
                        disabled={isBusy}
                        onClick={() => void handleToggleServiceAvailability(item.key)}
                        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-slate-900/20 cursor-pointer disabled:opacity-60 ${
                          item.available ? 'bg-emerald-600' : 'bg-rose-600'
                        }`}
                      >
                        <span
                          className={`inline-flex h-6 w-6 transform items-center justify-center rounded-full bg-white shadow-sm transition-transform ${
                            item.available ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        >
                          {isBusy && <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" />}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="pt-1 space-y-2">
                <label
                  htmlFor="admin-maintenance-message"
                  className="block text-xs font-bold text-slate-700"
                >
                  Message affiché aux clients lorsqu’un service est désactivé (maintenance_message)
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="admin-maintenance-message"
                    type="text"
                    maxLength={280}
                    value={maintenanceMessageDraft}
                    onChange={(e) => setMaintenanceMessageDraft(e.target.value)}
                    placeholder={DEFAULT_MAINTENANCE_MESSAGE}
                    className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                  <button
                    type="button"
                    disabled={togglingAvailabilityKey === 'message'}
                    onClick={() => void handleSaveMaintenanceMessage()}
                    className="min-h-[44px] px-4 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {togglingAvailabilityKey === 'message' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Save className="w-3.5 h-3.5 text-slate-600" />
                    )}
                    <span>Enregistrer le message</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {([
                {
                  key: 'car_wash' as PricingFormKey,
                  title: 'Lavage Auto Standard',
                  roleBadge: 'Prestataire : Opérateur (operator)',
                  icon: Car,
                  accentClass: 'bg-sky-100 text-sky-700',
                  borderClass: 'border-slate-200'
                },
                {
                  key: 'car_wash_urgent' as PricingFormKey,
                  title: '⚡ Lavage Urgent',
                  roleBadge: `Option prioritaire · Répartition ${formatFCFA(pricingForm.car_wash_urgent.providerShare)} / ${formatFCFA(pricingForm.car_wash_urgent.commissionAmount)}`,
                  icon: Zap,
                  accentClass: 'bg-amber-100 text-amber-700',
                  borderClass: 'border-amber-300 ring-1 ring-amber-200/60'
                },
                {
                  key: 'home_cleaning' as PricingFormKey,
                  title: 'Nettoyage Maison',
                  roleBadge: 'Prestataire : Agent d’Entretien (cleaner)',
                  icon: Sparkles,
                  accentClass: 'bg-emerald-100 text-emerald-700',
                  borderClass: 'border-slate-200'
                }
              ]).map((service) => {
                const entry = pricingForm[service.key];
                const draft = pricingDrafts[service.key];
                const Icon = service.icon;
                const invalidBalance =
                  entry.clientPrice < 100 ||
                  entry.providerShare < 0 ||
                  entry.commissionAmount < 0 ||
                  entry.providerShare + entry.commissionAmount !== entry.clientPrice;

                return (
                  <div
                    key={service.key}
                    className={`rounded-3xl bg-white border ${service.borderClass} p-6 shadow-xs space-y-5`}
                  >
                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-3">
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${service.accentClass}`}>
                          <Icon className="w-5 h-5" />
                        </div>
                        <div>
                          <h3 className="text-base font-extrabold text-slate-900">{service.title}</h3>
                          <p className="text-xs text-slate-500">{service.roleBadge}</p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-extrabold text-slate-900">
                        {formatFCFA(entry.clientPrice)}
                      </span>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Prix total payé par le client (FCFA)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={100}
                          step={50}
                          required
                          value={draft.clientPrice}
                          onChange={(e) =>
                            handleUpdatePricingField(service.key, 'clientPrice', e.target.value)
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Part reversée au prestataire (FCFA)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={50}
                          required
                          value={draft.providerShare}
                          onChange={(e) =>
                            handleUpdatePricingField(service.key, 'providerShare', e.target.value)
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Marge Dokya / Commission (FCFA)
                        </label>
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          step={50}
                          required
                          value={draft.commissionAmount}
                          onChange={(e) =>
                            handleUpdatePricingField(service.key, 'commissionAmount', e.target.value)
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          Équilibre : Part Prestataire ({formatFCFA(entry.providerShare)}) + Marge Dokya (
                          {formatFCFA(entry.commissionAmount)}) = Total Client ({formatFCFA(entry.clientPrice)}).
                        </p>
                      </div>

                      {invalidBalance && (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                          Équilibre invalide : Part Prestataire ({formatFCFA(entry.providerShare)}) + Marge Dokya (
                          {formatFCFA(entry.commissionAmount)}) doit égaler le Total Client ({formatFCFA(entry.clientPrice)}, min. 100 FCFA).
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-slate-600">
                Les commandes déjà réglées en ligne conservent leur montant de séquestre ; les demandes « Commander & payer en direct » non encore payées sont synchronisées automatiquement.
              </p>
              <button
                type="submit"
                disabled={savingPricing}
                className="min-h-[48px] px-6 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                {savingPricing ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 text-emerald-400" />
                )}
                <span>Enregistrer les nouveaux tarifs</span>
              </button>
            </div>
          </form>
        )}
        </main>
      </div>

      {/* ANDROID MATERIAL 3 BOTTOM NAVIGATION BAR (< 768px) */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 pb-safe shadow-[0_-4px_20px_rgba(15,23,42,0.06)]">
        <div className="grid grid-cols-5 h-[68px]">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer android-press ${
                  active ? 'text-[#0052D4]' : 'text-slate-500'
                }`}
              >
                <div
                  className={`relative px-3 py-1 rounded-full transition-colors ${
                    active ? 'bg-[#0052D4]/12' : 'bg-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 rounded-full bg-orange-500 text-white text-[9px] font-mono font-bold flex items-center justify-center">
                      {tab.badge > 99 ? '99+' : tab.badge}
                    </span>
                  )}
                </div>
                <span className="truncate max-w-[68px]">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Manual Balance Adjustment Modal (Android Bottom Sheet on mobile) */}
      {adjustModalUser && (
        <div
          onClick={() => setAdjustModalUser(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 pb-safe sm:pb-6 space-y-5 animate-sheetUp max-h-[92dvh] overflow-y-auto"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">Ajuster le solde Wallet</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {adjustModalUser.displayName} · Actuel :{' '}
                  <span className="font-mono font-bold text-slate-900">
                    {formatFCFA(adjustModalUser.walletBalance)}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAdjustModalUser(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustBalanceSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setAdjustType('credit')}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                    adjustType === 'credit'
                      ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  + Créditer
                </button>
                <button
                  type="button"
                  onClick={() => setAdjustType('debit')}
                  className={`min-h-[44px] rounded-xl border text-xs font-bold cursor-pointer ${
                    adjustType === 'debit'
                      ? 'border-rose-600 bg-rose-50 text-rose-800'
                      : 'border-slate-200 text-slate-600'
                  }`}
                >
                  - Débiter
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Montant (FCFA)</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={adjustAmount}
                  onChange={(e) => setAdjustAmount(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">Motif de l’ajustement</label>
                <input
                  type="text"
                  required
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="Ex: Bonus performance ou régularisation litige"
                  className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                />
              </div>

              <button
                type="submit"
                disabled={adjustingBalance}
                className="w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                {adjustingBalance ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>Confirmer l’ajustement</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Confirmation / Dispute / Delete Modal (Android Bottom Sheet on mobile) */}
      {confirmAction && (
        <div
          onClick={() => setConfirmAction(null)}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-white border border-slate-200 shadow-2xl p-6 pb-safe sm:pb-6 space-y-4 animate-sheetUp max-h-[92dvh] overflow-y-auto"
          >
            <div className="sm:hidden w-10 h-1 rounded-full bg-slate-300 mx-auto -mt-1 mb-1" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">{confirmAction.title}</h3>
                <p className="text-sm text-slate-600 mt-1">{confirmAction.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConfirmActionSubmit} className="space-y-4">
              {(confirmAction.type === 'cancel_refund' || confirmAction.type === 'reject_withdrawal') && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Motif (enregistré dans l’historique)
                  </label>
                  <input
                    type="text"
                    value={confirmAction.reason}
                    onChange={(e) =>
                      setConfirmAction((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                    }
                    className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setConfirmAction(null)}
                  className="min-h-[44px] px-4 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={busyId === `confirm-${confirmAction.targetId}`}
                  className={`min-h-[44px] px-5 rounded-xl text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer ${
                    confirmAction.type === 'force_validate'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  }`}
                >
                  {busyId === `confirm-${confirmAction.targetId}` ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : null}
                  <span>Confirmer</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
