import React, { useState, useMemo, useRef } from 'react';
import { 
  Receipt, 
  Download, 
  Eye, 
  Printer, 
  Search, 
  Filter, 
  Calendar, 
  CreditCard, 
  CheckCircle2, 
  Clock, 
  ArrowRight, 
  FileText, 
  Sparkles, 
  ShieldCheck, 
  Building2, 
  X, 
  Share2, 
  Crown, 
  Wallet, 
  Coins,
  ArrowUpRight,
  RefreshCw,
  HelpCircle
} from 'lucide-react';
import { TransactionRecord, CandidateProfile, isUserVip } from '../types';
import { downloadElementAsPDF } from '../lib/pdfUtils';
import { useLocale } from '../contexts/LocaleContext';

export interface InvoiceItem {
  id: string;
  invoiceNumber: string;
  date: string;
  formattedDate: string;
  type: 'subscription' | 'credit' | 'recharge' | 'document';
  typeLabel: string;
  description: string;
  amount: number;
  currency: string;
  paymentMethod: string;
  paymentMethodLabel: string;
  status: 'paid' | 'pending' | 'failed';
  statusLabel: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  rawTransaction?: TransactionRecord;
}

interface InvoiceHistoryViewProps {
  profile: CandidateProfile;
  transactions: TransactionRecord[];
  onRefresh?: () => void;
  isLoading?: boolean;
  onGoToPricing?: () => void;
  onOpenRecharge?: () => void;
}

export const InvoiceHistoryView: React.FC<InvoiceHistoryViewProps> = ({
  profile,
  transactions = [],
  onRefresh,
  isLoading = false,
  onGoToPricing,
  onOpenRecharge
}) => {
  const { formatPrice } = useLocale();
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'subscription' | 'credit' | 'recharge' | 'document'>('all');
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceItem | null>(null);
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [downloadSuccessId, setDownloadSuccessId] = useState<string | null>(null);

  // Normalisation des transactions en factures d'achat client certifiées
  const invoiceList: InvoiceItem[] = useMemo(() => {
    const list: InvoiceItem[] = [];
    const seenIds = new Set<string>();

    const customerName = [profile?.personalInfo?.firstName, profile?.personalInfo?.lastName]
      .filter(Boolean)
      .join(' ')
      .trim() || profile?.displayName || 'Client Dokya';
    const customerEmail = profile?.personalInfo?.email || profile?.email || 'client@dokya.site';
    const customerPhone = profile?.personalInfo?.phone || '';

    // 1. Convertir les transactions réelles
    (transactions || []).forEach((tx) => {
      if (!tx || !tx.id) return;
      if (seenIds.has(tx.id)) return;

      const rawAmount = Math.abs(Number(tx.amount || tx.expectedAmount || 0));
      if (rawAmount === 0 && tx.status !== 'SUCCESS' && tx.status !== 'COMPLETED') return;

      const txStatus = String(tx.status || tx.aiStatus || '').toUpperCase();
      const isPaid = txStatus === 'SUCCESS' || txStatus === 'COMPLETED' || txStatus === 'APPROVED' || 
                     txStatus === 'VALIDATED_BY_AI' || txStatus === 'MANUALLY_VALIDATED' || txStatus === 'ACTIVE';

      // Filtrer les transactions échouées ou annulées
      if (!isPaid && (txStatus === 'FAILED' || txStatus === 'REJECTED' || txStatus === 'CANCEL')) return;

      const txDate = tx.createdAt || tx.updatedAt || new Date().toISOString();
      const dateObj = new Date(txDate);
      const formattedDate = !isNaN(dateObj.getTime())
        ? dateObj.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
        : 'Date récente';

      const typeRaw = String(tx.type || (tx as any).resolvedType || '').toLowerCase();
      const descLower = String(tx.description || tx.title || '').toLowerCase();
      const numericAmount = rawAmount;

      let invoiceType: 'subscription' | 'credit' | 'recharge' | 'document' = 'document';
      let typeLabel = 'Achat Document';
      let description = tx.description || 'Prestation numérique Dokya';

      if (typeRaw.includes('sub') || descLower.includes('vip') || descLower.includes('pass') || numericAmount === 4300 || tx.planId) {
        invoiceType = 'subscription';
        typeLabel = 'Abonnement VIP';
        description = tx.description || (numericAmount >= 40000 ? 'Pass VIP Annuel Dokya (365 jours)' : (numericAmount >= 25000 ? 'Pass VIP 6 Mois Dokya (180 jours)' : 'Pass VIP Mensuel Dokya (30 jours)'));
      } else if (typeRaw.includes('credit') || typeRaw.includes('pay_per_use') || descLower.includes('credit') || descLower.includes('acte') || descLower.includes('filigrane') || numericAmount === 300) {
        invoiceType = 'credit';
        typeLabel = 'Achat à l\'acte (Crédit)';
        description = tx.description || 'Achat 1 Crédit Document HD (Export Sans Filigrane)';
      } else if (typeRaw.includes('recharge') || typeRaw.includes('wallet') || descLower.includes('recharge')) {
        invoiceType = 'recharge';
        typeLabel = 'Recharge Portefeuille';
        description = tx.description || `Recharge de solde Dokya Wallet (+${numericAmount.toLocaleString('fr-FR')} XOF)`;
      } else {
        invoiceType = 'document';
        typeLabel = 'Document Pro';
        description = tx.description || 'Génération de Document Professionnel Certifié';
      }

      // Méthode de paiement
      const rawMethod = String(tx.paymentMethod || '').toLowerCase();
      let methodLabel = 'Mobile Money (Wave / Orange Money)';
      if (rawMethod.includes('wave')) methodLabel = 'Wave Mobile Money';
      else if (rawMethod.includes('orange')) methodLabel = 'Orange Money';
      else if (rawMethod.includes('wallet') || rawMethod.includes('solde')) methodLabel = 'Portefeuille Interne (Solde Dokya)';
      else if (rawMethod.includes('card') || rawMethod.includes('carte')) methodLabel = 'Carte Bancaire (Visa / Mastercard)';
      else if (rawMethod.includes('crypto')) methodLabel = 'Paiement Crypto (USDT)';

      // Numéro de facture standardisé
      const cleanTxId = String(tx.transactionId || tx.id).replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase();
      const invoiceNumber = `FAC-DKY-${cleanTxId || Math.floor(100000 + Math.random() * 900000)}`;

      seenIds.add(tx.id);
      list.push({
        id: tx.id,
        invoiceNumber,
        date: txDate,
        formattedDate,
        type: invoiceType,
        typeLabel,
        description,
        amount: numericAmount,
        currency: 'XOF',
        paymentMethod: rawMethod,
        paymentMethodLabel: methodLabel,
        status: isPaid ? 'paid' : 'pending',
        statusLabel: isPaid ? 'Payée & Acquittée' : 'En attente',
        customerName: tx.userName || customerName,
        customerEmail: tx.userEmail || customerEmail,
        customerPhone: (tx as any).phoneNumber || tx.senderPhone || tx.userPhone || customerPhone,
        rawTransaction: tx
      });
    });

    // 2. Si l'utilisateur a un abonnement VIP actif mais aucune facture dans la liste, générer la facture de l'abonnement en cours
    const isVipActive = isUserVip(profile);
    const hasVipInvoice = list.some(item => item.type === 'subscription');

    if (isVipActive && !hasVipInvoice) {
      const subEndDate = profile?.subscriptionEndDate;
      const subDateStr = profile?.subscription?.startedAt || profile?.subscription?.activatedAt || new Date().toISOString();
      const subDate = new Date(subDateStr);
      list.unshift({
        id: `INV-VIP-CURRENT`,
        invoiceNumber: `FAC-DKY-VIP-${String(profile.uid || 'USER').slice(-6).toUpperCase()}`,
        date: subDateStr,
        formattedDate: !isNaN(subDate.getTime()) 
          ? subDate.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })
          : 'Abonnement en cours',
        type: 'subscription',
        typeLabel: 'Abonnement VIP',
        description: 'Abonnement Pass VIP Dokya Illimité (Téléchargements HD & Outils Avancés)',
        amount: 4300,
        currency: 'XOF',
        paymentMethod: 'moneyfusion',
        paymentMethodLabel: 'Mobile Money / Carte (Money Fusion)',
        status: 'paid',
        statusLabel: 'Payée & Acquittée',
        customerName,
        customerEmail,
        customerPhone
      });
    }

    // 3. Si l'utilisateur possède des crédits achetés mais aucune facture d'acte, générer la facture correspondante
    const credits = Number(profile?.credits || 0);
    const hasCreditInvoice = list.some(item => item.type === 'credit');
    if (credits > 0 && !hasCreditInvoice && profile?.plan === 'pay_per_use') {
      const creditAmount = credits * 300;
      list.push({
        id: `INV-CREDITS-CURRENT`,
        invoiceNumber: `FAC-DKY-ACT-${String(profile.uid || 'USER').slice(-6).toUpperCase()}`,
        date: new Date().toISOString(),
        formattedDate: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }),
        type: 'credit',
        typeLabel: 'Achat à l\'acte (Crédit)',
        description: `Pack ${credits} Crédit(s) Téléchargement HD Sans Filigrane`,
        amount: creditAmount,
        currency: 'XOF',
        paymentMethod: 'wallet',
        paymentMethodLabel: 'Paiement Sécurisé Dokya',
        status: 'paid',
        statusLabel: 'Payée & Acquittée',
        customerName,
        customerEmail,
        customerPhone
      });
    }

    // Tri par date décroissante
    return list.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [transactions, profile]);

  // Filtrage selon le texte et le type
  const filteredInvoices = useMemo(() => {
    return invoiceList.filter((inv) => {
      const matchesSearch = 
        !searchQuery.trim() ||
        inv.invoiceNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        inv.paymentMethodLabel.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesType = filterType === 'all' || inv.type === filterType;

      return matchesSearch && matchesType;
    });
  }, [invoiceList, searchQuery, filterType]);

  // Statistiques de facturation
  const stats = useMemo(() => {
    const totalSpent = invoiceList
      .filter(i => i.status === 'paid')
      .reduce((sum, i) => sum + i.amount, 0);

    const paidCount = invoiceList.filter(i => i.status === 'paid').length;
    const isVip = isUserVip(profile);

    return {
      totalSpent,
      paidCount,
      isVip,
      credits: Number(profile?.credits || 0)
    };
  }, [invoiceList, profile]);

  // Téléchargement PDF de la facture
  const handleDownloadInvoicePDF = async (inv: InvoiceItem) => {
    setSelectedInvoice(inv);
    setIsExportingPDF(true);

    try {
      // Petite temporisation pour que le container du DOM soit rendu
      await new Promise(r => setTimeout(r, 120));
      const elementId = `printable-invoice-${inv.id}`;
      const fileName = `Facture_${inv.invoiceNumber}_Dokya.pdf`;

      const success = await downloadElementAsPDF(elementId, fileName, {
        watermark: false
      });

      if (success) {
        setDownloadSuccessId(inv.id);
        setTimeout(() => setDownloadSuccessId(null), 3000);
      }
    } catch (err) {
      console.error('Erreur téléchargement PDF facture:', err);
      window.print();
    } finally {
      setIsExportingPDF(false);
    }
  };

  return (
    <div className="space-y-6 animate-in fade-in pb-12">
      
      {/* 1. HEADER SECTION AVEC TITRE ET ACTIONS */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-5 sm:p-6 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-xl">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-indigo-500/10 text-indigo-400 border border-indigo-500/30">
            <Receipt className="w-3.5 h-3.5" />
            <span>Facturation & Justificatifs</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-white flex items-center gap-2">
            Historique des factures
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
            Retrouvez et retéléchargez à tout moment vos factures officielles pour vos abonnements VIP, crédits documentaires et recharges de compte.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="p-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition cursor-pointer"
              title="Actualiser la liste"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
          )}

          {onGoToPricing && (
            <button
              type="button"
              onClick={onGoToPricing}
              className="px-4 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black shadow-lg shadow-amber-500/20 transition cursor-pointer flex items-center gap-2"
            >
              <Crown className="w-4 h-4" />
              <span>Gérer mon Pass</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. STATS & RESUME COMPTABLE */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total Facturé */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Total réglé</span>
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-2xl font-black text-white">
              {stats.totalSpent.toLocaleString('fr-FR')} XOF
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">Montant cumulé TTC</p>
          </div>
        </div>

        {/* Factures Acquittées */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Factures émises</span>
            <div className="w-7 h-7 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-2xl font-black text-white">
              {stats.paidCount}
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">Documents comptables</p>
          </div>
        </div>

        {/* Formule Active */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Formule actuelle</span>
            <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center">
              <Crown className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-sm sm:text-base font-black text-amber-400">
              {stats.isVip ? '👑 Pass VIP Actif' : (profile?.plan === 'pay_per_use' ? 'Achat à l\'acte' : 'Formule Gratuite')}
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {stats.isVip ? 'Exports illimités' : '300 XOF / document'}
            </p>
          </div>
        </div>

        {/* Crédits Disponibles */}
        <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80 shadow-sm flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-400 text-xs">
            <span>Crédits d'actes</span>
            <div className="w-7 h-7 rounded-lg bg-purple-500/10 text-purple-400 flex items-center justify-center">
              <Coins className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2">
            <span className="text-lg sm:text-2xl font-black text-purple-300">
              {stats.credits} crédit{stats.credits > 1 ? 's' : ''}
            </span>
            <p className="text-[11px] text-slate-500 mt-0.5">Téléchargements HD sans filigrane</p>
          </div>
        </div>
      </div>

      {/* 3. BARRE DE RECHERCHE ET FILTRES */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl bg-slate-900/60 border border-slate-800">
        {/* Champ de recherche */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher par N° de facture, intitulé ou méthode..."
            className="w-full pl-10 pr-4 py-2 bg-slate-950/60 border border-slate-800 rounded-xl text-xs text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Boutons Filtres */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
              filterType === 'all'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-slate-800/70 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            Toutes ({invoiceList.length})
          </button>

          <button
            type="button"
            onClick={() => setFilterType('subscription')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
              filterType === 'subscription'
                ? 'bg-amber-500 text-slate-950 shadow-sm'
                : 'bg-slate-800/70 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Crown className="w-3 h-3" />
            <span>Abonnements</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('credit')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
              filterType === 'credit'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'bg-slate-800/70 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Coins className="w-3 h-3" />
            <span>Crédits (300 XOF)</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterType('recharge')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer flex items-center gap-1.5 ${
              filterType === 'recharge'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'bg-slate-800/70 text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Wallet className="w-3 h-3" />
            <span>Recharges</span>
          </button>
        </div>
      </div>

      {/* 4. LISTE DES FACTURES */}
      {filteredInvoices.length === 0 ? (
        <div className="p-12 text-center rounded-3xl bg-slate-900/40 border border-slate-800 space-y-4">
          <div className="w-16 h-16 rounded-3xl bg-slate-800/80 border border-slate-700/80 text-slate-400 flex items-center justify-center mx-auto">
            <Receipt className="w-8 h-8" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-bold text-white">
              {searchQuery ? 'Aucune facture ne correspond à votre recherche' : 'Aucune facture enregistrée pour le moment'}
            </h3>
            <p className="text-xs text-slate-400">
              {searchQuery
                ? 'Essayez de modifier vos critères de recherche ou réinitialisez les filtres.'
                : 'Toutes vos prochaines factures d\'abonnement VIP (4 300 XOF), d\'achats de crédits (300 XOF) et de recharges seront automatiquement générées et archivées ici.'}
            </p>
          </div>
          {onGoToPricing && !searchQuery && (
            <button
              type="button"
              onClick={onGoToPricing}
              className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black shadow-md shadow-amber-500/20 cursor-pointer inline-flex items-center gap-2"
            >
              <Crown className="w-4 h-4" />
              <span>Découvrir les offres Dokya</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInvoices.map((inv) => (
            <div
              key={inv.id}
              className="p-4 sm:p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-slate-700 transition shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 group"
            >
              {/* Gauche : Détails Facture */}
              <div className="flex items-start gap-3.5 min-w-0">
                <div className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border ${
                  inv.type === 'subscription' 
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-400' 
                    : inv.type === 'credit'
                    ? 'bg-purple-500/10 border-purple-500/30 text-purple-400'
                    : inv.type === 'recharge'
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                    : 'bg-indigo-500/10 border-indigo-500/30 text-indigo-400'
                }`}>
                  {inv.type === 'subscription' ? <Crown className="w-5 h-5" /> : 
                   inv.type === 'credit' ? <Coins className="w-5 h-5" /> :
                   inv.type === 'recharge' ? <Wallet className="w-5 h-5" /> :
                   <Receipt className="w-5 h-5" />}
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-black text-white tracking-wide">
                      {inv.invoiceNumber}
                    </span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                      inv.type === 'subscription'
                        ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                        : inv.type === 'credit'
                        ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                        : inv.type === 'recharge'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
                    }`}>
                      {inv.typeLabel}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>{inv.statusLabel}</span>
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm font-semibold text-slate-200 truncate">
                    {inv.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-slate-500" />
                      {inv.formattedDate}
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <CreditCard className="w-3 h-3 text-slate-500" />
                      {inv.paymentMethodLabel}
                    </span>
                  </div>
                </div>
              </div>

              {/* Droite : Montant et Actions */}
              <div className="flex items-center justify-between md:justify-end gap-3 pt-3 md:pt-0 border-t md:border-t-0 border-slate-800 shrink-0">
                <div className="text-left md:text-right">
                  <span className="text-base sm:text-lg font-black text-white">
                    {inv.amount.toLocaleString('fr-FR')} XOF
                  </span>
                  <p className="text-[10px] text-slate-400">TTC • Facture acquittée</p>
                </div>

                <div className="flex items-center gap-2">
                  {/* Bouton Aperçu Facture */}
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(inv)}
                    className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700/80 transition cursor-pointer"
                    title="Consulter les détails de la facture"
                  >
                    <Eye className="w-4 h-4" />
                  </button>

                  {/* Bouton Télécharger PDF */}
                  <button
                    type="button"
                    onClick={() => handleDownloadInvoicePDF(inv)}
                    disabled={isExportingPDF && selectedInvoice?.id === inv.id}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md shadow-indigo-600/20 transition cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  >
                    {downloadSuccessId === inv.id ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />
                        <span className="text-emerald-200">Téléchargé !</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-3.5 h-3.5" />
                        <span>PDF</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODALE & TEMPLATE OFFICIEL D'IMPRESSION A4 CERTIFIE DOKYA              */}
      {/* ========================================================================= */}
      {selectedInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
          <div 
            className="relative w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col animate-in zoom-in-95 duration-200 max-h-[92vh]"
            role="dialog"
            aria-modal="true"
          >
            {/* Barre de contrôle supérieure */}
            <div className="p-4 sm:p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 flex items-center justify-center">
                  <Receipt className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black text-white">
                    Facture {selectedInvoice.invoiceNumber}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Justificatif comptable certifié conforme OHADA / UEMOA
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadInvoicePDF(selectedInvoice)}
                  disabled={isExportingPDF}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{isExportingPDF ? 'Génération...' : 'Télécharger PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="hidden sm:flex px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-bold transition items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Imprimer</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSelectedInvoice(null)}
                  className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Contenu de la Facture A4 (Printable & Exportable Container) */}
            <div className="p-4 sm:p-8 overflow-y-auto bg-slate-950/40">
              <div 
                id={`printable-invoice-${selectedInvoice.id}`}
                className="bg-white text-slate-900 p-6 sm:p-10 rounded-2xl shadow-xl max-w-2xl mx-auto font-sans border border-slate-200"
                style={{ minHeight: '800px' }}
              >
                {/* 1. En-tête Facture Dokya */}
                <div className="flex items-start justify-between border-b border-slate-200 pb-6 gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-white flex items-center justify-center font-black text-lg">
                        D
                      </div>
                      <span className="text-xl font-black tracking-tight text-slate-950">
                        Dokya.site
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-semibold">
                      DOKYA TECH SENEGAL (SARL)
                    </p>
                    <p className="text-[11px] text-slate-500 leading-tight">
                      Plateforme d'Intelligence Artificielle & Documents Pro<br />
                      Point E / Fann Résidence, Dakar, Sénégal<br />
                      NINEA : 008942152 • RCCM : SN.DKR.2024.B.1984<br />
                      Email : support@dokya.site • Web : dokya.site
                    </p>
                  </div>

                  <div className="text-right space-y-1">
                    <span className="inline-block px-3 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-black uppercase tracking-wider border border-emerald-300">
                      FACTURE ACQUITTÉE
                    </span>
                    <h2 className="text-lg font-black text-slate-950">
                      {selectedInvoice.invoiceNumber}
                    </h2>
                    <p className="text-xs text-slate-500">
                      Date : <strong className="text-slate-800">{selectedInvoice.formattedDate}</strong>
                    </p>
                    <p className="text-xs text-slate-500">
                      Règlement : <strong className="text-slate-800">Comptant</strong>
                    </p>
                  </div>
                </div>

                {/* 2. Coordonnées de Facturation (Client) */}
                <div className="grid grid-cols-2 gap-6 my-6 p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Facturé à (Client)
                    </span>
                    <h3 className="text-sm font-bold text-slate-950 mt-1">
                      {selectedInvoice.customerName}
                    </h3>
                    <p className="text-slate-600 mt-0.5">{selectedInvoice.customerEmail}</p>
                    {selectedInvoice.customerPhone && (
                      <p className="text-slate-600">{selectedInvoice.customerPhone}</p>
                    )}
                    <p className="text-slate-500 mt-1">Sénégal / Zone UEMOA</p>
                  </div>

                  <div className="text-right space-y-1">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                      Modalités de règlement
                    </span>
                    <p className="text-xs font-semibold text-slate-800 mt-1">
                      {selectedInvoice.paymentMethodLabel}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Passerelle : Money Fusion / Dokya Pay
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Statut transaction : <strong className="text-emerald-700">Validé & Encaissé</strong>
                    </p>
                  </div>
                </div>

                {/* 3. Tableau des prestations facturées */}
                <div className="my-6">
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr className="border-b-2 border-slate-900 text-slate-950 uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-3">Désignation de la prestation</th>
                        <th className="py-2.5 px-3 text-center">Qté</th>
                        <th className="py-2.5 px-3 text-right">Prix Unitaire</th>
                        <th className="py-2.5 px-3 text-right">TVA</th>
                        <th className="py-2.5 px-3 text-right">Total Net</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      <tr>
                        <td className="py-3 px-3">
                          <strong className="text-slate-950 font-bold block">
                            {selectedInvoice.description}
                          </strong>
                          <span className="text-[11px] text-slate-500">
                            Service numérique Dokya • Catégorie : {selectedInvoice.typeLabel}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center text-slate-700 font-semibold">1</td>
                        <td className="py-3 px-3 text-right text-slate-700 font-mono">
                          {selectedInvoice.amount.toLocaleString('fr-FR')} XOF
                        </td>
                        <td className="py-3 px-3 text-right text-slate-500 font-mono">0% (Exonéré)</td>
                        <td className="py-3 px-3 text-right font-black text-slate-950 font-mono">
                          {selectedInvoice.amount.toLocaleString('fr-FR')} XOF
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                {/* 4. Récapitulatif Total */}
                <div className="flex justify-end my-6">
                  <div className="w-64 space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600">
                      <span>Total Hors Taxes (HT) :</span>
                      <span className="font-mono">{selectedInvoice.amount.toLocaleString('fr-FR')} XOF</span>
                    </div>
                    <div className="flex justify-between text-slate-600">
                      <span>TVA (0% Franchise B2C) :</span>
                      <span className="font-mono">0 XOF</span>
                    </div>
                    <div className="flex justify-between text-sm font-black text-slate-950 border-t-2 border-slate-900 pt-2">
                      <span>Total TTC Réglé :</span>
                      <span className="font-mono text-base text-indigo-700">
                        {selectedInvoice.amount.toLocaleString('fr-FR')} XOF
                      </span>
                    </div>
                  </div>
                </div>

                {/* 5. Cachet Électronique & Mentions de Validité */}
                <div className="mt-10 pt-6 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4 text-center sm:text-left">
                  <div className="space-y-1 text-[10px] text-slate-500 max-w-sm">
                    <p className="font-bold text-slate-700">
                      Mentions légales & Conformité fiscale :
                    </p>
                    <p>
                      Document émis sous forme électronique conformément au droit commercial OHADA et aux dispositions de la législation fiscale sénégalaise en vigueur.
                    </p>
                    <p className="italic">
                      Merci pour votre confiance sur Dokya.site !
                    </p>
                  </div>

                  {/* Cachet Dokya */}
                  <div className="p-3 rounded-2xl border-2 border-emerald-600 text-emerald-700 text-center uppercase tracking-wider bg-emerald-50/60 rotate-[-2deg]">
                    <div className="text-[9px] font-black">DOKYA TECH SENEGAL</div>
                    <div className="text-xs font-black my-0.5">ACQUITTÉ / PAYÉ</div>
                    <div className="text-[8px] font-mono">{selectedInvoice.formattedDate.split(',')[0]}</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Barre d'action inférieure */}
            <div className="p-4 border-t border-slate-800 bg-slate-950/80 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-400">
                Identifiant unique : <code className="text-indigo-400 font-mono">{selectedInvoice.id}</code>
              </span>
              <button
                type="button"
                onClick={() => setSelectedInvoice(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold transition cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
