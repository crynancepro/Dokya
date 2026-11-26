import React, { useState, useEffect } from 'react';
import { 
  User, FileText, CreditCard, Sparkles, Plus, Trash2, Edit3, Save, 
  CheckCircle2, Download, Eye, ExternalLink, RefreshCw, AlertCircle, 
  Briefcase, GraduationCap, Award, Globe, Phone, Mail, MapPin, Linkedin, 
  Check, ArrowRight, ShieldCheck, Zap, X, Wallet, History, Menu, Crown, Lock, Unlock,
  Search, Filter, Wand2, Receipt, BookOpen, Clock, Package, UserCircle2, FileCheck, LogOut, BookmarkCheck,
  Building2, Users, ShoppingBag, ChevronDown
} from 'lucide-react';
import { useLocale, SupportedCurrency } from '../contexts/LocaleContext';
import { 
  CandidateProfile, SavedUserDocument, CVFormData, Experience, Education, 
  SkillCategory, Language, PersonalInfo, TransactionRecord, UserSubscription,
  InterviewPrepData, isUserVipActive, isUserVip, getTimestampMillis, BusinessDocData, Customer, UserBusiness,
  StoreOrder, SellerStoreProfile, getDocumentDownloadPermission
} from '../types';
import { 
  fetchUserProfile, saveCandidateProfile, fetchUserDocuments, 
  deleteUserDocument, fetchUserOrders, saveOrderRecord, OrderRecord,
  saveTransactionRecord, fetchUserTransactions, subscribeToUserProfile,
  subscribeToUserTransactions, updateInvoicePaymentStatus, updateQuoteStatus,
  convertQuoteToInvoice, saveOrUpdateBusinessDocument, createNotification,
  subscribeToUserDocuments, getLocalDocumentsKey, getLocalProfileKey, getLocalTransactionsKey,
  decrementUserCredit
} from '../lib/firebase';
import { auth } from '../lib/firebase';
import { onAuthStateChanged, User as FirebaseUser, signOut } from 'firebase/auth';
import { DokyaSidebar, SidebarTab, calculateProfileCompletion } from './DokyaSidebar';
import { DokyaVirtualCard } from './DokyaVirtualCard';
import { PricingOffersView } from './PricingOffersView';
import { MySubscriptionView } from './MySubscriptionView';
import { OrdersTrackingView } from './OrdersTrackingView';
import { SubscriptionModal } from './SubscriptionModal';
import { RechargeWalletModal } from './RechargeWalletModal';
import { PaymentModal } from './PaymentModal';
import { PaywallModal } from './PaywallModal';
import { WatermarkPaywallModal } from './WatermarkPaywallModal';
import { VictoryModal } from './VictoryModal';
import { openDocumentWhatsAppShare } from '../utils/whatsappUtils';
import { downloadElementAsPDF } from '../lib/pdfUtils';
import { exportCVToDocx, exportLetterToDocx, exportBusinessDocToDocx } from '../lib/exportUtils';
import { CVTemplate } from './CVTemplate';
import { CoverLetterTemplate } from './CoverLetterTemplate';
import { DevisFactureTemplate } from './DevisFactureTemplate';
import { A4PreviewContainer } from './A4PreviewContainer';
import { isAdminEmail } from '../lib/adminAuth';
import { DokyaBusinessView } from './DokyaBusinessView';
import { DokyaAffiliateView } from './DokyaAffiliateView';
import { DokyaSupportChat } from './DokyaSupportChat';
import { NotificationBell } from './NotificationBell';
import { DokyaSellerStoreView } from './store/DokyaSellerStoreView';
import { SettingsView } from './SettingsView';
import { InvoiceHistoryView } from './InvoiceHistoryView';
import { DokyaHubView } from './DokyaHubView';
import { DokyaTelemarketerMarketplaceView } from './DokyaTelemarketerMarketplaceView';
import { DokyaSpace } from '../types';
import { Compass, Headphones, Store } from 'lucide-react';

interface CandidateDashboardProps {
  onLoadDocumentToEditor: (formData: CVFormData, aiData: any) => void;
  onApplyProfileToEditor: (profile: CandidateProfile) => void;
  onSelectService?: (service: 'cv' | 'letter' | 'full_pack' | 'devis' | 'facture' | 'pack_business' | 'gallery') => void;
  onClose?: () => void;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
  initialTab?: SidebarTab | string;
  initialSpace?: DokyaSpace;
  activeSpace?: DokyaSpace;
  onReturnToHub?: () => void;
  userRole?: 'seller' | 'telemarketer';
  onSwitchRole?: (role: 'seller' | 'telemarketer') => void;
  onSwitchToTelemarketer?: () => void;
  onOpenInterviewPrepDocument?: (prepData: InterviewPrepData) => void;
  onLoadBusinessDocToEditor?: (data: BusinessDocData, docId?: string) => void;
  onOpenInvoiceGenerator?: (customer?: Customer, type?: 'devis' | 'facture', business?: UserBusiness) => void;
  onOpenDedicatedPreview?: (docItem: SavedUserDocument) => void;
  onOpenPublicProduct?: (slug: string) => void;
  onOpenPublicStore?: (username: string) => void;
  onGenerateInvoiceForOrder?: (order: StoreOrder, storeProfile?: SellerStoreProfile | null) => void;
}

export const CandidateDashboard: React.FC<CandidateDashboardProps> = ({
  onLoadDocumentToEditor,
  onApplyProfileToEditor,
  onSelectService,
  onClose,
  onOpenAdmin,
  onSignOut,
  initialTab,
  initialSpace,
  activeSpace: propActiveSpace,
  onReturnToHub,
  userRole,
  onSwitchRole,
  onSwitchToTelemarketer,
  onOpenInterviewPrepDocument,
  onLoadBusinessDocToEditor,
  onOpenInvoiceGenerator,
  onOpenDedicatedPreview,
  onOpenPublicProduct,
  onOpenPublicStore,
  onGenerateInvoiceForOrder
}) => {
  const [user, setUser] = useState<FirebaseUser | null>(auth.currentUser);

  // Active Multi-Space Architecture: 'career' | 'vendor' | 'teleseller'
  const [internalSpace, setInternalSpace] = useState<DokyaSpace>(() => {
    if (propActiveSpace && propActiveSpace !== 'hub') return propActiveSpace;
    if (initialSpace && initialSpace !== 'hub') return initialSpace;
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      if (pathname.includes('/vendor')) return 'vendor';
      if (pathname.includes('/teleseller') || pathname.includes('/televendeur')) return 'teleseller';
      if (pathname.includes('/career')) return 'career';
      const saved = localStorage.getItem('dokya_active_space') as DokyaSpace;
      if (saved && ['career', 'vendor', 'teleseller'].includes(saved)) {
        return saved;
      }
    }
    return 'career';
  });

  const effectiveSpace: DokyaSpace = (propActiveSpace && propActiveSpace !== 'hub') ? propActiveSpace : internalSpace;

  const [activeSidebarTab, setActiveSidebarTab] = useState<SidebarTab | string>(() => {
    if (initialTab && initialTab !== 'dashboard_home' && initialTab !== 'hub') return initialTab;
    if (effectiveSpace === 'vendor') return 'business';
    if (effectiveSpace === 'teleseller') return 'teleseller_dashboard';
    return 'dashboard_home';
  });

  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const { formatPrice, userCurrency, setUserCurrency } = useLocale();
  const [isCurrencyDropdownOpen, setIsCurrencyDropdownOpen] = useState(false);
  
  // Switch workspace universe or return to standalone Hub
  const handleSwitchSpace = (space: DokyaSpace) => {
    if (space === 'hub') {
      if (onReturnToHub) {
        onReturnToHub();
        return;
      }
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', '/hub');
      }
      return;
    }
    setInternalSpace(space);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dokya_active_space', space);
      window.history.pushState(null, '', `/app/${space}`);
    }
    if (space === 'career') {
      setActiveSidebarTab('dashboard_home');
    } else if (space === 'vendor') {
      setActiveSidebarTab('business');
    } else if (space === 'teleseller') {
      setActiveSidebarTab('teleseller_dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  
  // Recharge, Payment & Subscription Modals
  const [isRechargeModalOpen, setIsRechargeModalOpen] = useState(false);
  const [downloadPaymentDoc, setDownloadPaymentDoc] = useState<SavedUserDocument | null>(null);
  const [subscriptionModalConfig, setSubscriptionModalConfig] = useState<{
    isOpen: boolean;
    planId: 'weekly' | 'monthly' | 'semester' | 'annual';
    planTitle: string;
    price: number;
  }>({
    isOpen: false,
    planId: 'monthly',
    planTitle: 'Pass VIP Mensuel',
    price: 3600
  });

  // Filter & Search state for Documents tab
  const [docFilterType, setDocFilterType] = useState<string>('all');
  const [docSearchQuery, setDocSearchQuery] = useState<string>('');
  const [isVictoryModalOpen, setIsVictoryModalOpen] = useState(false);
  const [victoryDocTitle, setVictoryDocTitle] = useState('');
  const [isWatermarkModalOpen, setIsWatermarkModalOpen] = useState(false);
  const [watermarkDocTitle, setWatermarkDocTitle] = useState('Document Dokya');

  // Initializer helper for a clean, user-scoped profile
  const createCleanInitialProfile = (u?: FirebaseUser | null): CandidateProfile => ({
    uid: u?.uid || 'guest',
    email: u?.email || '',
    displayName: u?.displayName || u?.email?.split('@')[0] || 'Candidat',
    personalInfo: {
      firstName: '',
      lastName: '',
      email: u?.email || '',
      phone: '',
      address: '',
      city: 'Dakar',
      country: 'Sénégal',
      targetJob: '',
      linkedin: '',
      portfolio: ''
    },
    experiences: [],
    education: [],
    skills: [{ category: 'Compétences Principales', skills: ['Gestion de projet', 'Analyse de données'] }],
    languages: [{ name: 'Français', level: 'Bilingue / Maternelle' }],
    credits: 0,
    balance: 0,
    walletBalance: 0,
    role: 'user',
    userRole: 'candidate',
    subscriptionPlan: 'free',
    subscriptionStatus: 'free',
    teleSellerBadge: false,
    generationCount: 0,
    purchasedDocIds: [],
    updatedAt: new Date().toISOString()
  });

  // Profile state - Strictly isolated per authenticated user
  const [profile, setProfile] = useState<CandidateProfile>(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid && currentUid !== 'guest') {
      try {
        const saved = localStorage.getItem(getLocalProfileKey(currentUid));
        if (saved) {
          const parsed = JSON.parse(saved);
          if (typeof parsed.walletBalance === 'number') parsed.balance = parsed.walletBalance;
          if (typeof parsed.balance !== 'number') parsed.balance = 0;
          return parsed;
        }
      } catch (_e) {}
    }
    return createCleanInitialProfile(auth.currentUser);
  });

  // Saved documents - Strictly isolated per authenticated user
  const [documents, setDocuments] = useState<SavedUserDocument[]>(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid && currentUid !== 'guest') {
      try {
        const saved = localStorage.getItem(getLocalDocumentsKey(currentUid));
        if (saved) return JSON.parse(saved);
      } catch (_e) {}
    }
    return [];
  });

  // Transactions History - Strictly isolated per authenticated user
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid && currentUid !== 'guest') {
      try {
        const saved = localStorage.getItem(getLocalTransactionsKey(currentUid));
        if (saved) return JSON.parse(saved);
      } catch (_e) {}
    }
    return [];
  });

  const [isLoading, setIsLoading] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Preview Document Modal
  const [previewDoc, setPreviewDoc] = useState<SavedUserDocument | null>(null);
  const [previewTab, setPreviewTab] = useState<'cv' | 'letter'>('cv');
  const [isExportingPDF, setIsExportingPDF] = useState(false);
  const [isExportingDocx, setIsExportingDocx] = useState(false);

  // Paywall & Export Protection State (Pass VIP / Business)
  const [paywallTargetDoc, setPaywallTargetDoc] = useState<SavedUserDocument | null>(null);
  const [paywallTargetFormat, setPaywallTargetFormat] = useState<'pdf' | 'docx'>('pdf');
  const [isPaywallOpen, setIsPaywallOpen] = useState(false);

  // Listen to auth & Real-Time Firestore User Profile, Documents and Transactions Subscriptions
  // Strict multi-user data isolation: ensures zero cross-user data leakage
  useEffect(() => {
    let unsubProfileSnapshot: (() => void) | null = null;
    let unsubDocumentsSnapshot: (() => void) | null = null;
    let unsubTransactionsSnapshot: (() => void) | null = null;

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);

      // 1. Immediately unsubscribe from previous user listeners
      if (unsubProfileSnapshot) {
        unsubProfileSnapshot();
        unsubProfileSnapshot = null;
      }
      if (unsubDocumentsSnapshot) {
        unsubDocumentsSnapshot();
        unsubDocumentsSnapshot = null;
      }
      if (unsubTransactionsSnapshot) {
        unsubTransactionsSnapshot();
        unsubTransactionsSnapshot = null;
      }

      if (u) {
        setIsLoading(true);

        // 2. Initialize with user's isolated local cache if exists, or clean initial state
        try {
          const userKey = getLocalProfileKey(u.uid);
          const raw = localStorage.getItem(userKey);
          if (raw) {
            setProfile(JSON.parse(raw));
          } else {
            setProfile(createCleanInitialProfile(u));
          }
          const docKey = getLocalDocumentsKey(u.uid);
          const rawDocs = localStorage.getItem(docKey);
          if (rawDocs) {
            setDocuments(JSON.parse(rawDocs));
          } else {
            setDocuments([]);
          }
        } catch (_e) {}

        // 3. Real-time Firestore Profile & Wallet Balance Subscription strictly for u.uid
        unsubProfileSnapshot = subscribeToUserProfile(u.uid, (liveProfile) => {
          const liveBalance = liveProfile.walletBalance ?? liveProfile.balance ?? 0;
          const isVip = isUserVipActive(liveProfile.subscription) || liveProfile.subscription?.status === 'ACTIVE' || liveProfile.subscription?.status === 'active';
          
          setProfile(prev => {
            const updated = {
              ...prev,
              uid: liveProfile.uid,
              email: liveProfile.email || prev.email,
              displayName: liveProfile.displayName || prev.displayName,
              balance: liveBalance,
              subscription: liveProfile.subscription,
              subscriptionStatus: isVip ? ('unlimited' as const) : ('free' as const),
              subscriptionPlan: liveProfile.subscription?.planId,
              subscriptionExpiresAt: liveProfile.subscription?.expiresAt || undefined
            };
            try {
              localStorage.setItem(getLocalProfileKey(u.uid), JSON.stringify(updated));
            } catch (_e) {}
            return updated;
          });
          setIsLoading(false);
        });

        // 4. Real-time Firestore Documents Subscription strictly for u.uid (where userId == u.uid)
        unsubDocumentsSnapshot = subscribeToUserDocuments(u.uid, (liveDocs) => {
          // If the user has 0 documents, set to empty array [] so previous user's documents never persist
          setDocuments(liveDocs || []);
          setIsLoading(false);
        });

        // 5. Real-time Firestore Transactions Subscription strictly for u.uid (where userId == u.uid)
        unsubTransactionsSnapshot = subscribeToUserTransactions(u.uid, (liveTxs) => {
          // If the user has 0 transactions, set to empty array [] so previous user's txs never persist
          setTransactions(liveTxs || []);
          setIsLoading(false);
        });

      } else {
        // User is logged out: Reset all user states to completely clean blank values
        setProfile(createCleanInitialProfile(null));
        setDocuments([]);
        setTransactions([]);
        setIsLoading(false);
      }
    });

    return () => {
      unsubscribe();
      if (unsubProfileSnapshot) unsubProfileSnapshot();
      if (unsubDocumentsSnapshot) unsubDocumentsSnapshot();
      if (unsubTransactionsSnapshot) unsubTransactionsSnapshot();
    };
  }, []);

  // Global manual refresh handler
  const handleRefreshAll = async () => {
    if (!user) return;
    setIsLoading(true);
    try {
      const [remoteProfile, remoteDocs, remoteTxs] = await Promise.all([
        fetchUserProfile(user.uid),
        fetchUserDocuments(user.uid),
        fetchUserTransactions(user.uid)
      ]);

      if (remoteProfile) {
        const liveBalance = (remoteProfile as any).walletBalance ?? (remoteProfile as any).balance ?? 0;
        const isVip = isUserVipActive(remoteProfile.subscription) || remoteProfile.subscription?.status === 'active' || (remoteProfile.subscription?.status as any) === 'ACTIVE';
        setProfile(prev => {
          const updated: CandidateProfile = {
            ...prev,
            uid: remoteProfile.uid,
            email: remoteProfile.email || prev.email,
            balance: liveBalance,
            subscription: remoteProfile.subscription as any,
            subscriptionStatus: isVip ? 'unlimited' : 'free',
            subscriptionPlan: remoteProfile.subscription?.planId,
            subscriptionExpiresAt: remoteProfile.subscription?.expiresAt || undefined
          } as CandidateProfile;
          try {
            localStorage.setItem(getLocalProfileKey(user.uid), JSON.stringify(updated));
          } catch (_e) {}
          return updated;
        });
      }

      // Always update documents (even if empty [])
      setDocuments(remoteDocs || []);
      try {
        localStorage.setItem(getLocalDocumentsKey(user.uid), JSON.stringify(remoteDocs || []));
      } catch (_e) {}

      // Always update transactions (even if empty [])
      setTransactions(remoteTxs || []);
      try {
        localStorage.setItem(getLocalTransactionsKey(user.uid), JSON.stringify(remoteTxs || []));
      } catch (_e) {}
    } catch (e) {
      console.error('Error refreshing dashboard data:', e);
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Tab Selection from Sidebar
  const handleSelectTab = (tab: SidebarTab | string) => {
    if (tab === 'hub') {
      handleSwitchSpace('hub');
      return;
    }
    if (tab === 'career_dashboard') {
      handleSwitchSpace('career');
      setActiveSidebarTab('dashboard_home');
      return;
    }
    if (tab === 'vendor_dashboard') {
      handleSwitchSpace('vendor');
      setActiveSidebarTab('business');
      return;
    }
    if (tab === 'teleseller_dashboard') {
      handleSwitchSpace('teleseller');
      setActiveSidebarTab('teleseller_dashboard');
      return;
    }
    if (tab === 'gen_cv') {
      if (onSelectService) onSelectService('cv');
      else onApplyProfileToEditor(profile);
      return;
    }
    if (tab === 'gen_letter') {
      if (onSelectService) onSelectService('letter');
      return;
    }
    if (tab === 'gen_business') {
      if (onSelectService) onSelectService('devis');
      return;
    }

    setActiveSidebarTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Handle wallet recharge completion safely (source de vérité serveur uniquement)
  const handleRechargeSuccess = async (addedAmount: number, tx: TransactionRecord) => {
    try {
      const updatedTxs = [tx, ...transactions.filter(t => t.id !== tx.id)];
      setTransactions(updatedTxs);
      try {
        localStorage.setItem(getLocalTransactionsKey(user?.uid), JSON.stringify(updatedTxs));
      } catch (_e) {}

      const effectiveUid = user?.uid || profile.uid;
      if (effectiveUid) {
        // Send real-time notification
        createNotification(effectiveUid, {
          title: 'Rechargement de solde confirmé',
          message: `Votre portefeuille Dokya Wallet a été crédité de ${addedAmount.toLocaleString('fr-FR')} FCFA avec succès.`,
          type: 'recharge',
          tabTarget: 'dashboard_home'
        }).catch(() => {});

        try {
          const freshProfile = await fetchUserProfile(effectiveUid);
          if (freshProfile && typeof freshProfile.walletBalance === 'number') {
            setProfile(prev => ({
              ...prev,
              balance: freshProfile.walletBalance,
              walletBalance: freshProfile.walletBalance
            }));
          }
        } catch (e) {
          console.warn('[handleRechargeSuccess Profile Refresh Warn]:', e);
        }
      }
    } catch (err) {
      console.error('[handleRechargeSuccess Error]:', err);
    }
  };

  // Handle subscription activation safely
  const handleSubscriptionSuccess = async (newSub: UserSubscription, method: 'wallet' | 'mobile_money' | 'card') => {
    try {
      let newBal = profile.balance ?? 0;
      if (method === 'wallet' && newSub.pricePaid) {
        newBal = Math.max(0, newBal - newSub.pricePaid);
      }

      const isPending = newSub.status === 'pending';

      const updatedProfile: CandidateProfile = {
        ...profile,
        balance: newBal,
        subscriptionStatus: isPending ? 'pending' : 'unlimited',
        subscription: newSub,
        updatedAt: new Date().toISOString()
      };

      setProfile(updatedProfile);
      try {
        localStorage.setItem(getLocalProfileKey(user?.uid), JSON.stringify(updatedProfile));
      } catch (_e) {}

      const effectiveUid = user?.uid || profile.uid;
      if (effectiveUid) {
        createNotification(effectiveUid, {
          title: isPending ? 'Demande d\'abonnement en cours' : 'Pass VIP Dokya Activé',
          message: isPending 
            ? `Votre demande de souscription pour "${newSub.planName}" est en cours de validation.`
            : `Félicitations ! Votre souscription au "${newSub.planName}" est validée. Profitez des téléchargements illimités !`,
          type: 'subscription',
          tabTarget: 'subscription'
        }).catch(() => {});
      }

      const tx: TransactionRecord = {
        id: newSub.transactionReference || `TX-SUB-${Date.now()}`,
        userId: user?.uid || 'guest',
        userEmail: user?.email || profile.email,
        userName: `${profile.personalInfo?.firstName || ''} ${profile.personalInfo?.lastName || ''}`.trim() || undefined,
        type: 'subscription_purchase',
        amount: -(newSub.pricePaid || 0),
        currency: 'XOF',
        description: `Souscription ${newSub.planName}${isPending ? ' (En attente de validation)' : ''}`,
        status: isPending ? 'pending' : 'VALIDATED_BY_AI',
        aiStatus: isPending ? 'PENDING' : 'VALIDATED_BY_AI',
        createdAt: new Date().toISOString(),
        paymentMethod: (newSub.paymentMethod as any) || (method === 'wallet' ? 'wallet' : 'wave'),
        newBalance: newBal,
        senderPhone: newSub.senderPhone,
        receiptImage: newSub.receiptImage
      };

      const updatedTxs = [tx, ...transactions];
      setTransactions(updatedTxs);
      try {
        localStorage.setItem(getLocalTransactionsKey(user?.uid), JSON.stringify(updatedTxs));
      } catch (_e) {}

      if (user) {
        try {
          await saveCandidateProfile(updatedProfile);
        } catch (e) {
          console.warn('[Save Sub Profile Warn]:', e);
        }
        try {
          await saveTransactionRecord(tx);
        } catch (e) {
          console.warn('[Save Sub Tx Warn]:', e);
        }
      }

      setActiveSidebarTab('subscription');
    } catch (err) {
      console.error('[handleSubscriptionSuccess Error]:', err);
    }
  };

  // Save Candidate Profile
  const handleSaveProfile = async () => {
    setIsLoading(true);
    setSaveSuccess(false);
    setErrorMessage(null);
    try {
      const updatedProfile = {
        ...profile,
        updatedAt: new Date().toISOString()
      };
      localStorage.setItem(getLocalProfileKey(user?.uid), JSON.stringify(updatedProfile));
      if (user) {
        await saveCandidateProfile(updatedProfile);
      }
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      console.error('Error saving profile:', err);
      setErrorMessage("Erreur lors de l'enregistrement de votre profil.");
    } finally {
      setIsLoading(false);
    }
  };

  // Personal Info Form changes
  const handlePersonalInfoChange = (field: keyof PersonalInfo, value: string) => {
    setProfile(prev => ({
      ...prev,
      personalInfo: {
        ...prev.personalInfo,
        [field]: value
      }
    }));
  };

  // Experience changes
  const handleAddExperience = () => {
    const newExp: Experience = {
      id: `exp-${Date.now()}`,
      company: '',
      position: '',
      location: 'Dakar',
      startDate: '',
      endDate: '',
      current: false,
      description: ''
    };
    setProfile(prev => ({ ...prev, experiences: [...prev.experiences, newExp] }));
  };

  const handleUpdateExperience = (id: string, field: keyof Experience, value: any) => {
    setProfile(prev => ({
      ...prev,
      experiences: prev.experiences.map(exp => exp.id === id ? { ...exp, [field]: value } : exp)
    }));
  };

  const handleDeleteExperience = (id: string) => {
    setProfile(prev => ({
      ...prev,
      experiences: prev.experiences.filter(exp => exp.id !== id)
    }));
  };

  // Education changes
  const handleAddEducation = () => {
    const newEdu: Education = {
      id: `edu-${Date.now()}`,
      institution: '',
      degree: '',
      fieldOfStudy: '',
      location: 'Dakar',
      startDate: '',
      endDate: '',
      current: false
    };
    setProfile(prev => ({ ...prev, education: [...prev.education, newEdu] }));
  };

  const handleUpdateEducation = (id: string, field: keyof Education, value: any) => {
    setProfile(prev => ({
      ...prev,
      education: prev.education.map(edu => edu.id === id ? { ...edu, [field]: value } : edu)
    }));
  };

  const handleDeleteEducation = (id: string) => {
    setProfile(prev => ({
      ...prev,
      education: prev.education.filter(edu => edu.id !== id)
    }));
  };

  // Delete saved document
  const handleDeleteDoc = async (id: string) => {
    if (window.confirm('Voulez-vous vraiment supprimer définitivement ce document de votre historique ?')) {
      const updated = documents.filter(d => d.id !== id);
      setDocuments(updated);
      try {
        localStorage.setItem(getLocalDocumentsKey(user?.uid), JSON.stringify(updated));
      } catch (_e) {}
      if (user && user.uid !== 'guest') {
        await deleteUserDocument(id);
      }
      if (previewDoc && previewDoc.id === id) {
        setPreviewDoc(null);
      }
    }
  };

  // Download PDF from Preview modal
  const handleModalDownloadPDF = async () => {
    if (!previewDoc) return;
    setIsExportingPDF(true);
    try {
      const perm = getDocumentDownloadPermission(profile);
      const elementId = previewDoc.generationMode === 'devis' || previewDoc.generationMode === 'facture' || previewDoc.generationMode === 'pack_business'
        ? 'modal-business-preview'
        : previewTab === 'cv' ? 'modal-cv-preview' : 'modal-letter-preview';
      
      const fileName = `${previewDoc.title || 'document-dokya'}.pdf`.replace(/\s+/g, '_');
      if (perm.canExportClean) {
        await downloadElementAsPDF(elementId, fileName, { watermark: false });
        if (perm.shouldDecrementCredit && user?.uid && user.uid !== 'guest') {
          await decrementUserCredit(user.uid);
          setProfile(prev => ({
            ...prev,
            credits: Math.max(0, (prev.credits || 1) - 1),
            plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
          }));
        }
      } else {
        await downloadElementAsPDF(elementId, fileName, {
          watermark: true,
          watermarkText: 'Généré sur Dokya.site'
        });
        setWatermarkDocTitle(previewDoc.title || 'Document Professionnel');
        setIsWatermarkModalOpen(true);
      }
    } catch (e) {
      console.error('PDF export error:', e);
      window.print();
    } finally {
      setIsExportingPDF(false);
    }
  };

  // Download DOCX from Preview modal
  const handleModalDownloadDocx = async () => {
    if (!previewDoc) return;
    setIsExportingDocx(true);
    try {
      const perm = getDocumentDownloadPermission(profile);
      if (perm.canExportClean) {
        if (previewDoc.generationMode === 'letter_only') {
          await exportLetterToDocx(previewDoc.formData, previewDoc.aiData, { watermark: false });
        } else if (previewDoc.generationMode === 'devis' || previewDoc.generationMode === 'facture' || previewDoc.generationMode === 'pack_business') {
          await exportBusinessDocToDocx(previewDoc.businessDocData || (previewDoc.formData as any), { watermark: false });
        } else {
          await exportCVToDocx(previewDoc.formData, previewDoc.aiData, { watermark: false });
        }
        if (perm.shouldDecrementCredit && user?.uid && user.uid !== 'guest') {
          await decrementUserCredit(user.uid);
          setProfile(prev => ({
            ...prev,
            credits: Math.max(0, (prev.credits || 1) - 1),
            plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
          }));
        }
      } else {
        if (previewDoc.generationMode === 'letter_only') {
          await exportLetterToDocx(previewDoc.formData, previewDoc.aiData, { watermark: true });
        } else if (previewDoc.generationMode === 'devis' || previewDoc.generationMode === 'facture' || previewDoc.generationMode === 'pack_business') {
          await exportBusinessDocToDocx(previewDoc.businessDocData || (previewDoc.formData as any), { watermark: true });
        } else {
          await exportCVToDocx(previewDoc.formData, previewDoc.aiData, { watermark: true });
        }
        setWatermarkDocTitle(previewDoc.title || 'Document Professionnel');
        setIsWatermarkModalOpen(true);
      }
    } catch (e) {
      console.error('DOCX export error:', e);
      alert("Erreur lors de l'export Word (.docx)");
    } finally {
      setIsExportingDocx(false);
    }
  };

  // Direct Card PDF export
  const handleDirectCardPDF = (docItem: SavedUserDocument) => {
    setPreviewDoc(docItem);
    setPreviewTab(docItem.generationMode === 'letter_only' ? 'letter' : 'cv');
  };

  // Direct Card DOCX export
  const handleDirectCardDocx = async (docItem: SavedUserDocument) => {
    try {
      if (docItem.generationMode === 'letter_only') {
        await exportLetterToDocx(docItem.formData, docItem.aiData);
      } else if (docItem.generationMode === 'devis' || docItem.generationMode === 'facture' || docItem.generationMode === 'pack_business') {
        await exportBusinessDocToDocx(docItem.businessDocData || (docItem.formData as any));
      } else {
        await exportCVToDocx(docItem.formData, docItem.aiData);
      }
    } catch (e) {
      console.error('Error generating card docx:', e);
    }
  };

  // Paywall Authorization Check (Solde suffisant, Pass VIP/Business actif ou document débloqué)
  const isAuthorizedForExport = (docItem?: SavedUserDocument | null): boolean => {
    if (!docItem) return false;
    if (isSubscriptionActive) return true;
    if (
      docItem.isUnlocked === true || 
      docItem.status === 'UNLOCKED' || 
      docItem.isPaid === true || 
      (docItem as any).unlocked === true
    ) return true;
    if (profile?.purchasedDocIds && profile.purchasedDocIds.includes(docItem.id)) return true;
    if (user?.email && isAdminEmail(user.email)) return true;
    return false;
  };

  // 4. ACCÈS DIRECT DEPUIS "MES DOCUMENTS" :
  // Quand l'utilisateur clique sur un document :
  // - Si document.isUnlocked === true : Ouvrir directement la page du document complet pour la consultation et le téléchargement (sans réafficher l'écran de paiement).
  // - Si document.isUnlocked === false : Rediriger vers la page d'achat/paiement.
  const handleDocumentClick = (docItem: SavedUserDocument) => {
    const isInterviewDoc = !!docItem.interviewPrepData || (docItem.generationMode as any) === 'interview_prep';
    if (isInterviewDoc && onOpenInterviewPrepDocument) {
      const prepData: InterviewPrepData = docItem.interviewPrepData || {
        id: docItem.id,
        candidateName: `${docItem.formData?.personalInfo?.firstName || ''} ${docItem.formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat Pro',
        targetJob: docItem.formData?.personalInfo?.targetJob || 'Poste Cible',
        targetCompany: docItem.formData?.targetCompany || '',
        createdAt: docItem.createdAt,
        pitch2Min: {
          hook: `Madame, Monsieur, fort d'un parcours dynamique en tant que ${docItem.formData?.personalInfo?.targetJob || 'professionnel'}, j'ai développé une solide expertise technique et managériale.`,
          careerHighlights: `Au fil de mes expériences, j'ai piloté des projets stratégiques et optimisé des processus clés.`,
          valueProposition: `Aujourd'hui, je souhaite mettre ma rigueur et mon dynamisme au service de vos objectifs.`,
          fullText: `Bonjour, je suis ${docItem.formData?.personalInfo?.firstName || 'Candidat'} ${docItem.formData?.personalInfo?.lastName || ''}. Fort d'une expérience confirmée dans le domaine de ${docItem.formData?.personalInfo?.targetJob || 'mon secteur'}, j'ai consolidé une expertise reconnue dans la gestion opérationnelle et le travail en équipe.`
        },
        questions: [],
        behavioralTips: [],
        suggestedQuestionsToAskRecruiter: []
      };
      onOpenInterviewPrepDocument(prepData);
      return;
    }

    // Redirection directe vers l'aperçu dédié plein écran du document concerné
    if (onOpenDedicatedPreview) {
      onOpenDedicatedPreview(docItem);
      return;
    }

    if (isAuthorizedForExport(docItem)) {
      setPreviewDoc(docItem);
      setPreviewTab(docItem.generationMode === 'letter_only' ? 'letter' : 'cv');
    } else {
      setPaywallTargetDoc(docItem);
      setPaywallTargetFormat('pdf');
      setIsPaywallOpen(true);
    }
  };

  // Déclenchement sécurisé du téléchargement PDF / Word avec contrôle Paywall
  const handleExportWithPaywallProtection = (docItem: SavedUserDocument, format: 'pdf' | 'docx', fromModal = false) => {
    if (isAuthorizedForExport(docItem)) {
      if (fromModal) {
        if (format === 'pdf') handleModalDownloadPDF();
        else handleModalDownloadDocx();
      } else {
        if (format === 'pdf') {
          setPreviewDoc(docItem);
          setPreviewTab(docItem.generationMode === 'letter_only' ? 'letter' : 'cv');
          setTimeout(handleModalDownloadPDF, 150);
        } else {
          handleDirectCardDocx(docItem);
        }
      }
    } else {
      setPaywallTargetDoc(docItem);
      setPaywallTargetFormat(format);
      setIsPaywallOpen(true);
    }
  };

  // Partage WhatsApp 1-Clic formaté pour chaque document
  const handleShareWhatsApp = (docItem: SavedUserDocument) => {
    let docType = 'cv';
    let recipientName = '';
    let targetJobOrCompany = '';
    let docNumber = '';
    let totalAmount: number | undefined;
    let paymentStatus: 'PAID' | 'UNPAID' | undefined;

    if (docItem.generationMode === 'letter_only') {
      docType = 'letter';
      recipientName = `${docItem.formData?.personalInfo?.firstName || ''} ${docItem.formData?.personalInfo?.lastName || ''}`.trim();
      targetJobOrCompany = docItem.formData?.personalInfo?.targetJob || '';
    } else if (docItem.generationMode === 'devis') {
      docType = 'devis';
      recipientName = docItem.businessDocData?.client?.name || docItem.businessDocData?.client?.companyName || '';
      targetJobOrCompany = docItem.businessDocData?.issuer?.companyName || '';
      docNumber = docItem.businessDocData?.docNumber || '';
      totalAmount = (docItem.businessDocData?.items || []).reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0);
    } else if (docItem.generationMode === 'facture') {
      docType = 'facture';
      recipientName = docItem.businessDocData?.client?.name || docItem.businessDocData?.client?.companyName || '';
      targetJobOrCompany = docItem.businessDocData?.issuer?.companyName || '';
      docNumber = docItem.businessDocData?.docNumber || '';
      totalAmount = (docItem.businessDocData?.items || []).reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0);
      paymentStatus = docItem.businessDocData?.paymentStatus || 'UNPAID';
    } else if (docItem.generationMode === 'pack_business') {
      docType = 'pack_business';
      recipientName = docItem.businessDocData?.client?.name || docItem.businessDocData?.client?.companyName || '';
      targetJobOrCompany = docItem.businessDocData?.issuer?.companyName || '';
      docNumber = docItem.businessDocData?.docNumber || '';
      totalAmount = (docItem.businessDocData?.items || []).reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0);
    } else {
      docType = 'cv';
      recipientName = `${docItem.formData?.personalInfo?.firstName || ''} ${docItem.formData?.personalInfo?.lastName || ''}`.trim();
      targetJobOrCompany = docItem.formData?.personalInfo?.targetJob || '';
    }

    openDocumentWhatsAppShare({
      title: docItem.title || 'Document Dokya',
      type: docType,
      docId: docItem.id,
      recipientName,
      targetJobOrCompany,
      docNumber,
      totalAmount,
      paymentStatus,
      recipientPhone: docItem.businessDocData?.client?.phone
    });
  };

  // Bascule rapide du statut PAYÉE / IMPAYÉE directement depuis la carte
  const handleToggleDocPaymentStatus = async (docItem: SavedUserDocument) => {
    const currentUid = user?.uid || 'guest';
    const currentStatus = docItem.businessDocData?.paymentStatus || 'UNPAID';
    const newStatus = currentStatus === 'PAID' ? 'UNPAID' : 'PAID';
    const now = new Date().toISOString();

    // Mise à jour optimiste dans la liste locale des documents
    setDocuments(prev => prev.map(d => {
      if (d.id === docItem.id) {
        return {
          ...d,
          businessDocData: d.businessDocData ? {
            ...d.businessDocData,
            paymentStatus: newStatus,
            paidAt: newStatus === 'PAID' ? now : undefined
          } : undefined,
          updatedAt: now
        };
      }
      return d;
    }));

    await updateInvoicePaymentStatus(currentUid, docItem.id, newStatus, newStatus === 'PAID' ? now : undefined);
  };

  // Mise à jour du statut d'un devis depuis la carte
  const handleUpdateDocQuoteStatus = async (docItem: SavedUserDocument, newStatus: 'BROUILLON' | 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE') => {
    const currentUid = user?.uid || 'guest';
    setDocuments(prev => prev.map(d => {
      if (d.id === docItem.id) {
        return {
          ...d,
          businessDocData: d.businessDocData ? {
            ...d.businessDocData,
            quoteStatus: newStatus
          } : undefined,
          updatedAt: new Date().toISOString()
        };
      }
      return d;
    }));
    await updateQuoteStatus(currentUid, docItem.id, newStatus);
  };

  // Conversion directe d'un devis en facture
  const handleConvertDocQuote = async (docItem: SavedUserDocument) => {
    if (!window.confirm(`Convertir ce devis ${docItem.businessDocData?.docNumber || ''} en nouvelle facture ?`)) return;
    const currentUid = user?.uid || 'guest';
    const newInvoice = await convertQuoteToInvoice(currentUid, docItem.id);
    if (newInvoice && onLoadBusinessDocToEditor && newInvoice.businessDocData) {
      onLoadBusinessDocToEditor(newInvoice.businessDocData, newInvoice.id);
    }
  };

  // Édition universelle d'un document (CV / Lettre vs Devis / Facture)
  const handleEditAnyDocument = (docItem: SavedUserDocument) => {
    const isBusinessDoc = docItem.generationMode === 'devis' || 
      docItem.generationMode === 'facture' || 
      docItem.generationMode === 'pack_business' || 
      !!docItem.businessDocData;

    if (isBusinessDoc && onLoadBusinessDocToEditor) {
      const fallbackData: BusinessDocData = docItem.businessDocData || {
        id: docItem.id,
        type: docItem.generationMode === 'devis' ? 'devis' : 'facture',
        docNumber: docItem.title?.split('-')?.[1]?.trim() || `DOC-${Date.now()}`,
        issueDate: new Date(docItem.createdAt).toISOString().split('T')[0],
        currency: 'FCFA',
        applyVat: false,
        vatRate: 18,
        discountPercent: 0,
        issuer: { name: '', companyName: '', phone: '', email: '', address: '', city: 'Dakar', country: 'Sénégal', ninea: '' },
        client: { name: 'Client', phone: '', email: '', address: '', city: 'Dakar', country: 'Sénégal', ninea: '' },
        items: [],
        paymentInfo: {},
        paymentStatus: 'UNPAID'
      };
      onLoadBusinessDocToEditor(fallbackData, docItem.id);
    } else {
      onLoadDocumentToEditor(docItem.formData, docItem.aiData);
    }
  };

  // Filtered documents list
  const filteredDocuments = documents.filter(docItem => {
    const matchesType = docFilterType === 'all' || 
      (docFilterType === 'cv' && (docItem.generationMode === 'cv_only' || docItem.generationMode === 'full_pack')) ||
      (docFilterType === 'letter' && docItem.generationMode === 'letter_only') ||
      (docFilterType === 'entretiens' && ((docItem.generationMode as any) === 'interview_prep' || !!docItem.interviewPrepData)) ||
      (docFilterType === 'business' && (docItem.generationMode === 'devis' || docItem.generationMode === 'facture' || docItem.generationMode === 'pack_business'));

    const matchesQuery = !docSearchQuery || 
      (docItem.title?.toLowerCase().includes(docSearchQuery.toLowerCase())) ||
      (docItem.formData?.personalInfo?.firstName?.toLowerCase().includes(docSearchQuery.toLowerCase())) ||
      (docItem.formData?.personalInfo?.lastName?.toLowerCase().includes(docSearchQuery.toLowerCase())) ||
      (docItem.formData?.personalInfo?.targetJob?.toLowerCase().includes(docSearchQuery.toLowerCase()));

    return matchesType && matchesQuery;
  });

  const completionPercentage = calculateProfileCompletion(profile);
  const userFullName = [profile?.personalInfo?.firstName, profile?.personalInfo?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim() || (profile as any)?.fullName || profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Peter Ngouala';

  const isSubscriptionActive = isUserVip(profile) ||
    isUserVipActive(profile?.subscription) || 
    profile.subscriptionStatus === 'unlimited' ||
    (profile?.subscription?.status?.toUpperCase() === 'ACTIVE' && (
      !profile.subscription.expiresAt || (getTimestampMillis(profile.subscription.expiresAt) || 0) > Date.now()
    ));

  return (
    <div id="dokya-dashboard-shell" className="min-h-screen bg-slate-950 text-slate-100 flex font-sans">
      
      {/* 1. NATIVE DOKYA AI SIDEBAR */}
      <DokyaSidebar
        activeTab={activeSidebarTab}
        onSelectTab={handleSelectTab}
        profile={profile}
        documentsCount={documents.length}
        userBalance={profile.balance ?? 0}
        activeSpace={effectiveSpace}
        onSelectSpace={handleSwitchSpace}
        onReturnToHub={() => handleSwitchSpace('hub')}
        userRole={userRole || (profile.userRole as 'seller' | 'telemarketer')}
        onSwitchRole={onSwitchRole}
        onSwitchToTelemarketer={onSwitchToTelemarketer}
        onOpenRecharge={() => setIsRechargeModalOpen(true)}
        onOpenAdmin={onOpenAdmin}
        onSignOut={onSignOut ? onSignOut : async () => {
          await signOut(auth);
        }}
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
      />

      {/* 2. MAIN WORKSPACE CONTAINER */}
      <div className="flex-1 md:pl-72 flex flex-col min-w-0">
        
        {/* Top Floating App Bar */}
        <header className="sticky top-0 z-30 bg-slate-950/90 backdrop-blur-md border-b border-slate-800/80 px-3 sm:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-2 sm:gap-4 overflow-hidden">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setIsMobileSidebarOpen(true)}
              className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-300 md:hidden hover:text-white transition-colors cursor-pointer shrink-0"
              title="Ouvrir le menu"
            >
              <Menu className="w-4.5 h-4.5" />
            </button>
            <button
              type="button"
              onClick={() => handleSwitchSpace('hub')}
              className="md:hidden px-2 py-1 rounded-lg bg-slate-900 border border-slate-850 text-indigo-300 text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0"
              title="Quitter cet espace"
            >
              <span>← Hub</span>
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-xs sm:text-base font-black text-white capitalize truncate max-w-[115px] xs:max-w-[160px] sm:max-w-none">
                  {/* Compact labels on mobile to avoid 5-8 line wrapping, full labels on desktop */}
                  {activeSidebarTab === 'dashboard_home' || activeSidebarTab === 'dashboard' ? 'Tableau de bord Carrière'
                    : activeSidebarTab === 'teleseller_dashboard' ? 'Tableau de bord Télévendeur'
                    : activeSidebarTab === 'teleseller_offers' ? 'Catalogue d\'offres produits'
                    : activeSidebarTab === 'teleseller_order' ? 'Prise de commande client'
                    : activeSidebarTab === 'teleseller_badge' ? 'Mon Badge Télévendeur'
                    : activeSidebarTab === 'documents' ? (
                      <>
                        <span className="sm:hidden">Mes Documents</span>
                        <span className="hidden sm:inline">Mes Documents Générés</span>
                      </>
                    )
                    : activeSidebarTab === 'entretiens' ? (
                      <>
                        <span className="sm:hidden">Entretiens RH</span>
                        <span className="hidden sm:inline">Fiches de Préparation d'Entretien RH</span>
                      </>
                    )
                    : activeSidebarTab === 'business' || activeSidebarTab === 'clients' ? (
                      <>
                        <span className="sm:hidden">Dokya Business</span>
                        <span className="hidden sm:inline">Pôle Dokya Business • Ventes</span>
                      </>
                    )
                    : activeSidebarTab === 'store' || activeSidebarTab === 'boutique' ? (
                      <>
                        <span className="sm:hidden">Ma Boutique</span>
                        <span className="hidden sm:inline">Ma Boutique & Liens de Vente</span>
                      </>
                    )
                    : activeSidebarTab === 'inventory' ? (
                      <>
                        <span className="sm:hidden">Stock</span>
                        <span className="hidden sm:inline">Stock & Inventaire</span>
                      </>
                    )
                    : activeSidebarTab === 'settings' || activeSidebarTab === 'parametres' ? (
                      <>
                        <span className="sm:hidden">Paramètres</span>
                        <span className="hidden sm:inline">Paramètres du Compte & Préférences</span>
                      </>
                    )
                    : activeSidebarTab === 'affiliation' ? (
                      <>
                        <span className="sm:hidden">Affiliation (20%)</span>
                        <span className="hidden sm:inline">Affiliation & Commissions (20%)</span>
                      </>
                    )
                    : activeSidebarTab === 'tarifs' ? 'Tarifs & Offres'
                    : activeSidebarTab === 'subscription' ? (
                      <>
                        <span className="sm:hidden">Pass VIP</span>
                        <span className="hidden sm:inline">Mon Abonnement & Privilèges VIP</span>
                      </>
                    )
                    : activeSidebarTab === 'invoices' || activeSidebarTab === 'factures' || activeSidebarTab === 'invoices_history' ? (
                      <>
                        <span className="sm:hidden">Factures</span>
                        <span className="hidden sm:inline">Historique des factures</span>
                      </>
                    )
                    : activeSidebarTab === 'profile' ? (
                      <>
                        <span className="sm:hidden">Mon Profil</span>
                        <span className="hidden sm:inline">Mon Profil & Paramètres</span>
                      </>
                    )
                    : activeSidebarTab === 'wallet' ? 'Mon Wallet'
                    : activeSidebarTab === 'transactions' || activeSidebarTab === 'orders' ? (
                      <>
                        <span className="sm:hidden">Commandes</span>
                        <span className="hidden sm:inline">Mes Commandes & Paiements</span>
                      </>
                    )
                    : 'Dokya AI'}
                </h2>
                <span className="hidden lg:inline-flex items-center gap-1 text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  <span>
                    {effectiveSpace === 'career' ? 'Carrière' : effectiveSpace === 'vendor' ? 'Vendeur' : 'Télévendeur'}
                  </span>
                </span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block">
                Dokya AI • Plateforme Multi-Espaces Recrutement & Business
              </p>
            </div>
          </div>

          {/* DESKTOP ACTIONS (>= 640px) */}
          <div className="hidden sm:flex items-center gap-2 lg:gap-2.5 shrink-0">
            {/* VIP Status Badge */}
            {isSubscriptionActive && (
              <button
                type="button"
                onClick={() => handleSelectTab('subscription')}
                className="bg-gradient-to-r from-amber-500/20 via-orange-500/20 to-amber-500/10 border border-amber-400/50 px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 shadow-xs hover:border-amber-400 transition-all cursor-pointer shrink-0"
                title="Pass VIP Actif"
              >
                <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400 shrink-0" />
                <span className="text-xs font-black text-amber-300 whitespace-nowrap">VIP</span>
              </button>
            )}

            {/* SÉLECTEUR RAPIDE D'UNIVERS (DISPATCHER DOKYA) */}
            <div className="inline-flex items-center rounded-xl bg-slate-900 border border-slate-800 p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  if (onReturnToHub) onReturnToHub();
                  else handleSwitchSpace('hub');
                }}
                className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 hover:text-white font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs active:scale-95"
                title="Changer d'univers (Retour aux 3 espaces)"
              >
                <Compass className="w-3.5 h-3.5 text-indigo-400" />
                <span>← Changer d'univers</span>
              </button>
              <span className="mx-1.5 text-slate-700">|</span>
              <span className="px-2 py-0.5 text-[11px] font-bold text-indigo-300">
                {effectiveSpace === 'career' ? 'Espace Carrière' : effectiveSpace === 'vendor' ? 'Espace Vendeur' : 'Espace Télévendeur'}
              </span>
            </div>

            {/* SÉLECTEUR GLOBAL DE DEVISE */}
            <div className="relative">
              {/* Devise unique XOF */}
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold rounded-xl bg-slate-900 text-slate-300 border border-slate-700/80" title="Devise officielle : Franc CFA (XOF)">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                <span className="font-mono">XOF</span>
              </div>
            </div>

            {/* Quick Balance indicator */}
            <div 
              onClick={() => setIsRechargeModalOpen(true)}
              className="bg-slate-900 hover:bg-slate-850 border border-slate-800 px-3 py-1.5 rounded-xl flex items-center gap-1.5 shadow-inner cursor-pointer transition-colors shrink-0"
              title="Cliquez pour recharger votre solde"
            >
              <Wallet className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-xs font-black text-emerald-400 whitespace-nowrap">
                {formatPrice(profile.balance ?? 0)}
              </span>
              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/20 px-1.5 py-0.5 rounded-md hidden lg:inline">
                + Recharger
              </span>
            </div>

            {/* Notification Bell */}
            <NotificationBell 
              userId={profile.uid || user?.uid} 
              onNavigateTab={(tab) => handleSelectTab(tab as SidebarTab)} 
            />

            {/* Logout button */}
            <button
              type="button"
              onClick={onSignOut ? onSignOut : async () => {
                await signOut(auth);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/40 border border-slate-800 hover:border-rose-800/60 text-slate-400 hover:text-rose-300 text-xs font-medium transition-all flex items-center gap-1 cursor-pointer shadow-xs shrink-0"
              title="Se déconnecter"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              <span>Déconnexion</span>
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                title="Fermer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            )}
          </div>

          {/* MOBILE ACTIONS (< 640px): Compact & Overflow-Free */}
          <div className="flex sm:hidden items-center gap-1.5 shrink-0">
            {/* Quick Balance indicator */}
            <div 
              onClick={() => setIsRechargeModalOpen(true)}
              className="bg-slate-900 hover:bg-slate-850 border border-slate-800 px-2 py-1 rounded-xl flex items-center gap-1 shadow-inner cursor-pointer transition-colors shrink-0"
              title="Cliquez pour recharger votre solde"
            >
              <Wallet className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="text-[11px] font-black text-emerald-400 whitespace-nowrap">
                {formatPrice(profile.balance ?? 0)}
              </span>
            </div>

            {/* Notification Bell */}
            <NotificationBell 
              userId={profile.uid || user?.uid} 
              onNavigateTab={(tab) => handleSelectTab(tab as SidebarTab)} 
            />

            {/* Logout button */}
            <button
              type="button"
              onClick={onSignOut ? onSignOut : async () => {
                await signOut(auth);
              }}
              className="p-1.5 rounded-xl bg-slate-900 hover:bg-rose-950/40 border border-slate-800 text-slate-400 hover:text-rose-300 transition-all flex items-center justify-center cursor-pointer shrink-0"
              title="Se déconnecter"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
            </button>

            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
                title="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* MOBILE SUB-BAR (< 640px): Quick Return to Hub & Active Space Name */}
        <div className="sm:hidden bg-[#0A0D14] border-b border-slate-800/80 px-3 py-1.5 flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shadow-xs">
          <button
            type="button"
            onClick={() => {
              if (onReturnToHub) onReturnToHub();
              else handleSwitchSpace('hub');
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-indigo-300 border border-slate-800 text-[11px] font-bold shrink-0 cursor-pointer"
            title="Retour au sélecteur d'univers"
          >
            <Compass className="w-3 h-3 text-indigo-400" />
            <span>← Changer d'univers</span>
          </button>

          <span className="text-[11px] font-bold text-slate-300 truncate">
            {effectiveSpace === 'career' ? 'Carrière & Documents' : effectiveSpace === 'vendor' ? 'Boutique & Vendeur' : 'Télévendeur & Commissions'}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* VIP Status Badge on Mobile */}
            {isSubscriptionActive && (
              <button
                type="button"
                onClick={() => handleSelectTab('subscription')}
                className="bg-amber-500/20 border border-amber-400/50 px-2 py-1 rounded-xl flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Crown className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                <span className="text-[10px] font-black text-amber-300">VIP</span>
              </button>
            )}

            {/* Currency on Mobile */}
            <div className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold rounded-xl bg-slate-900 text-slate-300 border border-slate-800" title="Devise : XOF">
              <Globe className="w-3 h-3 text-indigo-400" />
              <span className="font-mono">XOF</span>
            </div>
          </div>
        </div>

        {/* Workspace Body */}
        <main className="flex-1 p-3.5 sm:p-8 max-w-6xl w-full mx-auto space-y-5 sm:space-y-8 min-w-0">
          
          {/* ========================================================================= */}
          {/* TAB 1: TABLEAU DE BORD CARRIÈRE (DASHBOARD HOME)                          */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'dashboard_home' || activeSidebarTab === 'dashboard' || activeSidebarTab === 'career_dashboard') && (
            <div className="space-y-5 sm:space-y-8 animate-in fade-in">
              
              {/* Welcome Hero Banner */}
              <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-indigo-950 via-slate-900 to-slate-950 border border-slate-800 p-4 sm:p-7 shadow-xl space-y-4 sm:space-y-5">
                <div className="absolute top-0 right-0 -mr-16 -mt-16 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6">
                  <div className="space-y-1.5">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                      <Sparkles className="w-3 h-3 text-amber-300" />
                      <span>Espace Candidat & Bureautique IA</span>
                    </div>
                    <h1 className="text-lg sm:text-2xl font-black text-white tracking-tight">
                      Bienvenue, <span className="text-indigo-400">{profile?.personalInfo?.firstName || profile?.email?.split('@')[0] || 'Candidat Pro'}</span> !
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-400 max-w-xl leading-relaxed">
                      Créez vos CVs certifiés ATS, Lettres percutantes, Factures & Devis conformes UEMOA et Livres numériques en quelques clics grâce à l'IA Dokya.
                    </p>
                  </div>

                  {/* Only show Tarifs button if not already active to avoid duplicate VIP cards */}
                  {!isSubscriptionActive && (
                    <div className="flex items-center gap-2 pt-1 sm:pt-0">
                      <button
                        type="button"
                        onClick={() => handleSelectTab('tarifs')}
                        className="w-full sm:w-auto px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-xs shadow-md shadow-amber-500/20 flex items-center justify-center gap-1.5 transition-all cursor-pointer active:scale-95"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        <span>Tarifs & Pass VIP</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* VIP ACTIVE BANNER - Single sleek version when active */}
                {isSubscriptionActive && (
                  <div className="p-3 sm:p-3.5 rounded-xl bg-gradient-to-r from-slate-900 via-slate-900/90 to-emerald-950/20 border border-emerald-500/30 flex items-center justify-between gap-3 shadow-sm">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/25 text-emerald-400 flex items-center justify-center shrink-0">
                        <Crown className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-xs sm:text-sm font-black text-white flex items-center gap-1.5">
                            Pass VIP Dokya
                            <span className="text-[9px] sm:text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                              Actif • Illimité
                            </span>
                          </h3>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate hidden sm:block">
                          Téléchargements illimités de CV, lettres, devis, factures & coachings RH sans frais.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('subscription')}
                      className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 hover:text-white text-[11px] sm:text-xs font-black transition-all shrink-0 cursor-pointer active:scale-95"
                    >
                      Détails →
                    </button>
                  </div>
                )}

                {/* Profile Completion Strip */}
                <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex items-center justify-between text-xs pr-1">
                      <span className="text-slate-300 font-bold flex items-center gap-1.5 text-[11px] sm:text-xs truncate">
                        <UserCircle2 className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-indigo-400 shrink-0" />
                        <span className="truncate">Profil candidat & professionnel</span>
                      </span>
                      <span className={`font-black text-xs ${completionPercentage >= 80 ? 'text-emerald-400' : completionPercentage >= 50 ? 'text-amber-400' : 'text-indigo-400'}`}>
                        {completionPercentage}%
                      </span>
                    </div>
                    <div className="w-full h-1.5 sm:h-2 bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full transition-all duration-700 ${
                          completionPercentage >= 80 
                            ? 'bg-gradient-to-r from-emerald-500 to-teal-400' 
                            : completionPercentage >= 50
                            ? 'bg-gradient-to-r from-amber-500 to-orange-400'
                            : 'bg-gradient-to-r from-indigo-500 to-violet-500'
                        }`}
                        style={{ width: `${completionPercentage}%` }}
                      />
                    </div>
                  </div>

                  {completionPercentage < 100 && (
                    <button
                      type="button"
                      onClick={() => handleSelectTab('profile')}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600/80 hover:bg-indigo-600 text-white text-[11px] sm:text-xs font-bold transition-all shrink-0 cursor-pointer shadow-xs self-start sm:self-auto"
                    >
                      Compléter →
                    </button>
                  )}
                </div>
              </div>

              {/* FINANCIAL OVERVIEW & CARTE BANCAIRE VIRTUELLE DOKYA */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left: Luxury Dokya Virtual Card (Spans 7 cols on large screens) */}
                <div className="lg:col-span-7 flex flex-col justify-center">
                  <DokyaVirtualCard
                    userName={userFullName}
                    userEmail={user?.email || profile?.email}
                    balance={profile.balance ?? 0}
                    currency="XOF"
                    onRecharge={() => setIsRechargeModalOpen(true)}
                    variant="dashboard"
                    isVip={isSubscriptionActive}
                  />
                </div>

                {/* Right: Quick metric cards (Spans 5 cols on large screens) */}
                <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5 sm:gap-3">
                  {/* Metric 1: Mes Documents */}
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800 shadow-sm flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-[11px] sm:text-xs font-bold text-slate-400">Documents archivés</span>
                      <p className="text-xl sm:text-2xl font-black text-white">
                        {documents.length} <span className="text-xs font-normal text-slate-400">{documents.length > 1 ? 'fichiers' : 'fichier'}</span>
                      </p>
                      <p className="text-[10px] text-slate-500">PDF & Word HD certifiés ATS</p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 sm:gap-2">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                        <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectTab('documents')}
                        className="text-[10px] sm:text-[11px] font-black text-indigo-400 hover:text-indigo-300 cursor-pointer"
                      >
                        Consulter →
                      </button>
                    </div>
                  </div>

                  {/* Metric 2: Formule & Accès */}
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800 shadow-sm flex items-center justify-between">
                    <div className="space-y-0.5">
                      <span className="text-[11px] sm:text-xs font-bold text-slate-400">Formule & Statut</span>
                      <p className="text-sm sm:text-base font-black text-amber-400">
                        {profile?.subscription?.status === 'active' || isSubscriptionActive ? '👑 Pass VIP Actif' : 'Paiement à l\'acte'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {isSubscriptionActive ? 'Génération & téléchargements illimités' : '300 XOF par document débloqué'}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1.5 sm:gap-2">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                        <Crown className="w-4 h-4 sm:w-5 sm:h-5" />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectTab(isSubscriptionActive ? 'subscription' : 'tarifs')}
                        className="text-[10px] sm:text-[11px] font-black text-amber-400 hover:text-amber-300 cursor-pointer"
                      >
                        {isSubscriptionActive ? 'Gérer' : 'Pass VIP →'}
                      </button>
                    </div>
                  </div>

                  {/* Metric 3: Score Profil ATS */}
                  <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-slate-900/90 border border-slate-800 shadow-sm flex items-center justify-between sm:col-span-2 lg:col-span-1">
                    <div className="space-y-0.5">
                      <span className="text-[11px] sm:text-xs font-bold text-slate-400">Optimisation Profil ATS</span>
                      <div className="flex items-baseline gap-2">
                        <p className="text-lg sm:text-xl font-black text-blue-400">
                          {Math.max(65, completionPercentage)}%
                        </p>
                        <span className="text-[9px] sm:text-[10px] font-bold text-blue-300 bg-blue-500/20 px-1.5 py-0.5 rounded">
                          Standard RH UEMOA
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-500">Optimisé pour filtres de recrutement</p>
                    </div>
                    <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                      <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                    </div>
                  </div>
                </div>
              </div>

              {/* 5 REAL DOKYA AI GENERATOR CARDS */}
              <div className="space-y-3 sm:space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm sm:text-base font-black text-white flex items-center gap-1.5 sm:gap-2">
                    <Wand2 className="w-4 h-4 text-amber-400 shrink-0" />
                    <span>Générateurs Dokya AI</span>
                  </h3>
                  <span className="text-[11px] sm:text-xs text-slate-400">5 services certifiés</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
                  {/* Card 1: CV ATS */}
                  <div 
                    onClick={() => handleSelectTab('gen_cv')}
                    className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-indigo-500/60 space-y-2.5 sm:space-y-3 transition-all cursor-pointer hover:-translate-y-0.5 shadow-md group flex flex-col justify-between"
                  >
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                          <FileText className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isSubscriptionActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-indigo-500/20 text-indigo-300'}`}>
                          {isSubscriptionActive ? 'VIP Inclus' : '300 XOF'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-indigo-400 transition-colors">
                          CV ATS Professionnel
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1 line-clamp-2">
                          50+ modèles certifiés optimisés pour passer les filtres de recrutement.
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center text-[11px] sm:text-xs font-bold text-indigo-400 gap-1">
                      <span>Lancer la création</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>

                  {/* Card 2: Lettre */}
                  <div 
                    onClick={() => handleSelectTab('gen_letter')}
                    className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-blue-500/60 space-y-2.5 sm:space-y-3 transition-all cursor-pointer hover:-translate-y-0.5 shadow-md group flex flex-col justify-between"
                  >
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-blue-500/20 text-blue-400 flex items-center justify-center">
                          <Mail className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isSubscriptionActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-blue-500/20 text-blue-300'}`}>
                          {isSubscriptionActive ? 'VIP Inclus' : '300 XOF'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-blue-400 transition-colors">
                          Lettre de Motivation IA
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1 line-clamp-2">
                          Rédaction persuasive sur-mesure adaptée à votre entreprise cible.
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center text-[11px] sm:text-xs font-bold text-blue-400 gap-1">
                      <span>Rédiger ma lettre</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>

                  {/* Card 3: Facture */}
                  <div 
                    onClick={() => {
                      if (onSelectService) onSelectService('facture');
                      else handleSelectTab('gen_business');
                    }}
                    className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/60 space-y-2.5 sm:space-y-3 transition-all cursor-pointer hover:-translate-y-0.5 shadow-md group flex flex-col justify-between"
                  >
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center">
                          <Receipt className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isSubscriptionActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                          {isSubscriptionActive ? 'VIP Inclus' : '300 XOF'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-emerald-400 transition-colors">
                          Facture Client UEMOA
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1 line-clamp-2">
                          Conforme OHADA, TVA et mentions légales sénégalaises.
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center text-[11px] sm:text-xs font-bold text-emerald-400 gap-1">
                      <span>Éditer facture</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>

                  {/* Card 4: Devis Pro */}
                  <div 
                    onClick={() => {
                      if (onSelectService) onSelectService('devis');
                      else handleSelectTab('gen_business');
                    }}
                    className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-teal-500/60 space-y-2.5 sm:space-y-3 transition-all cursor-pointer hover:-translate-y-0.5 shadow-md group flex flex-col justify-between"
                  >
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center">
                          <FileCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isSubscriptionActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-teal-500/20 text-teal-300'}`}>
                          {isSubscriptionActive ? 'VIP Inclus' : '300 XOF'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-teal-400 transition-colors">
                          Devis Commercial Pro
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1 line-clamp-2">
                          Chiffrage clair, conditions de vente et signature client.
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center text-[11px] sm:text-xs font-bold text-teal-400 gap-1">
                      <span>Éditer devis</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>

                  {/* Card 5: Entretien RH & Coaching IA */}
                  <div 
                    onClick={() => handleSelectTab('entretiens')}
                    className="p-3.5 sm:p-5 rounded-2xl sm:rounded-3xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/60 space-y-2.5 sm:space-y-3 transition-all cursor-pointer hover:-translate-y-0.5 shadow-md group flex flex-col justify-between"
                  >
                    <div className="space-y-2 sm:space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                          <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
                        </div>
                        <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${isSubscriptionActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'}`}>
                          {isSubscriptionActive ? 'VIP Inclus' : 'Inclus'}
                        </span>
                      </div>
                      <div>
                        <h4 className="text-xs sm:text-sm font-black text-white group-hover:text-amber-400 transition-colors">
                          Préparation Entretien RH
                        </h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 sm:mt-1 line-clamp-2">
                          Questions ciblées, réponses clés & simulateur de pitch d'embauche.
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-slate-800/80 flex items-center text-[11px] sm:text-xs font-bold text-amber-400 gap-1">
                      <span>Simuler entretien</span>
                      <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                </div>
              </div>

              {/* RECENT DOCUMENTS SECTION */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-black text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 text-indigo-400" />
                    <span>Documents Récents ({documents.length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('documents')}
                    className="text-xs font-bold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                  >
                    Voir tout l'historique →
                  </button>
                </div>

                {documents.length === 0 ? (
                  <div className="p-8 rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3">
                    <FileText className="w-10 h-10 text-slate-600 mx-auto" />
                    <p className="text-xs text-slate-400">Vous n'avez pas encore généré de document.</p>
                    <button
                      type="button"
                      onClick={() => handleSelectTab('gen_cv')}
                      className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-md cursor-pointer hover:bg-indigo-500"
                    >
                      Créer mon premier CV ATS
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {documents.slice(0, 3).map((docItem) => (
                      <div
                        key={docItem.id}
                        className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between space-y-3 shadow-md hover:border-slate-700 transition-colors"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="font-bold text-indigo-400 uppercase tracking-wider">
                              {docItem.generationMode === 'letter_only' ? 'Lettre'
                                : docItem.generationMode === 'devis' ? 'Devis'
                                : docItem.generationMode === 'facture' ? 'Facture'
                                : 'CV Pro ATS'}
                            </span>
                            <span>{new Date(docItem.createdAt).toLocaleDateString('fr-FR')}</span>
                          </div>
                          <h4 className="text-sm font-bold text-white line-clamp-1">{docItem.title}</h4>
                        </div>

                        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPreviewDoc(docItem);
                                setPreviewTab(docItem.generationMode === 'letter_only' ? 'letter' : 'cv');
                                setTimeout(handleModalDownloadPDF, 100);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all cursor-pointer"
                              title="Télécharger PDF"
                            >
                              PDF
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDirectCardDocx(docItem)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all cursor-pointer"
                              title="Télécharger Word"
                            >
                              Word
                            </button>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleDocumentClick(docItem)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
                            title="Consulter le document en plein écran"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* PAYMENT & SECURITY REASSURANCE STRIP */}
              <div className="p-4 rounded-2xl bg-slate-900/60 border border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Paiement sécurisé garanti : Mobile Money Afrique & Cryptomonnaies (Money Fusion).</span>
                </div>
                <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold">Wave</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-orange-400 font-bold">Orange Money</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-teal-400 font-bold">Free / Moov</span>
                  <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-400 font-bold">Crypto USDT / SOL</span>
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 2: MES DOCUMENTS (HISTORY & DOWNLOADS)                                 */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'documents' && (
            <div className="space-y-6 animate-in fade-in">
              
              {/* Header & Filter bar */}
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 sm:gap-4 border-b border-slate-800 pb-3 sm:pb-4">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
                    <FileText className="w-4 h-4 sm:w-5 sm:h-5 text-indigo-400" />
                    <span>Répertoire de Mes Documents ({documents.length})</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    Tous vos CVs, Lettres, Factures et Devis générés et archivés en haute définition.
                  </p>
                </div>

                {/* Search input */}
                <div className="relative w-full md:w-64">
                  <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Rechercher un document..."
                    value={docSearchQuery}
                    onChange={(e) => setDocSearchQuery(e.target.value)}
                    className="w-full pl-8 sm:pl-9 pr-3 py-1.5 sm:py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder-slate-500 focus:outline-hidden focus:border-indigo-500"
                  />
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto pb-1 scrollbar-none [&::-webkit-scrollbar]:hidden">
                {[
                  { id: 'all', label: `Tous (${documents.length})` },
                  { id: 'cv', label: 'CVs ATS' },
                  { id: 'letter', label: 'Lettres de Motivation' },
                  { id: 'entretiens', label: 'Entretiens RH' },
                  { id: 'business', label: 'Factures & Devis' }
                ].map(pill => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setDocFilterType(pill.id)}
                    className={`px-2.5 py-1 sm:px-3.5 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                      docFilterType === pill.id
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              {/* Document Cards Grid */}
              {filteredDocuments.length === 0 ? (
                <div className="p-8 sm:p-12 rounded-2xl sm:rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3 sm:space-y-4">
                  <FileText className="w-10 h-10 sm:w-12 sm:h-12 text-slate-600 mx-auto" />
                  <div>
                    <h4 className="text-xs sm:text-sm font-bold text-white">Aucun document trouvé</h4>
                    <p className="text-[11px] sm:text-xs text-slate-400 mt-1">Créez votre premier document avec l'un de nos générateurs.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectTab('gen_cv')}
                    className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-md cursor-pointer hover:bg-indigo-500"
                  >
                    Générer un Document →
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
                  {filteredDocuments.map(docItem => {
                    const isInterviewDoc = !!docItem.interviewPrepData || (docItem.generationMode as any) === 'interview_prep';
                    const isBusinessDoc = docItem.generationMode === 'devis' || docItem.generationMode === 'facture' || docItem.generationMode === 'pack_business' || !!docItem.businessDocData;
                    const isFacture = docItem.generationMode === 'facture' || docItem.businessDocData?.type === 'facture';
                    const isDevis = docItem.generationMode === 'devis' || docItem.businessDocData?.type === 'devis';
                    const isPaid = docItem.businessDocData?.paymentStatus === 'PAID';
                    const quoteStatus = docItem.businessDocData?.quoteStatus || 'BROUILLON';
                    const isUnlocked = isAuthorizedForExport(docItem);

                    return (
                    <div
                      key={docItem.id}
                      className={`bg-slate-900 border ${isInterviewDoc ? 'border-indigo-500/40 hover:border-indigo-500/70' : isUnlocked ? 'border-slate-800 hover:border-emerald-500/50' : 'border-slate-800 hover:border-amber-500/50'} rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between space-y-3 sm:space-y-4 shadow-lg transition-all`}
                    >
                      <div 
                        className="space-y-2 cursor-pointer group"
                        onClick={() => handleDocumentClick(docItem)}
                        title={isUnlocked ? "Cliquer pour consulter et télécharger le document" : "Cliquer pour débloquer le document"}
                      >
                        <div className="flex items-center justify-between gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className={`text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-md ${
                              isInterviewDoc
                                ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                                : isDevis
                                ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                : isFacture
                                ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                                : docItem.generationMode === 'letter_only' ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                : 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/30'
                            }`}>
                              {isInterviewDoc ? 'Coaching Entretien RH'
                                : docItem.generationMode === 'letter_only' ? 'Lettre de Motivation'
                                : isDevis ? 'Devis Pro'
                                : isFacture ? 'Facture Client'
                                : 'CV Pro ATS'}
                            </span>

                            {/* Statut Débloqué / Verrouillé */}
                            {!isInterviewDoc && (
                              isUnlocked ? (
                                <span className="text-[9px] sm:text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1">
                                  <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                                  Débloqué
                                </span>
                              ) : (
                                <span className="text-[9px] sm:text-[10px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                                  <Lock className="w-2.5 h-2.5 text-amber-400" />
                                  À débloquer
                                </span>
                              )
                            )}

                            {/* Facture : Statut Règlement Rapide (PAYÉE / IMPAYÉE) */}
                            {isFacture && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleToggleDocPaymentStatus(docItem);
                                }}
                                className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black border transition-all cursor-pointer flex items-center gap-1 active:scale-95 ${
                                  isPaid 
                                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40 hover:bg-emerald-500/30' 
                                    : 'bg-amber-500/20 text-amber-300 border-amber-500/40 hover:bg-amber-500/30'
                                }`}
                                title="Cliquer pour basculer entre PAYÉE et IMPAYÉE"
                              >
                                {isPaid ? (
                                  <>
                                    <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />
                                    <span>PAYÉE</span>
                                  </>
                                ) : (
                                  <>
                                    <Clock className="w-2.5 h-2.5 text-amber-400" />
                                    <span>IMPAYÉE</span>
                                  </>
                                )}
                              </button>
                            )}

                            {/* Devis : Statut (Brouillon, En attente, Accepté, Refusé) */}
                            {isDevis && (
                              <select
                                value={quoteStatus}
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => handleUpdateDocQuoteStatus(docItem, e.target.value as any)}
                                className={`px-1.5 py-0.5 rounded text-[9px] sm:text-[10px] font-black border cursor-pointer bg-slate-950 ${
                                  quoteStatus === 'ACCEPTE'
                                    ? 'text-emerald-300 border-emerald-500/40'
                                    : quoteStatus === 'REFUSE'
                                    ? 'text-rose-300 border-rose-500/40'
                                    : quoteStatus === 'EN_ATTENTE'
                                    ? 'text-amber-300 border-amber-500/40'
                                    : 'text-slate-300 border-slate-700'
                                }`}
                                title="Modifier le statut du devis"
                              >
                                <option value="BROUILLON">Brouillon</option>
                                <option value="EN_ATTENTE">En attente</option>
                                <option value="ACCEPTE">Accepté</option>
                                <option value="REFUSE">Refusé</option>
                              </select>
                            )}
                          </div>

                          <span className="text-[10px] text-slate-400 font-mono">
                            {new Date(docItem.createdAt).toLocaleDateString('fr-FR')}
                          </span>
                        </div>

                        <h4 className="text-xs sm:text-sm font-black text-white line-clamp-1 group-hover:text-indigo-300 transition-colors">{docItem.title}</h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 line-clamp-1">
                          {docItem.formData?.personalInfo?.targetJob || docItem.businessDocData?.issuer?.companyName || 'Document Dokya'}
                        </p>

                        {/* Montant TTC pour les documents commerciaux */}
                        {isBusinessDoc && docItem.businessDocData && (
                          <div className="flex items-center justify-between text-[11px] sm:text-xs pt-1">
                            <span className="text-slate-400">Total :</span>
                            <span className="font-mono font-black text-white">
                              {(Number((docItem.businessDocData.items || []).reduce((sum, item) => sum + (Number(item.quantity || 0) * Number(item.unitPrice || 0)), 0)) || 0).toLocaleString('fr-FR')} {docItem.businessDocData.currency || 'FCFA'}
                            </span>
                          </div>
                        )}
                      </div>

                      <div className="pt-2.5 border-t border-slate-800/80 flex items-center justify-between gap-1.5 flex-wrap">
                        {isInterviewDoc ? (
                          <button
                            type="button"
                            onClick={() => {
                              if (onOpenInterviewPrepDocument) {
                                const prepData: InterviewPrepData = docItem.interviewPrepData || {
                                  id: docItem.id,
                                  candidateName: `${docItem.formData?.personalInfo?.firstName || ''} ${docItem.formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat Pro',
                                  targetJob: docItem.formData?.personalInfo?.targetJob || 'Poste Cible',
                                  targetCompany: docItem.formData?.targetCompany || '',
                                  createdAt: docItem.createdAt,
                                  pitch2Min: {
                                    hook: `Madame, Monsieur, fort d'un parcours dynamique en tant que ${docItem.formData?.personalInfo?.targetJob || 'professionnel'}, j'ai développé une solide expertise technique et managériale.`,
                                    careerHighlights: `Au fil de mes expériences, j'ai piloté des projets stratégiques et optimisé des processus clés.`,
                                    valueProposition: `Aujourd'hui, je souhaite mettre ma rigueur et mon dynamisme au service de vos objectifs.`,
                                    fullText: `Bonjour, je suis ${docItem.formData?.personalInfo?.firstName || 'Candidat'} ${docItem.formData?.personalInfo?.lastName || ''}. Fort d'une expérience confirmée dans le domaine de ${docItem.formData?.personalInfo?.targetJob || 'mon secteur'}, j'ai consolidé une expertise reconnue dans la gestion opérationnelle et le travail en équipe.`
                                  },
                                  questions: [],
                                  behavioralTips: [],
                                  suggestedQuestionsToAskRecruiter: []
                                };
                                onOpenInterviewPrepDocument(prepData);
                              }
                            }}
                            className="w-full sm:w-auto px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/30 transition-all cursor-pointer active:scale-95"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                            <span>Réviser l'Entretien 🎯</span>
                          </button>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {/* PDF */}
                            <button
                              type="button"
                              onClick={() => handleExportWithPaywallProtection(docItem, 'pdf')}
                              className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
                              title="Télécharger PDF"
                            >
                              <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              <span>PDF</span>
                            </button>

                            {/* Word */}
                            <button
                              type="button"
                              onClick={() => handleExportWithPaywallProtection(docItem, 'docx')}
                              className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 shadow-xs transition-all cursor-pointer active:scale-95"
                              title="Télécharger Word (.docx)"
                            >
                              <Download className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                              <span>Word</span>
                            </button>

                            {/* WhatsApp Direct Share (Strictement disponible après paiement) */}
                            {isUnlocked && (
                              <button
                                type="button"
                                onClick={() => handleShareWhatsApp(docItem)}
                                className="px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                                title="Partager directement sur WhatsApp"
                              >
                                <span className="text-[11px]">📲</span>
                                <span className="hidden sm:inline">WhatsApp</span>
                              </button>
                            )}

                            {/* Consulter le document du projet - Shortened label for mobile */}
                            <button
                              type="button"
                              onClick={() => handleDocumentClick(docItem)}
                              className="px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-[11px] sm:text-xs font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                              title="Consulter le document en plein écran"
                            >
                              <Eye className="w-3 h-3 text-indigo-400" />
                              <span>Consulter</span>
                            </button>
                          </div>
                        )}

                        <div className="flex items-center gap-1">
                          {/* Conversion Devis -> Facture si Devis */}
                          {isDevis && (
                            <button
                              type="button"
                              onClick={() => handleConvertDocQuote(docItem)}
                              className="px-2 py-1 rounded-xl bg-emerald-600/20 hover:bg-emerald-600 border border-emerald-500/40 text-emerald-300 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                              title="Convertir ce devis en Facture"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span className="hidden sm:inline">Convertir</span>
                            </button>
                          )}

                          {/* Bouton d'action Modifier */}
                          {!isInterviewDoc && (
                            <button
                              type="button"
                              onClick={() => handleEditAnyDocument(docItem)}
                              className="px-2 py-1 rounded-xl bg-indigo-600/20 hover:bg-indigo-600 border border-indigo-500/40 text-indigo-300 hover:text-white text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer active:scale-95"
                              title="Modifier dans l'Éditeur"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Modifier</span>
                            </button>
                          )}

                          {/* Supprimer */}
                          <button
                            type="button"
                            onClick={() => handleDeleteDoc(docItem.id)}
                            className="p-1.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                            title="Supprimer ce document"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                </div>
              )}

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: DOKYA BUSINESS (GESTION CLIENTS, STOCKS & SUIVI FINANCIER)          */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'business' || activeSidebarTab === 'clients' || activeSidebarTab === 'inventory' || activeSidebarTab === 'vendor_dashboard') && (
            <div className="space-y-6 animate-in fade-in">
              <DokyaBusinessView
                initialActiveTab={activeSidebarTab === 'inventory' ? 'inventory' : 'clients'}
                isVip={isSubscriptionActive}
                onOpenPricing={() => handleSelectTab('tarifs')}
                onOpenInvoiceGenerator={(customer, type, business) => {
                  if (onOpenInvoiceGenerator) {
                    onOpenInvoiceGenerator(customer, type, business);
                  } else if (onSelectService) {
                    onSelectService(type || 'facture');
                  }
                }}
                onLoadInvoiceToEditor={(invoiceDocData) => {
                  if (onLoadBusinessDocToEditor) {
                    onLoadBusinessDocToEditor(invoiceDocData);
                  }
                }}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: BOUTIQUE & LIENS DE VENTE (PRODUITS, RECHARTS & COMMANDES DOKYA)     */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'store' || activeSidebarTab === 'boutique' || activeSidebarTab === 'ventes') && (
            <div className="space-y-6 animate-in fade-in">
              <DokyaSellerStoreView
                profile={profile}
                isVip={isSubscriptionActive}
                onOpenPricing={() => handleSelectTab('tarifs')}
                onOpenPublicProduct={onOpenPublicProduct}
                onOpenPublicStore={onOpenPublicStore}
                onGenerateInvoiceForOrder={onGenerateInvoiceForOrder}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: ESPACE TÉLÉVENDEUR (DASHBOARD, OFFRES, COMMANDES & BADGE VIP)        */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'teleseller_dashboard' || activeSidebarTab === 'teleseller_offers' || activeSidebarTab === 'teleseller_order' || activeSidebarTab === 'teleseller_badge' || activeSidebarTab === 'marketplace') && (
            <div className="space-y-6 animate-in fade-in">
              {/* If on teleseller_dashboard, display an attractive KPI & quick access banner */}
              {activeSidebarTab === 'teleseller_dashboard' && (
                <div className="space-y-6">
                  {/* Hero banner for Teleseller */}
                  <div className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-r from-amber-950 via-slate-900 to-slate-950 border border-slate-800 p-5 sm:p-7 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30">
                          <Headphones className="w-3 h-3 text-amber-300" />
                          <span>Espace Télévendeur & Commissions</span>
                        </div>
                        <h1 className="text-xl sm:text-2xl font-black text-white">
                          Générez des commissions en vendant sans stock
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-400 max-w-xl">
                          Sélectionnez des produits réels dans le catalogue Dokya, enregistrez les coordonnées de vos acheteurs et encaissez vos commissions directement sur votre Dokya Wallet.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectTab('teleseller_offers')}
                          className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-xs font-black shadow-md cursor-pointer transition-all active:scale-95"
                        >
                          Catalogue d'offres →
                        </button>
                      </div>
                    </div>

                    {/* Quick 4-Action Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6 pt-5 border-t border-slate-800/80">
                      <div 
                        onClick={() => handleSelectTab('teleseller_offers')}
                        className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 cursor-pointer transition-all group"
                      >
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Catalogue</div>
                        <div className="text-xs font-black text-white group-hover:text-amber-300 transition-colors mt-0.5">Offres Produits</div>
                      </div>
                      <div 
                        onClick={() => handleSelectTab('teleseller_order')}
                        className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 cursor-pointer transition-all group"
                      >
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Clients</div>
                        <div className="text-xs font-black text-white group-hover:text-amber-300 transition-colors mt-0.5">Prise de commande</div>
                      </div>
                      <div 
                        onClick={() => handleSelectTab('teleseller_badge')}
                        className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 cursor-pointer transition-all group"
                      >
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Badge Certifié</div>
                        <div className="text-xs font-black text-white group-hover:text-amber-300 transition-colors mt-0.5">Pass VIP & Badges</div>
                      </div>
                      <div 
                        onClick={() => handleSelectTab('affiliation')}
                        className="p-3 rounded-xl bg-slate-900/90 border border-slate-800 hover:border-amber-500/50 cursor-pointer transition-all group"
                      >
                        <div className="text-[10px] font-bold text-slate-400 uppercase">Affiliation</div>
                        <div className="text-xs font-black text-white group-hover:text-amber-300 transition-colors mt-0.5">Parrainage (20%)</div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Render DokyaTelemarketerMarketplaceView */}
              <DokyaTelemarketerMarketplaceView
                profile={profile}
                onUpdateProfile={(updated) => setProfile(prev => ({ ...prev, ...updated }))}
                onOpenRecharge={() => setIsRechargeModalOpen(true)}
                userBalance={profile.balance ?? 0}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: AFFILIATION & PARRAINAGE (20% COMMISSION DIRECTE)                   */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'affiliation' && (
            <div className="space-y-6 animate-in fade-in">
              <DokyaAffiliateView
                profile={profile}
                onGoToTab={(tab) => setActiveSidebarTab(tab as any)}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB: ENTRETIENS (INTERVIEW PREPARATION & COACHING REPOSITORY)              */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'entretiens' && (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-4 border-b border-slate-800 pb-3 sm:pb-4">
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white flex items-center gap-1.5 sm:gap-2">
                    <Sparkles className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400" />
                    <span>Fiches de Préparation à l'Entretien RH</span>
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
                    Accédez à vos pitchs de 2 min, questions pièges décryptées et réponses modèles STAR.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectTab('gen_cv')}
                  className="px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer self-start sm:self-auto flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Nouveau CV / Coaching RH</span>
                </button>
              </div>

              {/* Information Banner */}
              <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-indigo-950/40 border border-indigo-500/30 flex items-start gap-2.5 sm:gap-3">
                <div className="p-1.5 sm:p-2 rounded-lg sm:rounded-xl bg-indigo-500/20 text-indigo-300 shrink-0">
                  <BookmarkCheck className="w-4 h-4 sm:w-5 sm:h-5" />
                </div>
                <div className="text-[11px] sm:text-xs space-y-0.5">
                  <p className="font-bold text-white">Espace de Révision 100% Persistant</p>
                  <p className="text-slate-300 leading-relaxed">
                    Vos fiches d'entretien sont sauvegardées automatiquement. Révisez-les sur votre téléphone ou ordinateur avant chaque entretien d'embauche.
                  </p>
                </div>
              </div>

              {/* List of Interview Prep Documents */}
              {(() => {
                const interviewDocs = documents.filter(d => !!d.interviewPrepData || (d.generationMode as any) === 'interview_prep' || d.generationMode === 'cv_only' || d.generationMode === 'full_pack');

                if (interviewDocs.length === 0) {
                  return (
                    <div className="p-8 sm:p-12 rounded-2xl sm:rounded-3xl bg-slate-900/60 border border-slate-800 text-center space-y-3 sm:space-y-4">
                      <Sparkles className="w-10 h-10 sm:w-12 sm:h-12 text-slate-600 mx-auto" />
                      <div>
                        <h4 className="text-xs sm:text-sm font-bold text-white">Aucune fiche d'entretien enregistrée</h4>
                        <p className="text-[11px] sm:text-xs text-slate-400 mt-1">
                          Créez votre CV avec l'IA pour débloquer automatiquement votre préparation personnalisée.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleSelectTab('gen_cv')}
                        className="px-3.5 py-2 sm:px-4 sm:py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-black shadow-md cursor-pointer hover:bg-indigo-500"
                      >
                        Générer un CV & Coaching RH →
                      </button>
                    </div>
                  );
                }

                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-5">
                    {interviewDocs.map((docItem) => {
                      const prep: InterviewPrepData = docItem.interviewPrepData || {
                        id: `PREP-${docItem.id}`,
                        candidateName: `${docItem.formData?.personalInfo?.firstName || ''} ${docItem.formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat Pro',
                        targetJob: docItem.formData?.personalInfo?.targetJob || 'Poste Cible',
                        targetCompany: docItem.formData?.targetCompany || '',
                        createdAt: docItem.createdAt,
                        pitch2Min: {
                          hook: `Madame, Monsieur, fort d'un parcours dynamique en tant que ${docItem.formData?.personalInfo?.targetJob || 'professionnel'}, j'ai développé une solide expertise technique.`,
                          careerHighlights: `Au fil de mes expériences, j'ai piloté des missions stratégiques et optimisé des processus clés.`,
                          valueProposition: `Aujourd'hui, je souhaite mettre ma rigueur et mes compétences au service de votre croissance.`,
                          fullText: `Bonjour, je suis ${docItem.formData?.personalInfo?.firstName || 'Candidat'} ${docItem.formData?.personalInfo?.lastName || ''}. Passionné par le domaine de ${docItem.formData?.personalInfo?.targetJob || 'mon secteur'}, j'ai consolidé une expertise reconnue dans la gestion de projets et la coordination d'équipe.`
                        },
                        questions: [
                          {
                            id: 'q-demo-1',
                            category: 'motivation',
                            categoryLabel: 'Motivation & Projet',
                            question: `Pourquoi postulez-vous pour ce poste de ${docItem.formData?.personalInfo?.targetJob || 'ce poste'} ?`,
                            recruiterIntent: 'Vérifier la cohérence de vos objectifs professionnels et votre compréhension des enjeux.',
                            suggestedAnswer: `Votre structure offre des défis stimulants en phase avec mon expertise. Je souhaite apporter une contribution concrète et rapide dès ma prise de fonction.`,
                            keyStrengthsToHighlight: ['Motivation ciblée', 'Proactivité', 'Esprit d\'équipe'],
                            pitfallsToAvoid: 'Donner une réponse vague ou centrée uniquement sur les avantages personnels.'
                          }
                        ],
                        behavioralTips: [
                          'Adoptez une posture ouverte et souriante dès l\'accueil.',
                          'Structurez vos exemples selon la méthode STAR (Situation, Tâche, Action, Résultat).',
                          'Prenez 2 secondes de réflexion avant de répondre aux questions complexes.'
                        ],
                        suggestedQuestionsToAskRecruiter: [
                          'Quelles seront les priorités stratégiques des 3 premiers mois pour ce poste ?',
                          'Comment est organisée l\'équipe au quotidien ?'
                        ],
                        questionsToAskRecruiter: [
                          'Quelles seront les priorités stratégiques des 3 premiers mois pour ce poste ?',
                          'Comment est organisée l\'équipe au quotidien ?'
                        ]
                      };

                      return (
                        <div
                          key={docItem.id}
                          className="bg-slate-900 border border-slate-800 hover:border-indigo-500/60 rounded-2xl sm:rounded-3xl p-3.5 sm:p-5 flex flex-col justify-between space-y-3 sm:space-y-4 shadow-lg transition-all"
                        >
                          <div className="space-y-2 sm:space-y-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[9px] sm:text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                <Sparkles className="w-2.5 h-2.5 text-amber-300" />
                                <span>Coaching RH Prêt</span>
                              </span>
                              <span className="text-[10px] text-slate-400 font-mono">
                                {new Date(docItem.createdAt).toLocaleDateString('fr-FR')}
                              </span>
                            </div>

                            <div>
                              <h4 className="text-xs sm:text-base font-black text-white truncate">
                                {prep.candidateName || docItem.title}
                              </h4>
                              <p className="text-[11px] sm:text-xs font-semibold text-indigo-300 mt-0.5 truncate">
                                {prep.targetJob || docItem.formData?.personalInfo?.targetJob || 'Poste Cible'}
                                {prep.targetCompany ? ` • ${prep.targetCompany}` : ''}
                              </p>
                            </div>

                            <div className="grid grid-cols-3 gap-1.5 sm:gap-2 pt-1 text-center">
                              <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg sm:rounded-xl p-1.5 sm:p-2">
                                <p className="text-[9px] sm:text-[10px] text-slate-400">Pitch Chrono</p>
                                <p className="text-[11px] sm:text-xs font-bold text-white">2 min</p>
                              </div>
                              <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg sm:rounded-xl p-1.5 sm:p-2">
                                <p className="text-[9px] sm:text-[10px] text-slate-400">Questions</p>
                                <p className="text-[11px] sm:text-xs font-bold text-white">{prep.questions?.length || 5}+ Q/R</p>
                              </div>
                              <div className="bg-slate-950/60 border border-slate-800/80 rounded-lg sm:rounded-xl p-1.5 sm:p-2">
                                <p className="text-[9px] sm:text-[10px] text-slate-400">Méthode</p>
                                <p className="text-[11px] sm:text-xs font-bold text-emerald-400">STAR</p>
                              </div>
                            </div>
                          </div>

                          <div className="pt-2 sm:pt-3 border-t border-slate-800 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                if (onOpenInterviewPrepDocument) {
                                  onOpenInterviewPrepDocument(prep);
                                }
                              }}
                              className="flex-1 py-2 px-3 sm:py-2.5 sm:px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-500 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/30 transition-all cursor-pointer active:scale-95"
                            >
                              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                              <span>Réviser l'Entretien 🎯</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleDeleteDoc(docItem.id)}
                              className="p-2 rounded-xl text-slate-500 hover:text-rose-400 hover:bg-rose-950/40 transition-colors cursor-pointer"
                              title="Supprimer la fiche"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 3: TARIFS & OFFRES (PRICING & OFFERS PAGE)                            */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'tarifs' && (
            <PricingOffersView
              userBalance={profile.balance ?? 3000}
              profile={profile}
              onSelectService={(srv) => {
                if (onSelectService) onSelectService(srv);
                else handleSelectTab(`gen_${srv}`);
              }}
              onSubscribePlan={(plan, price, title) => {
                setSubscriptionModalConfig({
                  isOpen: true,
                  planId: plan,
                  planTitle: title,
                  price: price
                });
              }}
              onOpenRecharge={() => setIsRechargeModalOpen(true)}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 4: MON ABONNEMENT (ACTIVE SUBSCRIPTION TRACKER)                       */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'subscription' && (
            <MySubscriptionView
              profile={profile}
              documents={documents}
              onGoToPricing={() => handleSelectTab('tarifs')}
              onGoToInvoices={() => handleSelectTab('invoices')}
              onSubscribePlan={(plan, price, title) => {
                setSubscriptionModalConfig({
                  isOpen: true,
                  planId: plan,
                  planTitle: title,
                  price: price
                });
              }}
              onOpenRecharge={() => setIsRechargeModalOpen(true)}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 4.5: HISTORIQUE DES FACTURES (DOKYA INVOICES & PURCHASES)             */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'invoices' || activeSidebarTab === 'factures' || activeSidebarTab === 'invoices_history') && (
            <InvoiceHistoryView
              profile={profile}
              transactions={transactions}
              onRefresh={handleRefreshAll}
              isLoading={isLoading}
              onGoToPricing={() => handleSelectTab('tarifs')}
              onOpenRecharge={() => setIsRechargeModalOpen(true)}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 5: MON PROFIL & PARAMETRES                                            */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'profile' && (
            <div className="space-y-4 sm:space-y-6 animate-in fade-in">
              
              {/* Save floating bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 p-3.5 sm:p-4 rounded-xl sm:rounded-2xl shadow-sm">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-white">Informations Personnelles & Parcours Professionnel</h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">Remplissez ces informations une fois pour toutes pour gagner du temps lors des créations.</p>
                </div>
                <button
                  onClick={handleSaveProfile}
                  disabled={isLoading}
                  type="button"
                  className="w-full sm:w-auto px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold shadow-md transition-all cursor-pointer flex items-center justify-center gap-2 active:scale-95 disabled:opacity-75"
                >
                  <Save className="w-4 h-4" />
                  <span>Enregistrer mon Profil</span>
                </button>
              </div>

              {saveSuccess && (
                <div className="p-3 sm:p-4 rounded-xl sm:rounded-2xl bg-emerald-950/80 border border-emerald-800 text-emerald-200 text-xs font-semibold flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>Profil Candidat enregistré avec succès !</span>
                </div>
              )}

              {/* Form Section: Personal Info */}
              <div className="bg-slate-900 border border-slate-800 rounded-2xl sm:rounded-3xl p-4 sm:p-6 space-y-3 sm:space-y-4">
                <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm border-b border-slate-800 pb-3">
                  <User className="w-4 h-4 text-indigo-400" />
                  <span>Coordonnées & Titre Professionnel</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Prénom *</label>
                    <input
                      type="text"
                      placeholder="Mamadou"
                      value={profile?.personalInfo?.firstName || ''}
                      onChange={(e) => handlePersonalInfoChange('firstName', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Nom de famille *</label>
                    <input
                      type="text"
                      placeholder="Diallo"
                      value={profile?.personalInfo?.lastName || ''}
                      onChange={(e) => handlePersonalInfoChange('lastName', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Poste / Métier Cible *</label>
                    <input
                      type="text"
                      placeholder="Chef de Projet Digital"
                      value={profile?.personalInfo?.targetJob || ''}
                      onChange={(e) => handlePersonalInfoChange('targetJob', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Email *</label>
                    <input
                      type="email"
                      placeholder="mamadou.diallo@email.com"
                      value={profile?.personalInfo?.email || profile?.email || ''}
                      onChange={(e) => handlePersonalInfoChange('email', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Téléphone *</label>
                    <input
                      type="tel"
                      placeholder="+221 77 123 45 67"
                      value={profile?.personalInfo?.phone || ''}
                      onChange={(e) => handlePersonalInfoChange('phone', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-300">Ville / Région</label>
                    <input
                      type="text"
                      placeholder="Dakar, Sénégal"
                      value={profile?.personalInfo?.city || ''}
                      onChange={(e) => handlePersonalInfoChange('city', e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white text-xs focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              {/* Form Section: Experiences */}
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                  <div className="flex items-center gap-2 text-indigo-400 font-bold text-sm">
                    <Briefcase className="w-4 h-4 text-indigo-400" />
                    <span>Expériences Professionnelles ({profile.experiences.length})</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddExperience}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Ajouter Expérience</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {profile.experiences.map((exp, idx) => (
                    <div key={exp.id} className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-indigo-400">Expérience #{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteExperience(exp.id)}
                          className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                        <input
                          type="text"
                          placeholder="Intitulé du poste"
                          value={exp.position}
                          onChange={(e) => handleUpdateExperience(exp.id, 'position', e.target.value)}
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Entreprise"
                          value={exp.company}
                          onChange={(e) => handleUpdateExperience(exp.id, 'company', e.target.value)}
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs"
                        />
                        <input
                          type="text"
                          placeholder="Période (ex: 2022 - Présent)"
                          value={exp.startDate}
                          onChange={(e) => handleUpdateExperience(exp.id, 'startDate', e.target.value)}
                          className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs"
                        />
                      </div>

                      <textarea
                        placeholder="Missions et réalisations clés..."
                        value={exp.description}
                        onChange={(e) => handleUpdateExperience(exp.id, 'description', e.target.value)}
                        rows={2}
                        className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-white text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>

            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 6: MON SOLDE WALLET & RECHARGES                                       */}
          {/* ========================================================================= */}
          {activeSidebarTab === 'wallet' && (
            <div className="space-y-6 animate-in fade-in">
              <div className="bg-gradient-to-r from-emerald-950 via-slate-900 to-indigo-950 border border-emerald-800/60 rounded-3xl p-6 sm:p-8 space-y-6 relative overflow-hidden shadow-2xl">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                  <div className="space-y-1">
                    <span className="text-xs font-extrabold uppercase tracking-widest text-emerald-400 flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      Compte Dokya Wallet
                    </span>
                    <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                      Solde Disponible : <span className="text-emerald-400">{formatPrice(profile.balance ?? 0)}</span>
                    </h3>
                    <p className="text-xs text-slate-300 max-w-xl leading-relaxed">
                      Utilisez votre solde pour débloquer vos documents en 1 clic ou activer un Pass VIP.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsRechargeModalOpen(true)}
                    className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white text-xs font-black shadow-xl shadow-emerald-600/30 transition-all cursor-pointer flex items-center gap-2 shrink-0 active:scale-95"
                  >
                    <Plus className="w-5 h-5" />
                    <span>Recharger Mon Solde</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 7: MES COMMANDES & SUIVI DES PAIEMENTS (ORDERS TRACKING VIEW)        */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'transactions' || activeSidebarTab === 'orders') && (
            <OrdersTrackingView
              transactions={transactions}
              documents={documents}
              profile={profile}
              onRefresh={handleRefreshAll}
              isLoading={isLoading}
              onOpenDocumentPreview={(doc) => handleDocumentClick(doc)}
              onOpenInterviewPrep={(prepData) => {
                if (onOpenInterviewPrepDocument) {
                  onOpenInterviewPrepDocument(prepData);
                }
              }}
              onOpenRechargeModal={() => setIsRechargeModalOpen(true)}
              onSelectService={(srv) => {
                if (onSelectService) onSelectService(srv);
                else handleSelectTab(`gen_${srv}`);
              }}
              onDirectExportPDF={handleDirectCardPDF}
              onDirectExportDocx={handleDirectCardDocx}
              onGoToInvoices={() => handleSelectTab('invoices')}
            />
          )}

          {/* ========================================================================= */}
          {/* TAB 8: CENTRE D'AIDE ET SUPPORT EN DIRECT (TCHAT HYBRIDE IA + HUMAIN)   */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'help' || activeSidebarTab === 'support') && (
            <div className="pt-2">
              <DokyaSupportChat
                currentUser={user}
                userProfile={profile}
                onBack={() => setActiveSidebarTab('dashboard_home')}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* TAB 9: PARAMÈTRES DU COMPTE & PRÉFÉRENCES (LANGUE, DEVISE, SÉCURITÉ, RÔLE) */}
          {/* ========================================================================= */}
          {(activeSidebarTab === 'settings' || activeSidebarTab === 'parametres') && (
            <div className="space-y-6 animate-in fade-in">
              <SettingsView
                profile={profile}
                onUpdateProfile={(updated) => {
                  setProfile(prev => ({ ...prev, ...updated }));
                }}
                userBalance={profile.balance ?? 0}
                onSwitchToTelemarketer={onSwitchToTelemarketer}
              />
            </div>
          )}

        </main>
      </div>

      {/* ========================================================================= */}
      {/* MODALS: PREVIEW, RECHARGE, SUBSCRIPTION & DOWNLOAD PAYMENT                */}
      {/* ========================================================================= */}

      {/* 1. DOCUMENT PREVIEW MODAL */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
          <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            
            {/* Modal Top Bar */}
            <div className="p-4 bg-slate-800/80 border-b border-slate-700 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-white">{previewDoc.title || 'Prévisualisation du Document'}</h3>
                <p className="text-xs text-slate-400">Généré le {new Date(previewDoc.createdAt).toLocaleDateString('fr-FR')}</p>
              </div>

              <div className="flex items-center gap-2">
                {onOpenInterviewPrepDocument && (previewDoc.generationMode === 'cv_only' || (previewDoc.generationMode as string) === 'full' || previewDoc.generationMode === 'full_pack') && (
                  <button
                    type="button"
                    onClick={() => {
                      const prepData: InterviewPrepData = previewDoc.interviewPrepData || {
                        id: `PREP-${previewDoc.id || Date.now()}`,
                        candidateName: `${previewDoc.formData?.personalInfo?.firstName || ''} ${previewDoc.formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat Pro',
                        targetJob: previewDoc.formData?.personalInfo?.targetJob || 'Poste Cible',
                        targetCompany: previewDoc.formData?.targetCompany || 'Entreprise Cible',
                        createdAt: new Date().toISOString(),
                        pitch2Min: {
                          hook: `Madame, Monsieur, fort d'un parcours dynamique et polyvalent en tant que ${previewDoc.formData?.personalInfo?.targetJob || 'professionnel'}, j'ai développé une solide expertise technique et managériale.`,
                          careerHighlights: `Au fil de mes expériences, j'ai piloté des projets stratégiques, encadré des équipes et optimisé des processus clés pour accroître significativement la performance opérationnelle.`,
                          valueProposition: `Aujourd'hui, je souhaite mettre ma réactivité, mon sens aigu de l'organisation et mon leadership au service des objectifs ambitieux de votre entreprise.`,
                          fullText: `Bonjour, je suis ${previewDoc.formData?.personalInfo?.firstName || 'Candidat'} ${previewDoc.formData?.personalInfo?.lastName || ''}. Titulaire d'une solide expérience dans le domaine de ${previewDoc.formData?.personalInfo?.targetJob || 'mon secteur'}, j'ai consolidé une expertise reconnue dans la gestion de projets et la coordination opérationnelle. Mon approche allie rigueur méthodique, force de proposition et esprit collaboratif. Rejoindre vos équipes représente l'opportunité idéale d'apporter une valeur ajoutée concrète et mesurable.`
                        },
                        questions: [
                          {
                            id: 'q-modal-1',
                            category: 'motivation',
                            categoryLabel: 'Motivation & Projet',
                            question: `Pourquoi souhaitez-vous rejoindre notre entreprise pour le poste de ${previewDoc.formData?.personalInfo?.targetJob || 'ce poste'} ?`,
                            recruiterIntent: 'Vérifier l\'intérêt réel, la connaissance de l\'entreprise et la cohérence du projet professionnel.',
                            suggestedAnswer: `Votre entreprise se distingue par son dynamisme et son exigence d'excellence. Mon expertise en gestion et mon orientation résultats me permettront de m'intégrer rapidement et de contribuer dès le premier jour à vos priorités stratégiques.`,
                            keyStrengthsToHighlight: ['Connaissance de l\'entreprise', 'Valeur ajoutée immédiate', 'Alignement des valeurs'],
                            pitfallsToAvoid: 'Donner une réponse générique interchangeable avec n\'importe quelle autre entreprise.'
                          },
                          {
                            id: 'q-modal-2',
                            category: 'comportementale',
                            categoryLabel: 'Méthode STAR - Résolution de Problème',
                            question: 'Pouvez-vous me décrire une situation où vous avez surmonté un défi complexe ?',
                            recruiterIntent: 'Évaluer votre capacité de résilience, de sang-froid et votre rigueur d\'analyse face aux imprévus.',
                            suggestedAnswer: `Face à un délai critique et des contraintes imprévues, j'ai restructuré les priorités d'action, mobilisé les parties prenantes et instauré un suivi quotidien serré. Cette coordination a permis de livrer le projet dans les temps tout en garantissant une qualité optimale.`,
                            keyStrengthsToHighlight: ['Leadership', 'Pragmatisme', 'Gestion du stress'],
                            pitfallsToAvoid: 'Rejeter la faute sur les collègues ou rester trop vague sur les actions personnelles.'
                          }
                        ],
                        behavioralTips: [
                          'Maintenez un contact visuel franc et chaleureux avec chacun de vos interlocuteurs.',
                          'Structurez systématiquement vos réponses selon la logique Situation, Tâche, Action, Résultat (STAR).',
                          'Parlez d\'une voix posée en marquant de courtes pauses pour valoriser vos propos clés.'
                        ],
                        suggestedQuestionsToAskRecruiter: [
                          'Quels sont les trois premiers défis prioritaires attendus pour la personne qui prendra ce poste ?',
                          'Comment définiriez-vous la culture interne et la dynamique de travail au sein de votre équipe ?',
                          'Quelles sont les perspectives d\'évolution à moyen terme associées à cette opportunité ?'
                        ],
                        questionsToAskRecruiter: [
                          'Quels sont les trois premiers défis prioritaires attendus pour la personne qui prendra ce poste ?',
                          'Comment définiriez-vous la culture interne et la dynamique de travail au sein de votre équipe ?',
                          'Quelles sont les perspectives d\'évolution à moyen terme associées à cette opportunité ?'
                        ],
                        strengthsSummary: [
                          'Excellente capacité d\'adaptation opérationnelle',
                          'Sens éprouvé de l\'organisation et du respect des délais',
                          'Communication fluide et leadership d\'équipe'
                        ]
                      };
                      setPreviewDoc(null);
                      onOpenInterviewPrepDocument(prepData);
                    }}
                    className="px-3 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
                    title="Ouvrir la Fiche d'Entretien RH associée"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                    <span className="hidden sm:inline">Coaching Entretien RH</span>
                  </button>
                )}

                {/* 📲 WHATSAPP DIRECT SHARE BUTTON (DISPONIBLE APRÈS PAIEMENT) */}
                {isAuthorizedForExport(previewDoc) && (
                  <button
                    type="button"
                    onClick={() => handleShareWhatsApp(previewDoc)}
                    className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 shadow-xs"
                    title="Partager / Envoyer sur WhatsApp"
                  >
                    <span className="text-sm">📲</span>
                    <span className="hidden sm:inline">WhatsApp</span>
                  </button>
                )}

                {!isAuthorizedForExport(previewDoc) && (
                  <button
                    onClick={() => {
                      setPaywallTargetDoc(previewDoc);
                      setPaywallTargetFormat('pdf');
                      setIsPaywallOpen(true);
                    }}
                    type="button"
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 via-teal-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-md active:scale-95 ring-2 ring-emerald-400/30"
                    title="Payer et débloquer pour télécharger"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-amber-300" />
                    <span>Payer ({formatPrice(1000)})</span>
                  </button>
                )}

                <button
                  onClick={() => handleExportWithPaywallProtection(previewDoc, 'pdf', true)}
                  disabled={isExportingPDF}
                  type="button"
                  className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-600 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>PDF</span>
                </button>

                <button
                  onClick={() => handleExportWithPaywallProtection(previewDoc, 'docx', true)}
                  disabled={isExportingDocx}
                  type="button"
                  className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Word</span>
                </button>

                <button
                  onClick={() => setPreviewDoc(null)}
                  type="button"
                  className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800 transition-all cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body Preview */}
            <div className="p-4 overflow-y-auto flex-1 bg-slate-950 flex justify-center relative">
              <div className="bg-slate-900/60 rounded-xl shadow-2xl p-2 sm:p-4 w-full flex justify-center overflow-x-auto relative">
                <A4PreviewContainer>
                  {previewDoc.generationMode === 'devis' || previewDoc.generationMode === 'facture' || previewDoc.generationMode === 'pack_business' ? (
                    <div id="modal-business-preview" className="w-[210mm] min-w-[210mm] max-w-[210mm]">
                      <DevisFactureTemplate data={previewDoc.businessDocData || (previewDoc.formData as any)} unlocked={isAuthorizedForExport(previewDoc)} />
                    </div>
                  ) : previewTab === 'cv' ? (
                    <div id="modal-cv-preview">
                      <CVTemplate formData={previewDoc.formData} aiData={previewDoc.aiData} unlocked={isAuthorizedForExport(previewDoc)} />
                    </div>
                  ) : (
                    <div id="modal-letter-preview">
                      <CoverLetterTemplate formData={previewDoc.formData} aiData={previewDoc.aiData} unlocked={isAuthorizedForExport(previewDoc)} />
                    </div>
                  )}
                </A4PreviewContainer>
              </div>
            </div>

          </div>
        </div>
      )}

      {/* 2. RECHARGE WALLET MODAL */}
      <RechargeWalletModal
        isOpen={isRechargeModalOpen}
        onClose={() => setIsRechargeModalOpen(false)}
        currentBalance={profile.balance ?? 0}
        userId={user?.uid || profile.uid}
        userEmail={user?.email || profile.email}
        userName={`${profile.personalInfo?.firstName || ''} ${profile.personalInfo?.lastName || ''}`.trim()}
        onRechargeSuccess={handleRechargeSuccess}
      />

      {/* 3. SUBSCRIPTION MODAL */}
      <SubscriptionModal
        isOpen={subscriptionModalConfig.isOpen}
        onClose={() => setSubscriptionModalConfig(prev => ({ ...prev, isOpen: false }))}
        planId={subscriptionModalConfig.planId}
        planTitle={subscriptionModalConfig.planTitle}
        price={subscriptionModalConfig.price}
        userBalance={profile.balance ?? 0}
        userId={user?.uid || profile.uid}
        userEmail={user?.email || profile.email}
        userName={`${profile.personalInfo?.firstName || ''} ${profile.personalInfo?.lastName || ''}`.trim()}
        isUserVip={isSubscriptionActive}
        onSuccess={handleSubscriptionSuccess}
        onOpenRecharge={() => {
          setSubscriptionModalConfig(prev => ({ ...prev, isOpen: false }));
          setIsRechargeModalOpen(true);
        }}
      />

      {/* 3.5. WATERMARK PAYWALL MODAL (300 XOF OU 4 300 XOF VIP) */}
      <WatermarkPaywallModal
        isOpen={isWatermarkModalOpen}
        onClose={() => setIsWatermarkModalOpen(false)}
        documentTitle={watermarkDocTitle}
        userBalance={profile.balance ?? 0}
        userCredits={profile.credits ?? 0}
        onSelectPayPerUse={async () => {
          setIsWatermarkModalOpen(false);
          const currentBal = profile.balance ?? 0;
          if (currentBal >= 300 && user?.uid && user.uid !== 'guest') {
            try {
              const res = await fetch('/api/payment', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  action: 'wallet_pay',
                  userId: user.uid,
                  itemType: 'pay_per_use',
                  price: 300,
                  amount: 300,
                  userEmail: user.email || 'candidat@dokya.site',
                  userName: `${profile.personalInfo?.firstName || ''} ${profile.personalInfo?.lastName || ''}`.trim() || 'Client Dokya'
                })
              });
              const data = await res.json().catch(() => ({}));
              if (res.ok && data.success) {
                const newBal = data.newBalance ?? Math.max(0, currentBal - 300);
                setProfile(prev => ({
                  ...prev,
                  balance: newBal,
                  plan: prev?.plan === 'vip' ? 'vip' : 'pay_per_use',
                  credits: (prev?.credits || 0) + 1
                }));
                return;
              }
            } catch (e) {
              console.warn('Erreur wallet pay:', e);
            }
          }
          setIsPaywallOpen(true);
        }}
        onSelectVip={() => {
          setIsWatermarkModalOpen(false);
          setSubscriptionModalConfig({
            isOpen: true,
            planId: 'monthly',
            planTitle: 'Pass VIP Illimité',
            price: 4300
          });
        }}
      />

      {/* 4. MODERN 3-TIER PAYWALL MODAL (Pass VIP / Business) */}
      <PaywallModal
        isOpen={isPaywallOpen}
        onClose={() => setIsPaywallOpen(false)}
        documentTitle={paywallTargetDoc?.title || 'Document Professionnel'}
        documentTypeLabel={
          paywallTargetDoc?.generationMode === 'letter_only' ? 'Lettre de Motivation' :
          paywallTargetDoc?.generationMode === 'facture' ? 'Facture' :
          paywallTargetDoc?.generationMode === 'devis' ? 'Devis' : 'CV Pro ATS'
        }
        targetDocId={paywallTargetDoc?.id}
        targetFormat={paywallTargetFormat}
        userBalance={profile.balance ?? 0}
        userId={user?.uid || profile.uid}
        userEmail={user?.email || profile.email}
        userName={`${profile.personalInfo?.firstName || ''} ${profile.personalInfo?.lastName || ''}`.trim()}
        onUnlocked={() => {
          if (paywallTargetDoc) {
            const targetId = paywallTargetDoc.id;
            setDocuments(prev => prev.map(d => d.id === targetId ? { ...d, isPaid: true, unlocked: true } : d));
            if (previewDoc && previewDoc.id === targetId) {
              setPreviewDoc(prev => prev ? { ...prev, isPaid: true, unlocked: true } : null);
            }
            setVictoryDocTitle(paywallTargetDoc.title || 'Document Professionnel');
            setIsVictoryModalOpen(true);

            const effectiveUid = user?.uid || profile.uid;
            if (effectiveUid) {
              createNotification(effectiveUid, {
                title: 'Document débloqué avec succès',
                message: `Votre document "${paywallTargetDoc.title || 'Document Professionnel'}" a été débloqué. Téléchargements PDF & Word sans filigrane disponibles.`,
                type: 'document',
                tabTarget: 'documents'
              }).catch(() => {});
            }
          }
        }}
        onDownloadAction={(format) => {
          if (paywallTargetDoc) {
            if (format === 'pdf') {
              setPreviewDoc(paywallTargetDoc);
              setPreviewTab(paywallTargetDoc.generationMode === 'letter_only' ? 'letter' : 'cv');
              setTimeout(handleModalDownloadPDF, 150);
            } else {
              handleDirectCardDocx(paywallTargetDoc);
            }
          }
        }}
        onBalanceUpdated={(newBal) => {
          setProfile(prev => ({ ...prev, balance: newBal }));
        }}
        onOpenRechargeModal={() => {
          setIsPaywallOpen(false);
          setIsRechargeModalOpen(true);
        }}
        documentData={paywallTargetDoc}
        contentData={paywallTargetDoc?.content || paywallTargetDoc}
      />

      {/* 5. VICTORY CELEBRATION MODAL */}
      <VictoryModal
        isOpen={isVictoryModalOpen}
        onClose={() => setIsVictoryModalOpen(false)}
        documentTitle={victoryDocTitle || paywallTargetDoc?.title || 'Document Professionnel'}
        onDownloadAction={(format) => {
          if (paywallTargetDoc) {
            if (format === 'pdf') {
              setPreviewDoc(paywallTargetDoc);
              setPreviewTab(paywallTargetDoc.generationMode === 'letter_only' ? 'letter' : 'cv');
              setTimeout(handleModalDownloadPDF, 150);
            } else {
              handleDirectCardDocx(paywallTargetDoc);
            }
          }
        }}
        onViewDocumentAction={() => {
          setIsVictoryModalOpen(false);
          if (paywallTargetDoc) {
            if (onOpenDedicatedPreview) {
              onOpenDedicatedPreview(paywallTargetDoc);
            } else {
              setPreviewDoc(paywallTargetDoc);
            }
          }
        }}
        actionButtonLabel="Consulter mon document"
      />


    </div>
  );
};
