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
  Save
} from 'lucide-react';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_PRICING_CONFIG,
  DynamicPricingConfig,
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
  adminCancelAndRefundOrder,
  adminDeleteUserAccount,
  adminForceValidateOrder,
  adminMarkWithdrawalPaid,
  adminRejectWithdrawalAndRefund,
  adminToggleProviderApproval,
  adminToggleProviderSuspension,
  adminUpdatePricingConfig,
  adminUpdateServiceAvailability,
  ensureDefaultPricingConfig,
  subscribeToAllOrders,
  subscribeToAllUsers,
  subscribeToAllWithdrawals,
  subscribeToPlatformRevenues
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
  paid_pending_dispatch: {
    label: 'Payée · En séquestre',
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

  const [userFilter, setUserFilter] = useState<UserRoleFilter>('all');
  const [userSearch, setUserSearch] = useState('');
  const [withdrawalFilter, setWithdrawalFilter] = useState<'all' | 'pending' | 'paid' | 'rejected'>('all');
  const [orderFilter, setOrderFilter] = useState<OrderTabFilter>('all');

  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { pricing: livePricing, catalog: dynamicCatalog } = useDynamicPricing();
  const [pricingForm, setPricingForm] = useState<Pick<DynamicPricingConfig, 'car_wash' | 'home_cleaning'>>({
    car_wash: { ...DEFAULT_PRICING_CONFIG.car_wash },
    home_cleaning: { ...DEFAULT_PRICING_CONFIG.home_cleaning }
  });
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

  useEffect(() => {
    setPricingForm({
      car_wash: { ...livePricing.car_wash },
      home_cleaning: { ...livePricing.home_cleaning }
    });
  }, [
    livePricing.car_wash.clientPrice,
    livePricing.car_wash.providerShare,
    livePricing.car_wash.commissionAmount,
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
    return () => {
      unsubUsers();
      unsubOrders();
      unsubWithdrawals();
      unsubRevenues();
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

  const stats = useMemo(() => {
    const validOrders = orders.filter((o) => o.status !== 'cancelled_refunded' && o.hasPaidOnline !== false);
    const totalCollectedClients = validOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

    const escrowOrders = orders.filter(
      (o) =>
        o.hasPaidOnline !== false &&
        (o.status === 'paid_pending_dispatch' || o.status === 'accepted' || o.status === 'in_progress')
    );
    const escrowAmount = escrowOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0);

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

    const carWashOrders = validOrders.filter((o) => o.serviceType === 'car_wash');
    const homeCleaningOrders = validOrders.filter((o) => o.serviceType === 'home_cleaning');
    const disputesCount = orders.filter(
      (o) => o.status === 'cancelled_refunded' || o.hasPaidOnline === false || Boolean(o.refundReason)
    ).length;

    return {
      totalCollectedClients,
      escrowAmount,
      escrowCount: escrowOrders.length,
      netDokyaRevenue,
      completedCount: orders.filter((o) => o.status === 'completed').length,
      paidWithdrawalsCount: paidWithdrawals.length,
      paidWithdrawalsAmount,
      pendingWithdrawalsCount: pendingWithdrawals.length,
      pendingWithdrawalsAmount,
      totalProviderWallets,
      onlineProvidersCount: providers.filter((p) => p.isOnline && !p.isSuspended).length,
      carWashCount: carWashOrders.length,
      carWashVolume: carWashOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0),
      homeCleaningCount: homeCleaningOrders.length,
      homeCleaningVolume: homeCleaningOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0),
      disputesCount
    };
  }, [orders, revenues, withdrawals, providers]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      if (userFilter !== 'all' && u.role !== userFilter) return false;
      if (userSearch.trim()) {
        const q = userSearch.toLowerCase();
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.phone.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [users, userFilter, userSearch]);

  const filteredWithdrawals = useMemo(() => {
    if (withdrawalFilter === 'all') return withdrawals;
    return withdrawals.filter((w) => w.status === withdrawalFilter);
  }, [withdrawals, withdrawalFilter]);

  const filteredOrders = useMemo(() => {
    if (orderFilter === 'all') return orders;
    if (orderFilter === 'pending') {
      return orders.filter((o) => o.status === 'paid_pending_dispatch');
    }
    if (orderFilter === 'in_progress') {
      return orders.filter(
        (o) => o.status === 'accepted' || o.status === 'arrived' || o.status === 'in_progress'
      );
    }
    if (orderFilter === 'completed') {
      return orders.filter((o) => o.status === 'completed');
    }
    return orders.filter(
      (o) => o.status === 'cancelled_refunded' || o.hasPaidOnline === false || Boolean(o.refundReason)
    );
  }, [orders, orderFilter]);

  const notify = (type: 'success' | 'error', text: string) => {
    setFeedback({ type, text });
  };

  const handleToggleApprove = async (provider: HomeUserAccount) => {
    setBusyId(`approve-${provider.uid}`);
    try {
      await adminToggleProviderApproval(provider.uid, !provider.isApproved);
      notify(
        'success',
        !provider.isApproved
          ? `${provider.displayName} est maintenant approuvé.`
          : `Approbation retirée pour ${provider.displayName}.`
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
    serviceKey: HomeServiceType,
    field: keyof ServicePricingEntry,
    rawValue: string
  ) => {
    const parsed = Math.max(0, Math.round(Number(rawValue) || 0));
    setPricingForm((prev) => {
      const current = prev[serviceKey];
      let next: ServicePricingEntry = { ...current };
      if (field === 'clientPrice') {
        next.clientPrice = parsed;
        next.commissionAmount = Math.max(0, parsed - current.providerShare);
      } else if (field === 'providerShare') {
        next.providerShare = parsed;
        next.commissionAmount = Math.max(0, current.clientPrice - parsed);
      } else if (field === 'commissionAmount') {
        next.commissionAmount = parsed;
        next.clientPrice = current.providerShare + parsed;
      }
      return {
        ...prev,
        [serviceKey]: next
      };
    });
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
    { id: 'users', label: 'Contrôle Utilisateurs', mobileLabel: 'Comptes', badge: users.length, icon: Users },
    {
      id: 'orders',
      label: 'Commandes & Litiges',
      mobileLabel: 'Missions',
      badge: stats.escrowCount > 0 ? stats.escrowCount : undefined,
      icon: ClipboardList
    },
    { id: 'pricing', label: 'Tarifs & Commissions', mobileLabel: 'Tarifs', icon: Tag }
  ];

  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900 pb-24 md:pb-16">
      {/* Admin Top Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-emerald-400" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-extrabold text-slate-900 truncate">Dokya · Admin</p>
                <p className="text-[11px] sm:text-xs text-slate-500 font-medium truncate">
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
            <span className="hidden md:inline text-xs font-semibold text-slate-400 mr-1 shrink-0">
              Aperçu espace :
            </span>
            <button
              type="button"
              onClick={() => onPreviewRole('client')}
              className="shrink-0 min-h-[36px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer android-press"
            >
              Client
            </button>
            <button
              type="button"
              onClick={() => onPreviewRole('operator')}
              className="shrink-0 min-h-[36px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer android-press"
            >
              Opérateur Auto
            </button>
            <button
              type="button"
              onClick={() => onPreviewRole('cleaner')}
              className="shrink-0 min-h-[36px] sm:min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer android-press"
            >
              Agent Entretien
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="hidden sm:inline-flex min-h-[40px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>Déconnexion</span>
            </button>
          </div>
        </div>

        {/* Desktop Navigation Tabs (>= 768px) */}
        <div className="hidden md:flex max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 border-t border-slate-100 items-center gap-1 overflow-x-auto no-scrollbar">
          {navTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[48px] px-4 inline-flex items-center gap-2 text-sm font-bold border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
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
            {/* Primary Financial KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-bold uppercase tracking-wider">Total encaissé clients</span>
                  <Wallet className="w-4 h-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                  {formatFCFA(stats.totalCollectedClients)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {orders.filter((o) => o.status !== 'cancelled_refunded').length} commandes payées en ligne
                </p>
              </div>

              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-amber-700">
                  <span className="text-xs font-bold uppercase tracking-wider">Montant en séquestre</span>
                  <Lock className="w-4 h-4 text-amber-600" />
                </div>
                <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                  {formatFCFA(stats.escrowAmount)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats.escrowCount} mission{stats.escrowCount > 1 ? 's' : ''} payée{stats.escrowCount > 1 ? 's' : ''} en cours
                </p>
              </div>

              <div className="rounded-3xl bg-slate-900 text-white p-5 shadow-xs">
                <div className="flex items-center justify-between text-emerald-300">
                  <span className="text-xs font-bold uppercase tracking-wider">Revenus nets Dokya</span>
                  <TrendingUp className="w-4 h-4 text-emerald-400" />
                </div>
                <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-white font-mono tabular-nums">
                  {formatFCFA(stats.netDokyaRevenue)}
                </p>
                <p className="mt-1.5 text-xs text-slate-300">
                  Commissions validées ({stats.completedCount} missions ·{' '}
                  {formatFCFA(dynamicCatalog.car_wash.commissionAmount)} /{' '}
                  {formatFCFA(dynamicCatalog.home_cleaning.commissionAmount)})
                </p>
              </div>

              <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs">
                <div className="flex items-center justify-between text-slate-500">
                  <span className="text-xs font-bold uppercase tracking-wider">Retraits versés</span>
                  <ArrowDownToLine className="w-4 h-4 text-slate-400" />
                </div>
                <p className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                  {formatFCFA(stats.paidWithdrawalsAmount)}
                </p>
                <p className="mt-1.5 text-xs text-slate-500">
                  {stats.paidWithdrawalsCount} payé{stats.paidWithdrawalsCount > 1 ? 's' : ''} · En attente :{' '}
                  <span className="font-mono font-semibold text-amber-700">
                    {formatFCFA(stats.pendingWithdrawalsAmount)}
                  </span>
                </p>
              </div>
            </div>

            {/* Service Breakdown + Recent Commissions Ledger */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5 rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Répartition par service</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Tarifs dynamiques et commissions en vigueur
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('pricing')}
                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 hover:bg-slate-100 text-xs font-bold text-slate-700 cursor-pointer"
                  >
                    Modifier tarifs
                  </button>
                </div>

                <div className="space-y-4">
                  <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-sky-100 text-sky-700 flex items-center justify-center">
                          <Car className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{dynamicCatalog.car_wash.name}</p>
                          <p className="text-xs text-slate-500">
                            {stats.carWashCount} commande{stats.carWashCount > 1 ? 's' : ''} · Commission{' '}
                            {formatFCFA(dynamicCatalog.car_wash.commissionAmount)}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900">
                        {formatFCFA(stats.carWashVolume)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 bg-slate-50/70">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                          <Sparkles className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-slate-900">{dynamicCatalog.home_cleaning.name}</p>
                          <p className="text-xs text-slate-500">
                            {stats.homeCleaningCount} commande{stats.homeCleaningCount > 1 ? 's' : ''} · Commission{' '}
                            {formatFCFA(dynamicCatalog.home_cleaning.commissionAmount)}
                          </p>
                        </div>
                      </div>
                      <p className="text-sm font-extrabold font-mono tabular-nums text-slate-900">
                        {formatFCFA(stats.homeCleaningVolume)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 p-4 flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Prestataires & Comptes actifs
                      </p>
                      <p className="text-sm font-semibold text-slate-900 mt-0.5">
                        {stats.onlineProvidersCount} en ligne · {users.length} comptes · Wallets :{' '}
                        <span className="font-mono font-bold">{formatFCFA(stats.totalProviderWallets)}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('users')}
                      className="min-h-[40px] px-3.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      Gérer
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-3xl bg-white border border-slate-200 p-6 shadow-xs">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">Journal des commissions Dokya</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Généré automatiquement à chaque clôture de mission payée ou validation admin
                    </p>
                  </div>
                </div>

                {revenues.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
                    Aucune commission enregistrée pour le moment.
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
                {filteredWithdrawals.map((w) => (
                  <div
                    key={w.id}
                    className="p-4 sm:p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-slate-500">{w.id}</span>
                        <span className="font-bold text-slate-900">{w.providerName}</span>
                        <span className="text-xs font-semibold text-slate-500">
                          · {w.providerRole === 'operator' ? 'Opérateur Lavage Auto (operator)' : "Agent d'Entretien (cleaner)"}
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

                    <div className="flex flex-wrap items-center gap-3">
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
                            className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            {busyId === `w-pay-${w.id}` ? (
                              <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                              <Check className="w-4 h-4" />
                            )}
                            <span>Valider & Marquer Payé</span>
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
                            className="min-h-[44px] px-4 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span>Rejeter & Rembourser le Wallet</span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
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
                  Contrôle des Utilisateurs ({filteredUsers.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Gérez les Clients, Opérateurs Lavage et Agents d’Entretien : certification, suspension, solde Wallet et suppression.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Rechercher nom, tél, email..."
                    className="h-11 pl-9 pr-3.5 rounded-xl border border-slate-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                  />
                </div>
                <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50">
                  {[
                    { id: 'all', label: 'Tout' },
                    { id: 'client', label: 'Clients' },
                    { id: 'operator', label: 'Opérateurs Lavage' },
                    { id: 'cleaner', label: "Agents d'Entretien" }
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
                  const roleLabel =
                    user.role === 'operator'
                      ? 'Opérateur Lavage Auto'
                      : user.role === 'cleaner'
                        ? "Agent d'Entretien"
                        : 'Client';
                  const mStats = userMissionStats[user.uid] || { missionsCount: 0, ratingSum: 0, ratingCount: 0 };
                  const avgRating =
                    mStats.ratingCount > 0 ? (mStats.ratingSum / mStats.ratingCount).toFixed(1) : null;

                  return (
                    <div
                      key={user.uid}
                      className="p-4 sm:p-5 bg-white flex flex-col xl:flex-row xl:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{user.displayName}</span>
                          <span className="text-xs font-semibold text-slate-500">· {roleLabel}</span>
                          {isProvider && user.isOnline && !user.isSuspended && (
                            <span className="text-xs font-bold text-emerald-700 inline-flex items-center gap-1">
                              · <span className="w-2 h-2 rounded-full bg-emerald-500" /> En ligne
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-500">
                          Tél : <span className="font-mono font-semibold text-slate-700">{user.phone || 'Non renseigné'}</span>
                          {!isPhoneAuthEmail(user.email) && user.email ? ` · ${user.email}` : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 text-amber-500" />
                            <span>Note : {avgRating ? `${avgRating} / 5` : '—'}</span>
                          </span>
                          <span>·</span>
                          <span>
                            Missions : <strong className="text-slate-900">{mStats.missionsCount}</strong>
                          </span>
                          <span>·</span>
                          {isProvider && (
                            <>
                              <span className={user.isApproved ? 'text-emerald-700' : 'text-amber-700'}>
                                {user.isApproved ? 'Certifié' : 'Non certifié'}
                              </span>
                              <span>·</span>
                            </>
                          )}
                          <span className={user.isSuspended ? 'text-rose-700 font-bold' : 'text-emerald-700 font-semibold'}>
                            {user.isSuspended ? 'Suspendu' : 'Actif'}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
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
                            disabled={busyId === `approve-${user.uid}`}
                            onClick={() => handleToggleApprove(user)}
                            className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                              user.isApproved
                                ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                                : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            }`}
                          >
                            {busyId === `approve-${user.uid}` ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <BadgeCheck className="w-3.5 h-3.5" />
                            )}
                            <span>{user.isApproved ? 'Certifié ✓' : 'Approuver / Certifier'}</span>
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
                          className="min-h-[40px] px-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          <span>Ajuster le solde</span>
                        </button>

                        <button
                          type="button"
                          disabled={busyId === `suspend-${user.uid}`}
                          onClick={() => handleToggleSuspend(user)}
                          className={`min-h-[40px] px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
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
                          className="min-h-[40px] px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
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

        {/* TAB 4: ORDERS & DISPUTES SUPERVISION */}
        {activeTab === 'orders' && (
          <div className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Supervision des Commandes & Litiges ({filteredOrders.length})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Suivez le déroulement et la durée des interventions en direct, débloquez ou annulez une mission en urgence.
                </p>
              </div>

              <div className="inline-flex flex-wrap rounded-xl border border-slate-200 p-1 bg-slate-50">
                {[
                  { id: 'all', label: 'Toutes' },
                  { id: 'pending', label: 'En attente' },
                  { id: 'in_progress', label: 'En cours' },
                  { id: 'completed', label: 'Terminées' },
                  { id: 'disputes', label: `Litiges${stats.disputesCount > 0 ? ` (${stats.disputesCount})` : ''}` }
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setOrderFilter(f.id as OrderTabFilter)}
                    className={`min-h-[36px] px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      orderFilter === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-sm text-slate-500">
                Aucune commande correspondante.
              </div>
            ) : (
              <div className="space-y-3">
                {filteredOrders.map((order) => {
                  const statusMeta = STATUS_LABELS[order.status];
                  const isFinalized = order.status === 'completed' || order.status === 'cancelled_refunded';

                  return (
                    <div
                      key={order.id}
                      className="rounded-2xl border border-slate-200 p-4 sm:p-5 bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs text-slate-500">{order.id}</span>
                          <span className="font-bold text-slate-900">{order.serviceName}</span>
                          <span className={`text-xs font-bold ${statusMeta.colorClass}`}>
                            · {statusMeta.label}
                          </span>
                          <span
                            className={`text-xs font-bold ${
                              order.hasPaidOnline !== false ? 'text-emerald-700' : 'text-orange-600'
                            }`}
                          >
                            · {order.hasPaidOnline !== false ? 'Séquestre OK' : 'Paiement en attente'}
                          </span>
                        </div>
                        <p className="text-sm text-slate-700">
                          Client : <span className="font-semibold text-slate-900">{order.clientName}</span> ({order.clientPhone}) · Quartier :{' '}
                          <span className="font-semibold">{order.neighborhood}</span> — {order.address}
                        </p>
                        <p className="text-xs text-slate-500">
                          Prestataire :{' '}
                          <span className="font-semibold text-slate-700">
                            {order.providerName ? `${order.providerName} (${order.providerPhone || 'N/A'})` : 'En attente de prise en charge'}
                          </span>
                          {' · '}
                          Paiement : {order.paymentMethod} ({order.paymentRef})
                          {typeof order.durationSeconds === 'number' && order.durationSeconds > 0 && (
                            <span className="inline-flex items-center gap-1 ml-2 font-mono font-bold text-slate-700">
                              <Timer className="w-3 h-3 text-[#0052D4]" />
                              {formatDurationHMS(order.durationSeconds)}
                            </span>
                          )}
                        </p>
                        {order.refundReason && (
                          <p className="text-xs text-rose-700 font-medium">Motif litige : {order.refundReason}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5">
                        <div className="mr-2 text-left lg:text-right">
                          <p className="text-base font-extrabold font-mono tabular-nums text-slate-900">
                            {formatFCFA(order.totalAmount)}
                          </p>
                          <p className="text-[11px] font-mono text-slate-500">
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
                              className="min-h-[42px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Forcer la validation & Payer le prestataire</span>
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
                              className="min-h-[42px] px-3.5 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Annuler la mission & Rembourser le client</span>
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

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {([
                {
                  key: 'car_wash' as HomeServiceType,
                  title: 'Lavage Auto Mobile',
                  roleBadge: 'Prestataire : Opérateur (operator)',
                  icon: Car,
                  accentClass: 'bg-sky-100 text-sky-700'
                },
                {
                  key: 'home_cleaning' as HomeServiceType,
                  title: 'Nettoyage Maison',
                  roleBadge: 'Prestataire : Agent d’Entretien (cleaner)',
                  icon: Sparkles,
                  accentClass: 'bg-emerald-100 text-emerald-700'
                }
              ]).map((service) => {
                const entry = pricingForm[service.key];
                const Icon = service.icon;
                const invalidBalance =
                  entry.clientPrice < 100 ||
                  entry.providerShare < 0 ||
                  entry.commissionAmount < 0 ||
                  entry.providerShare + entry.commissionAmount !== entry.clientPrice;

                return (
                  <div
                    key={service.key}
                    className="rounded-3xl bg-white border border-slate-200 p-6 shadow-xs space-y-5"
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
                          min={100}
                          step={50}
                          required
                          value={entry.clientPrice}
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
                          min={0}
                          step={50}
                          required
                          value={entry.providerShare}
                          onChange={(e) =>
                            handleUpdatePricingField(service.key, 'providerShare', e.target.value)
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 text-sm font-mono font-bold text-emerald-700 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5">
                          Commission Dokya (FCFA) — calculée automatiquement ou modifiable
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={50}
                          required
                          value={entry.commissionAmount}
                          onChange={(e) =>
                            handleUpdatePricingField(service.key, 'commissionAmount', e.target.value)
                          }
                          className="w-full h-11 px-3.5 rounded-xl border border-slate-300 bg-slate-50 text-sm font-mono font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15"
                        />
                        <p className="mt-1.5 text-[11px] text-slate-500">
                          Équilibre : Part Prestataire ({formatFCFA(entry.providerShare)}) + Commission Dokya (
                          {formatFCFA(entry.commissionAmount)}) = Total Client ({formatFCFA(entry.clientPrice)}).
                        </p>
                      </div>

                      {invalidBalance && (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-semibold text-rose-700">
                          La part prestataire ne peut pas dépasser le prix total client (minimum 100 FCFA).
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="rounded-3xl bg-white border border-slate-200 p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-xs text-slate-600">
                Les commandes déjà en cours conservent leur tarif initial afin de préserver la cohérence du séquestre.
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
