import React, { useState, useEffect, useRef } from 'react';
import { 
  CVFormData, 
  AIOptimizedData, 
  CandidateProfile, 
  SavedUserDocument, 
  BusinessDocData, 
  TemplateStyle,
  CoverLetterType,
  InterviewPrepData,
  UserSubscription,
  isUserVipActive,
  isUserVip,
  getDocumentDownloadPermission,
  Customer,
  StoreOrder,
  SellerStoreProfile,
  BusinessDocItem,
  DokyaSpace
} from './types';
import { fetchStoreOrderById, fetchSellerStore } from './lib/storeService';
import { SAMPLE_CV_DATA } from './data/sampleData';
import { Header } from './components/Header';
import { LandingPage } from './components/LandingPage';
import { TemplatesView } from './components/TemplatesView';
import { StepForm } from './components/StepForm';
import { LetterEditorForm } from './components/LetterEditorForm';
import { CandidateDashboard } from './components/CandidateDashboard';
import { DokyaHubView } from './components/DokyaHubView';
import { DokyaTelemarketerPortal } from './components/DokyaTelemarketerPortal';
import { PaymentModal } from './components/PaymentModal';
import { PaywallModal } from './components/PaywallModal';
import { WatermarkPaywallModal } from './components/WatermarkPaywallModal';
import { RechargeWalletModal } from './components/RechargeWalletModal';
import { DevisFactureForm } from './components/DevisFactureForm';
import { DocumentDedicatedPreview } from './components/DocumentDedicatedPreview';
import { CVTemplateGallery } from './components/CVTemplateGallery';
import { BusinessDocTemplateGallery } from './components/BusinessDocTemplateGallery';
import { LetterTemplateGallery } from './components/LetterTemplateGallery';
import { InterviewPrepOfferModal } from './components/InterviewPrepOfferModal';
import { InterviewPrepView } from './components/InterviewPrepView';
import { AuthModal } from './components/AuthModal';
import { VictoryModal } from './components/VictoryModal';
import { downloadElementAsPDF } from './lib/pdfUtils';
import { exportCVToDocx, exportLetterToDocx, exportBusinessDocToDocx } from './lib/exportUtils';
import { auth, db, saveUserDocument, saveTransactionRecord, subscribeToUserProfile, fetchUserData, refetchProfile, initializeUserAccountDoc, saveBusinessInvoice, getLocalProfileKey, getLocalTransactionsKey, getLocalDocumentsKey, createNotification, decrementUserCredit } from './lib/firebase';
import { doc, getDoc, setDoc, increment, arrayUnion } from 'firebase/firestore';
import { initAffiliateTracking } from './lib/referralTracking';
import { onAuthStateChanged, User as FirebaseUser, signOut } from 'firebase/auth';
import { generateCVWithGemini, generateInterviewPrepWithGemini } from './lib/geminiService';
import { isAdminEmail } from './lib/adminAuth';

import { 
  CheckCircle2, ArrowLeft,
  FileCheck, Receipt, Eye, FolderHeart, PlusCircle, X, ShieldCheck,
  Layers, Sparkles
} from 'lucide-react';

export const createEmptyCVFormData = (): CVFormData => ({
  generationMode: 'cv_only',
  personalInfo: {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    address: '',
    city: 'Dakar',
    country: 'Sénégal',
    targetJob: ''
  },
  experiences: [],
  education: [],
  skills: [{ category: 'Compétences Principales', skills: [] }],
  languages: [{ name: 'Français', level: 'Bilingue / Maternelle' }],
  templateStyle: 'moderne',
  themeColor: '#4f46e5'
});

export const createEmptyBusinessDocData = (type: 'devis' | 'facture' = 'devis'): BusinessDocData => ({
  type,
  docNumber: `${type === 'devis' ? 'DEV' : 'FAC'}-${new Date().getFullYear()}-001`,
  issueDate: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  validityDays: 30,
  issuer: {
    name: '',
    companyName: '',
    ninea: '',
    rc: '',
    phone: '',
    email: '',
    address: '',
    city: 'Dakar',
    country: 'Sénégal'
  },
  client: {
    name: '',
    companyName: '',
    phone: '',
    email: '',
    address: '',
    city: 'Dakar',
    country: 'Sénégal'
  },
  items: [
    { id: '1', description: '', quantity: 1, unitPrice: 0, total: 0 }
  ],
  applyVat: true,
  vatRate: 18,
  discountPercent: 0,
  paymentInfo: {
    waveNumber: '',
    orangeMoneyNumber: '',
    bankName: '',
    ibanOrRib: ''
  },
  currency: 'FCFA'
});

export type MainAppView = 
  | 'hub'
  | 'landing'
  | 'auth'
  | 'dashboard'
  | 'telemarketer'
  | 'templates'
  | 'cv_gallery'
  | 'cv'
  | 'cv_preview'
  | 'letter_gallery'
  | 'letter'
  | 'letter_preview'
  | 'devis_gallery'
  | 'devis'
  | 'devis_preview'
  | 'facture_gallery'
  | 'facture'
  | 'facture_preview'
  | 'pack_business_gallery'
  | 'pack_business'
  | 'pack_business_preview'
  | 'interview_prep'
  | 'tarifs'
  | 'subscription'
  | 'help'
  | 'support';

interface AppProps {
  onOpenAdmin?: () => void;
  onOpenPublicProduct?: (slug: string) => void;
  onOpenPublicStore?: (username: string) => void;
}

export default function App({ onOpenAdmin, onOpenPublicProduct, onOpenPublicStore }: AppProps = {}) {
  // Authentication status
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(auth.currentUser);

  // Form State
  const [formData, setFormData] = useState<CVFormData>(createEmptyCVFormData);
  const [businessDocData, setBusinessDocData] = useState<BusinessDocData>(() => createEmptyBusinessDocData('devis'));
  const [aiData, setAiData] = useState<AIOptimizedData | null>(null);
  const [interviewPrepData, setInterviewPrepData] = useState<InterviewPrepData | null>(null);

  // Interview prep offer modal
  const [isInterviewOfferOpen, setIsInterviewOfferOpen] = useState<boolean>(false);
  const [isGeneratingInterviewPrep, setIsGeneratingInterviewPrep] = useState<boolean>(false);

  // Pay-per-document state strictly attached to the current document being crafted
  const [isCurrentDocPaid, setIsCurrentDocPaid] = useState<boolean>(false);
  const [userSubscription, setUserSubscription] = useState<UserSubscription | null>(null);
  const isVip = isUserVipActive(userSubscription);
  const [currentDocId, setCurrentDocId] = useState<string>(() => `DOC-${Date.now()}`);

  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Service for templates view
  const [templatesService, setTemplatesService] = useState<'cv' | 'letter' | 'devis' | 'facture' | 'pack_business'>('cv');

  // Candidate/Telemarketer profile state for dedicated portals
  const [userProfile, setUserProfile] = useState<CandidateProfile>(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid && currentUid !== 'guest') {
      try {
        const saved = localStorage.getItem(`dokya_candidate_profile_${currentUid}`);
        if (saved) return JSON.parse(saved);
      } catch (_e) {}
    }
    return {
      uid: currentUid || 'guest',
      email: auth.currentUser?.email || '',
      displayName: auth.currentUser?.displayName || 'Télévendeur Pro',
      personalInfo: {
        firstName: '',
        lastName: '',
        email: auth.currentUser?.email || '',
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
      skills: [],
      languages: [],
      credits: 0,
      balance: 0,
      subscriptionStatus: 'free',
      updatedAt: new Date().toISOString()
    };
  });

  useEffect(() => {
    if (currentUser?.uid) {
      const unsub = subscribeToUserProfile(currentUser.uid, (p) => {
        setUserProfile(prev => ({
          ...prev,
          ...p,
          balance: p.walletBalance ?? p.balance ?? prev.balance ?? 0
        }));
      });
      return () => unsub();
    }
  }, [currentUser?.uid]);

  // Pack specific sub-switchers
  const [packBusinessSubTab, setPackBusinessSubTab] = useState<'devis' | 'facture'>('devis');

  const [isEditingDirectly, setIsEditingDirectly] = useState<boolean>(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState<boolean>(false);
  const [isGeneratingDocx, setIsGeneratingDocx] = useState<boolean>(false);

  // User Wallet Balance - Real-time synchronization with Firestore (starts at 0 FCFA)
  const [userBalance, setUserBalance] = useState<number>(() => {
    const currentUid = auth.currentUser?.uid;
    if (currentUid && currentUid !== 'guest') {
      try {
        const saved = localStorage.getItem(getLocalProfileKey(currentUid));
        if (saved) {
          const parsed = JSON.parse(saved);
          if (typeof parsed.walletBalance === 'number') return parsed.walletBalance;
          if (typeof parsed.balance === 'number') return parsed.balance;
        }
      } catch (e) { /* ignore */ }
    }
    return 0;
  });

  // Modal states
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState<boolean>(false);
  const [paymentDocType, setPaymentDocType] = useState<'cv' | 'letter' | 'devis' | 'facture' | 'pack_business'>('cv');
  const [paymentDocTitle, setPaymentDocTitle] = useState<string>('');
  const [paymentDocTypeLabel, setPaymentDocTypeLabel] = useState<string>('CV Pro ATS');
  const [paymentPrice, setPaymentPrice] = useState<number>(1.99);
  const [paywallRestrictionReason, setPaywallRestrictionReason] = useState<any>('compare');
  const [isRechargeModalOpen, setIsRechargeModalOpen] = useState<boolean>(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState<boolean>(false);
  const [authModalInitialMode, setAuthModalInitialMode] = useState<'login' | 'signup'>('login');
  const [isVictoryModalOpen, setIsVictoryModalOpen] = useState<boolean>(false);
  const [victoryDocTitle, setVictoryDocTitle] = useState<string>('');
  const [isWatermarkModalOpen, setIsWatermarkModalOpen] = useState<boolean>(false);
  const [watermarkDocTitle, setWatermarkDocTitle] = useState<string>('Document Dokya');

  // -------------------------------------------------------------
  // Initial View Determination & URL Sync
  // -------------------------------------------------------------
  const [activeTab, setActiveTab] = useState<MainAppView>(() => {
    if (typeof window !== 'undefined') {
      const hash = window.location.hash.toLowerCase();
      const pathname = window.location.pathname.toLowerCase();
      const searchParams = new URLSearchParams(window.location.search);
      const user = auth.currentUser;

      // 1-Click Invoice Generation Route (?orderId=... or /dashboard/factures/create)
      if (searchParams.get('orderId') || pathname.includes('/factures/create') || pathname.includes('/facture') || hash.includes('orderid=')) {
        return 'facture';
      }

      if (pathname.includes('/app/career') || hash === '#career') {
        return 'dashboard';
      }
      if (pathname.includes('/app/vendor') || hash === '#vendor') {
        return 'dashboard';
      }
      if (pathname.includes('/app/teleseller') || hash === '#teleseller') {
        return 'dashboard';
      }

      if (hash === '#hub' || pathname === '/hub') {
        return user ? 'hub' : 'landing';
      }

      if (hash === '#televendeur' || hash === '#telemarketer' || pathname === '/televendeur' || pathname === '/telemarketer' || searchParams.get('mode') === 'televendeur') {
        return 'telemarketer';
      }

      if (hash === '#landing' || pathname === '/') {
        return user ? 'hub' : 'landing';
      }
      if (pathname === '/app' || pathname === '/app/' || hash === '#app') {
        return user ? 'hub' : 'landing';
      }
      if (hash === '#auth' || pathname === '/auth') {
        return user ? 'hub' : 'landing';
      }
      if (hash === '#dashboard' || pathname === '/dashboard') {
        return user ? 'dashboard' : 'landing';
      }
      if (hash === '#templates' || pathname === '/templates') {
        return user ? 'templates' : 'landing';
      }
      if (hash === '#editor' || pathname === '/editor') {
        return user ? 'cv' : 'landing';
      }
      if (hash === '#tarifs' || pathname === '/tarifs') {
        return 'tarifs';
      }
      if (hash === '#subscription' || pathname === '/subscription') {
        return 'subscription';
      }
      if (pathname.startsWith('/documents/')) {
        return 'dashboard';
      }
      if (pathname === '/documents' || hash === '#documents') {
        return user ? 'dashboard' : 'landing';
      }
    }
    return auth.currentUser ? 'hub' : 'landing';
  });

  // Active space state for the 3 universes (career, vendor, teleseller)
  const [selectedSpace, setSelectedSpace] = useState<DokyaSpace>(() => {
    if (typeof window !== 'undefined') {
      const pathname = window.location.pathname.toLowerCase();
      const hash = window.location.hash.toLowerCase();
      if (pathname.includes('/teleseller') || hash.includes('teleseller') || hash.includes('televendeur')) return 'teleseller';
      if (pathname.includes('/vendor') || hash.includes('vendor') || pathname.includes('/store') || pathname.includes('/boutique')) return 'vendor';
      if (pathname.includes('/career') || hash.includes('career')) return 'career';
      const saved = localStorage.getItem('dokya_active_space') as DokyaSpace;
      if (saved && ['career', 'vendor', 'teleseller'].includes(saved)) return saved;
    }
    return 'career';
  });

  const handleSelectSpaceFromHub = (space: DokyaSpace) => {
    setSelectedSpace(space);
    if (typeof window !== 'undefined') {
      localStorage.setItem('dokya_active_space', space);
      window.history.pushState(null, '', `/app/${space}`);
    }
    setActiveTab('dashboard');
  };

  const handleReturnToHub = () => {
    setActiveTab('hub');
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/hub');
    }
  };

  // Support direct access to /documents and /documents/:docId
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const pathname = window.location.pathname;
    if (pathname.startsWith('/documents/')) {
      const routeDocId = pathname.replace(/^\/documents\//, '').split(/[?#/]/)[0];
      if (routeDocId) {
        getDoc(doc(db, 'user_documents', routeDocId)).then((snap) => {
          if (snap.exists()) {
            const data: any = snap.data();
            const isUnlocked = data.isUnlocked === true || data.status === 'UNLOCKED' || data.isPaid === true || data.unlocked === true;
            setCurrentDocId(routeDocId);
            if (data.formData) setFormData(data.formData);
            if (data.aiData) setAiData(data.aiData);
            if (data.businessDocData) setBusinessDocData(data.businessDocData);

            const effectiveType = data.type || data.documentType || data.generationMode;
            if (effectiveType === 'letter' || effectiveType === 'letter_only') {
              setActiveTab('letter_preview');
            } else if (effectiveType === 'devis') {
              setActiveTab('devis_preview');
            } else if (effectiveType === 'facture') {
              setActiveTab('facture_preview');
            } else if (effectiveType === 'pack_business') {
              setActiveTab('pack_business_preview');
            } else {
              setActiveTab('cv_preview');
            }

            if (isUnlocked) {
              setIsCurrentDocPaid(true);
            } else {
              setIsCurrentDocPaid(false);
              setPaymentDocTitle(data.title || 'Document Professionnel');
              setIsPaymentModalOpen(true);
            }
          }
        }).catch(err => console.warn('[Route /documents/:id load error]:', err));
      }
    } else if (pathname === '/documents') {
      setActiveTab('dashboard');
    }
  }, []);

  // 1-Click Action: Génération de facture à partir d'une commande boutique
  const handleGenerateInvoiceFromOrder = (order: StoreOrder, storeProfile?: SellerStoreProfile | null) => {
    const shortNum = order.id.replace(/^CMD-/, '') || String(Math.floor(1000 + Math.random() * 9000));
    const currentYear = new Date().getFullYear();
    const uniqueDocNumber = `FACT-${currentYear}-${shortNum}`;
    const today = new Date().toISOString().split('T')[0];
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    // Read stored profile
    let currentProfile: any = {};
    if (auth.currentUser) {
      try {
        const raw = localStorage.getItem(getLocalProfileKey(auth.currentUser.uid));
        if (raw) currentProfile = JSON.parse(raw);
      } catch (_e) {}
    }

    // ÉMETTEUR (Vendeur) : Nom de l'entreprise/boutique, Téléphone, Email, Adresse, Logo
    const issuerName = storeProfile?.storeName || currentProfile?.displayName || 'Ma Boutique Dokya';
    const issuerPhone = storeProfile?.phone || storeProfile?.whatsappNumber || currentProfile?.personalInfo?.phone || '';
    const issuerEmail = storeProfile?.email || currentProfile?.email || auth.currentUser?.email || '';
    const issuerCity = storeProfile?.city || currentProfile?.personalInfo?.city || 'Dakar';
    const issuerCountry = storeProfile?.country || currentProfile?.personalInfo?.country || 'Sénégal';
    const issuerAddress = storeProfile?.city 
      ? `${storeProfile.city}${storeProfile.country ? ', ' + storeProfile.country : ''}` 
      : (currentProfile?.personalInfo?.address || 'Dakar, Sénégal');
    const issuerLogo = storeProfile?.logoUrl || '';

    // DESTINATAIRE (Client) : Nom du client, Téléphone WhatsApp, Adresse de livraison
    const clientName = order.buyerName || 'Client Dokya';
    const clientPhone = order.buyerPhone || '';
    const clientAddress = order.buyerAddress || 'Dakar';

    // ARTICLES : Nom du produit/service commandé, Quantité, Prix unitaire en FCFA, Total
    const qty = Math.max(1, order.quantity || 1);
    const unitPrice = order.productPrice || Math.round((order.totalAmount || 0) / qty);
    const totalItem = order.totalAmount || (unitPrice * qty);
    const items: BusinessDocItem[] = [
      {
        id: `item-${Date.now()}`,
        description: order.productTitle || 'Produit commandé',
        quantity: qty,
        unitPrice: unitPrice,
        total: totalItem,
        productId: order.productId
      }
    ];

    const invoiceData: BusinessDocData = {
      id: `DOC-FACT-${order.id}`,
      type: 'facture',
      docNumber: uniqueDocNumber,
      issueDate: today,
      dueDate: dueDate,
      validityDays: 15,
      currency: order.currency || 'FCFA',
      applyVat: false,
      vatRate: 0,
      discountPercent: 0,
      orderId: order.id,
      paymentStatus: (order.status === 'delivered' || order.status === 'validated') ? 'PAID' : 'UNPAID',
      issuer: {
        name: issuerName,
        companyName: issuerName,
        phone: issuerPhone,
        email: issuerEmail,
        address: issuerAddress,
        city: issuerCity,
        country: issuerCountry,
        logoUrl: issuerLogo
      },
      client: {
        name: clientName,
        companyName: clientName,
        phone: clientPhone,
        email: '',
        address: clientAddress,
        city: clientAddress.split(',')[0]?.trim() || 'Dakar',
        country: 'Sénégal'
      },
      items: items,
      paymentInfo: {
        waveNumber: storeProfile?.whatsappNumber || storeProfile?.phone || '',
        orangeMoneyNumber: storeProfile?.phone || '',
        bankName: '',
        ibanOrRib: ''
      },
      notes: order.buyerNotes 
        ? `Notes de commande : ${order.buyerNotes}` 
        : `Facture établie suite à la commande boutique n° ${order.id} livrée à ${order.buyerAddress}`
    };

    setBusinessDocData(invoiceData);
    setIsCurrentDocPaid(true); // Always unlocked for seller managing own store
    setActiveTab('facture');
    setSuccessMessage(`Facture pour la commande #${order.id} générée et pré-remplie avec succès !`);
    setTimeout(() => setSuccessMessage(null), 4500);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Intercepte le paramètre orderId dans l'URL pour pré-remplir la facture en 1-clic
  useEffect(() => {
    const handleCheckOrderIdInUrl = async () => {
      if (typeof window === 'undefined') return;
      const searchParams = new URLSearchParams(window.location.search);
      let orderId = searchParams.get('orderId');

      if (!orderId && window.location.hash.includes('orderId=')) {
        const hashQuery = window.location.hash.split('?')[1] || '';
        orderId = new URLSearchParams(hashQuery).get('orderId');
      }

      if (!orderId && window.location.pathname.includes('/factures/create')) {
        const pathParams = new URLSearchParams(window.location.search);
        orderId = pathParams.get('orderId');
      }

      if (orderId) {
        try {
          const order = await fetchStoreOrderById(orderId);
          if (order) {
            let storeProfile: SellerStoreProfile | null = null;
            if (order.sellerUsername || order.sellerId) {
              const res = await fetchSellerStore(order.sellerUsername || order.sellerId);
              storeProfile = res.profile;
            }
            handleGenerateInvoiceFromOrder(order, storeProfile);
          }
        } catch (err) {
          console.warn('[App] Erreur lors de la récupération de la commande orderId:', err);
        }
      }
    };

    handleCheckOrderIdInUrl();

    const handleCustomOrderInvoiceEvent = (e: any) => {
      if (e.detail?.order) {
        handleGenerateInvoiceFromOrder(e.detail.order, e.detail.storeProfile);
      }
    };

    window.addEventListener('popstate', handleCheckOrderIdInUrl);
    window.addEventListener('hashchange', handleCheckOrderIdInUrl);
    window.addEventListener('dokya:generate-invoice-from-order', handleCustomOrderInvoiceEvent);

    return () => {
      window.removeEventListener('popstate', handleCheckOrderIdInUrl);
      window.removeEventListener('hashchange', handleCheckOrderIdInUrl);
      window.removeEventListener('dokya:generate-invoice-from-order', handleCustomOrderInvoiceEvent);
    };
  }, []);

  // Clean stale storage
  useEffect(() => {
    try {
      localStorage.removeItem('cv_form_data');
      localStorage.removeItem('business_doc_data');
      localStorage.removeItem('cv_ai_data');
      localStorage.removeItem('senegal_cv_paid_docs');
    } catch (_e) {}
  }, []);

  // Handle user Sign Out with direct redirection to Landing Page
  const handleSignOut = async () => {
    try {
      await signOut(auth);
    } catch (e) {
      console.warn('Sign out error:', e);
    }
    setCurrentUser(null);
    navigateToView('landing');
  };

  // Listen to Firebase Auth state & subscribe in real-time to Firestore user profile (wallet balance & subscription)
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      if (user) {
        // Ensure user document exists in Firestore (0 FCFA default)
        initializeUserAccountDoc(user).catch(e => console.warn('User doc init error:', e));

        // Subscribe to real-time profile balance updates
        if (unsubProfile) unsubProfile();
        unsubProfile = subscribeToUserProfile(user.uid, (liveProfile) => {
          if (typeof liveProfile.walletBalance === 'number') {
            setUserBalance(liveProfile.walletBalance);
          }
          if (liveProfile.subscription) {
            setUserSubscription(liveProfile.subscription);
          }
        });

        // If user just logged in and was on landing or auth, navigate to hub
        if (activeTab === 'landing' || activeTab === 'auth') {
          setActiveTab('hub');
          if (typeof window !== 'undefined') {
            window.history.pushState(null, '', '/hub');
          }
        }
      } else {
        if (unsubProfile) {
          unsubProfile();
          unsubProfile = null;
        }
        setUserBalance(0);
        setUserSubscription(null);
        // When user logs out / is logged out, redirect immediately to landing page
        if (activeTab !== 'landing') {
          setActiveTab('landing');
          if (typeof window !== 'undefined') {
            window.location.hash = 'landing';
          }
        }
      }
    });

    return () => {
      unsubAuth();
      if (unsubProfile) unsubProfile();
    };
  }, [activeTab]);

  // Handle URL Hash synchronization
  const navigateToView = (view: MainAppView, serviceContext?: 'cv' | 'letter' | 'devis' | 'facture' | 'pack_business') => {
    // Auth Guard for protected views
    const protectedViews: MainAppView[] = [
      'hub', 'dashboard', 'telemarketer', 'templates', 'cv', 'cv_preview', 'letter', 'letter_preview',
      'devis', 'devis_preview', 'facture', 'facture_preview', 'pack_business',
      'pack_business_preview'
    ];

    // Check either auth.currentUser or React state currentUser
    const isAuthUser = !!auth.currentUser || !!currentUser;

    if (protectedViews.includes(view) && !isAuthUser) {
      setAuthModalInitialMode('signup');
      setIsAuthModalOpen(true);
      setErrorMessage("Veuillez vous connecter ou créer un compte pour accéder à cette fonctionnalité.");
      setTimeout(() => setErrorMessage(null), 5000);
      return;
    }

    if (serviceContext) {
      setTemplatesService(serviceContext);
    }

    setActiveTab(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Sync hash in browser without full reload
    if (typeof window !== 'undefined') {
      if (view === 'landing') window.location.hash = 'landing';
      else if (view === 'hub') window.location.hash = 'hub';
      else if (view === 'dashboard') window.location.hash = 'dashboard';
      else if (view === 'templates') window.location.hash = `templates${serviceContext ? `?service=${serviceContext}` : ''}`;
      else if (view === 'cv' || view === 'letter' || view === 'devis' || view === 'facture' || view === 'pack_business') window.location.hash = 'editor';
      else if (view === 'tarifs') window.location.hash = 'tarifs';
      else if (view === 'subscription') window.location.hash = 'subscription';
      else if (view === 'telemarketer') window.location.hash = 'televendeur';
    }
  };

  // Ensemble mémorisé pour éviter tout double traitement lors du cycle de vie du composant
  const processedPaymentTokensRef = useRef<Set<string>>(new Set<string>());

  // Traitement sécurisé du retour après paiement Money Fusion (Return URL)
  // RÈGLE D'OR : Aucun solde n'est crédité en local côté client.
  // La page interroge le serveur (/api/moneyfusion/verify) et synchronise le solde certifié depuis Firestore.
  useEffect(() => {
    if (typeof window === 'undefined') return;

    try {
      const searchParams = new URLSearchParams(window.location.search);
      let status = searchParams.get('status') || '';
      let paymentParam = searchParams.get('payment') || '';
      let token = searchParams.get('token') || searchParams.get('paymentId') || searchParams.get('orderId') || '';
      let reference = searchParams.get('reference') || searchParams.get('orderReference') || searchParams.get('ref') || searchParams.get('transactionId') || '';
      let amountParam = Number(searchParams.get('amount') || 0);
      let returnDocId = searchParams.get('docId') || '';
      let returnPlan = searchParams.get('plan') || '';
      let returnType = searchParams.get('type') || '';

      // Traitement et détection automatique du code de parrainage (?ref=CODE)
      const detectedAffiliateCode = initAffiliateTracking();
      if (detectedAffiliateCode && !sessionStorage.getItem('dokya_ref_notified')) {
        sessionStorage.setItem('dokya_ref_notified', 'true');
        setSuccessMessage(`🤝 Invitation partenaire Dokya activée (Code : ${detectedAffiliateCode}) !`);
        setTimeout(() => setSuccessMessage(null), 5000);
      }

      if (!status && !paymentParam && !token && window.location.hash.includes('?')) {
        const hashQuery = window.location.hash.substring(window.location.hash.indexOf('?') + 1);
        const hashParams = new URLSearchParams(hashQuery);
        status = hashParams.get('status') || status;
        paymentParam = hashParams.get('payment') || paymentParam;
        token = hashParams.get('token') || hashParams.get('paymentId') || token;
        reference = hashParams.get('reference') || hashParams.get('orderReference') || hashParams.get('ref') || hashParams.get('transactionId') || reference;
        amountParam = Number(hashParams.get('amount') || amountParam);
        returnDocId = hashParams.get('docId') || returnDocId;
        returnPlan = hashParams.get('plan') || returnPlan;
        returnType = hashParams.get('type') || returnType;
      }

      // Cas annulation
      if (status === 'cancel') {
        const cleanPath = window.location.pathname;
        window.history.replaceState({}, document.title, cleanPath || '/');
        setErrorMessage('Le paiement Money Fusion a été interrompu ou annulé. Vous pouvez réessayer à tout moment.');
        setTimeout(() => setErrorMessage(null), 5000);
        return;
      }

      const paymentKey = token || reference;
      if (!paymentKey && paymentParam !== 'return' && paymentParam !== 'success') {
        return;
      }

      const dedupeKey = paymentKey || `RETURN_${returnDocId || 'WALLET'}_${amountParam}`;
      if (processedPaymentTokensRef.current.has(dedupeKey)) {
        return;
      }
      processedPaymentTokensRef.current.add(dedupeKey);

      // Nettoie immédiatement l'URL pour empêcher toute réexécution ultérieure
      const cleanPath = window.location.pathname;
      if (returnDocId) {
        window.history.replaceState({}, document.title, `/documents/${returnDocId}`);
      } else {
        window.history.replaceState({}, document.title, cleanPath || '/dashboard');
      }

      const uid = auth.currentUser?.uid || currentUser?.uid;

      // Interroge l'API serveur sécurisée pour vérifier la confirmation réelle
      fetch(`/api/moneyfusion/verify?token=${encodeURIComponent(paymentKey)}&transactionId=${encodeURIComponent(paymentKey)}&userId=${encodeURIComponent(uid || '')}&amount=${amountParam}&type=${encodeURIComponent(returnType)}`)
        .then(res => res.json())
        .then(async (data) => {
          if (data && data.paid) {
            console.log('[App] Paiement confirmé à 100% par le serveur.');

            // Recharger les données certifiées depuis Firestore
            if (uid && uid !== 'guest') {
              const freshProfile = await fetchUserData(uid);
              if (freshProfile && typeof freshProfile.walletBalance === 'number') {
                setUserBalance(freshProfile.walletBalance);
              } else if (typeof data.newBalance === 'number') {
                setUserBalance(data.newBalance);
              }
              if (freshProfile?.subscription) {
                setUserSubscription(freshProfile.subscription as any);
              }
            } else if (typeof data.newBalance === 'number') {
              setUserBalance(data.newBalance);
            }

            if (returnType === 'wallet' || (!returnDocId && !returnPlan)) {
              setSuccessMessage("✅ Paiement Money Fusion validé ! Votre solde a été mis à jour.");
            } else if (returnType === 'subscription' || returnPlan) {
              setSuccessMessage("👑 Félicitations ! Votre abonnement VIP est maintenant actif.");
            } else if (returnDocId) {
              setIsCurrentDocPaid(true);
              setSuccessMessage("🎉 Paiement validé ! Votre document est débloqué.");
              setIsVictoryModalOpen(true);
            }
          } else {
            console.log('[App] Paiement Money Fusion en cours de traitement par l\'opérateur.');
            setSuccessMessage("⏳ Paiement en cours de validation par votre opérateur Mobile Money. Votre solde sera actualisé dès réception de la confirmation.");
          }
          setTimeout(() => setSuccessMessage(null), 6000);
        })
        .catch(err => {
          console.warn('[App] Erreur vérification paiement:', err);
        });

      // Gestion du document retourné
      if (returnDocId) {
        setCurrentDocId(returnDocId);
        getDoc(doc(db, 'user_documents', returnDocId)).then((snap) => {
          if (snap.exists()) {
            const docData: any = snap.data();
            if (docData.title) setVictoryDocTitle(docData.title);
            if (docData.formData) setFormData(docData.formData);
            if (docData.aiData) setAiData(docData.aiData);
            if (docData.businessDocData) setBusinessDocData(docData.businessDocData);
            const effectiveType = docData.type || docData.documentType || returnType;
            if (effectiveType === 'letter' || docData.formData?.generationMode === 'letter_only') {
              setActiveTab('letter_preview');
            } else if (effectiveType === 'devis') {
              setActiveTab('devis_preview');
            } else if (effectiveType === 'facture') {
              setActiveTab('facture_preview');
            } else if (effectiveType === 'pack_business') {
              setActiveTab('pack_business_preview');
            } else {
              setActiveTab('cv_preview');
            }
          }
        }).catch(() => {});
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (_e) {}
  }, []);

  // -------------------------------------------------------------
  // Open Payment Modal Handlers for each service
  // -------------------------------------------------------------
  const handleOpenPaymentModal = (docType: 'cv' | 'letter' | 'devis' | 'facture' | 'pack_business') => {
    if (isVip) {
      setIsCurrentDocPaid(true);
      setSuccessMessage('👑 Document débloqué instantanément grâce à votre Pass VIP Actif !');
      setTimeout(() => setSuccessMessage(null), 4000);
      return;
    }
    setPaymentDocType(docType);
    let resolvedTitle = 'Document Professionnel';
    let resolvedPrice = 1.99;
    if (docType === 'cv') {
      const title = `${formData?.personalInfo?.firstName || ''} ${formData?.personalInfo?.lastName || ''} - CV Pro ATS`.trim();
      resolvedTitle = title || 'Mon CV Pro ATS';
      setPaymentDocTitle(resolvedTitle);
      setPaymentDocTypeLabel('CV Pro ATS');
      resolvedPrice = 1.99;
      setPaymentPrice(1.99);
    } else if (docType === 'letter') {
      const title = `${formData?.personalInfo?.firstName || ''} ${formData?.personalInfo?.lastName || ''} - Lettre de Motivation`.trim();
      resolvedTitle = title || 'Ma Lettre de Motivation';
      setPaymentDocTitle(resolvedTitle);
      setPaymentDocTypeLabel('Lettre de Motivation');
      resolvedPrice = 1.99;
      setPaymentPrice(1.99);
    } else if (docType === 'devis') {
      resolvedTitle = `Devis Professionnel - ${businessDocData.docNumber}`;
      setPaymentDocTitle(resolvedTitle);
      setPaymentDocTypeLabel('Devis Professionnel');
      resolvedPrice = 1.99;
      setPaymentPrice(1.99);
    } else if (docType === 'facture') {
      resolvedTitle = `Facture Client - ${businessDocData.docNumber}`;
      setPaymentDocTitle(resolvedTitle);
      setPaymentDocTypeLabel('Facture Client');
      resolvedPrice = 1.99;
      setPaymentPrice(1.99);
    } else {
      resolvedTitle = `Pack Business (Devis + Facture) - ${businessDocData.docNumber}`;
      setPaymentDocTitle(resolvedTitle);
      setPaymentDocTypeLabel('Pack Business (Devis + Facture)');
      resolvedPrice = 2.99;
      setPaymentPrice(2.99);
    }

    const resolvedDocId = currentDocId || `DOC-${Date.now()}`;
    if (!currentDocId) {
      setCurrentDocId(resolvedDocId);
    }
    const currentUid = auth.currentUser?.uid || currentUser?.uid || 'guest';
    const contentPayload = {
      formData: { ...formData },
      aiData: aiData ? { ...aiData } : null,
      businessDocData: { ...businessDocData },
      generationMode: (
        docType === 'letter' ? 'letter_only'
        : docType === 'devis' ? 'devis'
        : docType === 'facture' ? 'facture'
        : docType === 'pack_business' ? 'pack_business'
        : 'cv_only'
      )
    };

    // 1. SAUVEGARDE DU DOCUMENT AVANT LE PAIEMENT (Résolution NOT_FOUND)
    setDoc(doc(db, 'user_documents', resolvedDocId), {
      id: resolvedDocId,
      docId: resolvedDocId,
      userId: currentUid,
      title: resolvedTitle || "Document sans titre",
      content: contentPayload,
      formData: contentPayload.formData,
      aiData: contentPayload.aiData,
      businessDocData: contentPayload.businessDocData,
      generationMode: contentPayload.generationMode,
      isUnlocked: false,
      status: "PENDING",
      isPaid: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }, { merge: true }).catch(err => console.warn('[App pre-save document warn]:', err));

    setIsPaymentModalOpen(true);
  };

  // Handle successful payment safely without any redirect or crash
  const handlePaymentSuccess = (method: 'wallet' | 'mobile_money' | 'free', tx?: any) => {
    try {
      setIsCurrentDocPaid(true);

      if (method === 'wallet' && tx) {
        if (typeof tx.newBalance === 'number') {
          setUserBalance(tx.newBalance);
        } else {
          setUserBalance(prev => Math.max(0, prev - paymentPrice));
        }

        try {
          const profileKey = getLocalProfileKey(currentUser?.uid);
          const savedProfileStr = localStorage.getItem(profileKey);
          let profileObj: any = {};
          if (savedProfileStr) {
            try { profileObj = JSON.parse(savedProfileStr); } catch (e) {}
          }
          profileObj.balance = typeof tx.newBalance === 'number' ? tx.newBalance : Math.max(0, userBalance - paymentPrice);
          localStorage.setItem(profileKey, JSON.stringify(profileObj));
        } catch (e) {
          console.warn('[Profile LocalStorage Warn]:', e);
        }

        try {
          const txKey = getLocalTransactionsKey(currentUser?.uid);
          const savedTxList = localStorage.getItem(txKey);
          let txs: any[] = [];
          if (savedTxList) {
            try { txs = JSON.parse(savedTxList); } catch (e) {}
          }
          txs.unshift(tx);
          localStorage.setItem(txKey, JSON.stringify(txs));
        } catch (e) {
          console.warn('[Tx LocalStorage Warn]:', e);
        }

        try {
          saveTransactionRecord(tx).catch(err => console.warn('[Firestore Tx Warn]:', err));
        } catch (e) {
          console.warn('[SaveTx Error]:', e);
        }
      }

      setSuccessMessage("Félicitations, votre document est débloqué");
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch (err) {
      console.error('[Payment Handler Error]:', err);
      // Guarantee the document is unlocked even if logging fails
      setIsCurrentDocPaid(true);
    }
  };

  // Reset entire form states and payment status to create a brand new document
  const handleCreateNewDocument = () => {
    setFormData(createEmptyCVFormData());
    setBusinessDocData(createEmptyBusinessDocData('devis'));
    setAiData(null);
    setIsCurrentDocPaid(false);
    setCurrentDocId(`DOC-${Date.now()}`);
    setIsEditingDirectly(false);
  };

  // -------------------------------------------------------------
  // Post Download Archival and Reset Handler
  // -------------------------------------------------------------
  const handlePostDownloadArchival = (formatDownloaded: string) => {
    const docTitle = paymentDocTitle || (
      activeTab.startsWith('letter') ? `${formData?.personalInfo?.firstName || ''} ${formData?.personalInfo?.lastName || ''} - Lettre de Motivation`.trim() || 'Lettre de Motivation'
      : activeTab.startsWith('devis') ? `Devis Professionnel - ${businessDocData.docNumber}`
      : activeTab.startsWith('facture') ? `Facture Client - ${businessDocData.docNumber}`
      : activeTab.startsWith('pack_business') ? `Pack Business - ${businessDocData.docNumber}`
      : `${formData?.personalInfo?.firstName || ''} ${formData?.personalInfo?.lastName || ''} - CV Pro ATS`.trim() || 'CV Pro ATS'
    );

    // Save finalized document into "Mes Documents" history
    const savedDoc: SavedUserDocument = {
      id: currentDocId || `DOC-${Date.now()}`,
      userId: auth.currentUser?.uid || 'guest',
      title: docTitle,
      formData: { ...formData },
      aiData: aiData ? { ...aiData } : null,
      businessDocData: { ...businessDocData },
      generationMode: (
        activeTab.startsWith('letter') ? 'letter_only'
        : activeTab.startsWith('devis') ? 'devis'
        : activeTab.startsWith('facture') ? 'facture'
        : activeTab.startsWith('pack_business') ? 'pack_business'
        : 'cv_only'
      ),
      isPaid: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      selectedFormat: formatDownloaded
    };

    try {
      const docKey = getLocalDocumentsKey(auth.currentUser?.uid);
      const savedDocsList = localStorage.getItem(docKey);
      let docs: SavedUserDocument[] = [];
      if (savedDocsList) {
        try { docs = JSON.parse(savedDocsList); } catch (e) {}
      }
      const existingIdx = docs.findIndex(d => d.id === savedDoc.id);
      if (existingIdx >= 0) {
        docs[existingIdx] = savedDoc;
      } else {
        docs.unshift(savedDoc);
      }
      localStorage.setItem(docKey, JSON.stringify(docs));
    } catch (e) {
      console.warn('LocalStorage error saving document:', e);
    }

    saveUserDocument(savedDoc);

    if (currentUser?.uid) {
      createNotification(currentUser.uid, {
        title: 'Nouveau document archivé',
        message: `Votre document "${savedDoc.title || 'Document Professionnel'}" a été sauvegardé avec succès dans Mes Documents.`,
        type: 'document',
        tabTarget: 'documents'
      }).catch(() => {});
    }

    // Le document reste payé, débloqué et accessible pour d'autres exports
    setIsCurrentDocPaid(true);

    // Notification toast claire et discrète (sans écraser le formulaire ni ouvrir de popup bloquante)
    setSuccessMessage(`✅ Document téléchargé en ${formatDownloaded} et sauvegardé dans Mes Documents.`);
    setTimeout(() => setSuccessMessage(null), 4000);
  };

  // -------------------------------------------------------------
  // Consultation directe d'un document en plein écran (comme l'aperçu complet)
  // -------------------------------------------------------------
  const handleOpenDocumentDedicatedPreview = (docItem: SavedUserDocument) => {
    const isDocUnlocked = docItem.isPaid === true || (docItem as any).unlocked === true || docItem.status === 'UNLOCKED' || isVip || (currentUser?.email ? isAdminEmail(currentUser.email) : false);
    setIsCurrentDocPaid(isDocUnlocked);
    setCurrentDocId(docItem.id);
    setPaymentDocTitle(docItem.title || 'Document Professionnel');

    const contentObj = docItem.content || {};
    const effectiveFormData = docItem.formData || contentObj.formData || (contentObj.personalInfo ? contentObj : null);
    const effectiveAiData = docItem.aiData || contentObj.aiData || null;
    const effectiveBusinessDocData = docItem.businessDocData || contentObj.businessDocData || null;

    const mode = docItem.generationMode || (
      docItem.businessDocData?.type === 'facture' || effectiveBusinessDocData?.type === 'facture' ? 'facture' :
      docItem.businessDocData?.type === 'devis' || effectiveBusinessDocData?.type === 'devis' ? 'devis' :
      docItem.formData?.letterType || effectiveFormData?.letterType ? 'letter_only' : 'cv_only'
    );

    if (mode === 'letter_only') {
      if (effectiveFormData) setFormData(effectiveFormData);
      if (effectiveAiData) setAiData(effectiveAiData);
      setActiveTab('letter_preview');
    } else if (mode === 'devis') {
      if (effectiveBusinessDocData) {
        setBusinessDocData({ ...effectiveBusinessDocData, type: 'devis' });
      }
      setActiveTab('devis_preview');
    } else if (mode === 'facture') {
      if (effectiveBusinessDocData) {
        setBusinessDocData({ ...effectiveBusinessDocData, type: 'facture' });
      }
      setActiveTab('facture_preview');
    } else if (mode === 'pack_business') {
      if (effectiveBusinessDocData) {
        setBusinessDocData(effectiveBusinessDocData);
      }
      setActiveTab('pack_business_preview');
    } else {
      // CV Pro ATS par défaut
      if (effectiveFormData) setFormData(effectiveFormData);
      if (effectiveAiData) setAiData(effectiveAiData);
      setActiveTab('cv_preview');
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // -------------------------------------------------------------
  // Step A -> Step B: Selection of Service from Dashboard -> Templates Gallery
  // -------------------------------------------------------------
  const handleSelectService = (service: 'cv' | 'letter' | 'full_pack' | 'devis' | 'facture' | 'pack_business' | 'dashboard' | 'tarifs' | 'subscription' | 'gallery') => {
    handleCreateNewDocument();

    if (service === 'dashboard') {
      navigateToView('dashboard');
      return;
    }
    if (service === 'tarifs') {
      navigateToView('tarifs');
      return;
    }
    if (service === 'subscription') {
      navigateToView('subscription');
      return;
    }

    const serviceKey = (service === 'full_pack' ? 'cv' : service === 'gallery' ? 'cv' : service) as 'cv' | 'letter' | 'devis' | 'facture' | 'pack_business';
    setTemplatesService(serviceKey);
    navigateToView('templates', serviceKey);
  };

  // -------------------------------------------------------------
  // Step B -> Step C: Selection of Template in Gallery -> Editor
  // -------------------------------------------------------------
  const handleSelectCVTemplate = (templateId: TemplateStyle, accentColor?: string) => {
    setFormData(prev => ({
      ...prev,
      generationMode: 'cv_only',
      templateStyle: templateId,
      themeColor: accentColor || prev.themeColor
    }));
    setActiveTab('cv');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectLetterTemplate = (styleId: string, letterType: CoverLetterType) => {
    setFormData(prev => ({
      ...prev,
      generationMode: 'letter_only',
      templateStyle: styleId as any,
      letterType
    }));
    setActiveTab('letter');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectBusinessTemplate = (docType: 'devis' | 'facture' | 'pack_business', templateId: string, themeStyle?: 'indigo' | 'emerald' | 'amber' | 'slate') => {
    setBusinessDocData(prev => ({
      ...prev,
      type: docType === 'pack_business' ? 'devis' : docType,
      templateStyle: templateId,
      themeColor: themeStyle === 'emerald' ? '#059669' : themeStyle === 'amber' ? '#d97706' : themeStyle === 'slate' ? '#334155' : '#4f46e5'
    }));

    if (docType === 'pack_business') {
      setPackBusinessSubTab('devis');
      setActiveTab('pack_business');
    } else if (docType === 'facture') {
      setActiveTab('facture');
    } else {
      setActiveTab('devis');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Load Sample Data
  const handleLoadSample = () => {
    setFormData(prev => ({
      ...SAMPLE_CV_DATA,
      templateStyle: prev.templateStyle || SAMPLE_CV_DATA.templateStyle,
      themeColor: prev.themeColor || SAMPLE_CV_DATA.themeColor,
      generationMode: prev.generationMode || 'cv_only'
    }));
    setErrorMessage(null);
    setSuccessMessage("Exemple professionnel chargé avec succès ! (Style de modèle conservé)");
    setTimeout(() => setSuccessMessage(null), 3000);
  };

  // Handle Form Reset
  const handleReset = () => {
    if (window.confirm('Voulez-vous vraiment effacer les informations du formulaire actif ?')) {
      handleCreateNewDocument();
      setSuccessMessage("Formulaire réinitialisé.");
      setTimeout(() => setSuccessMessage(null), 2500);
    }
  };

  // Apply Candidate Profile to Editor Form
  const handleApplyProfileToEditor = (profile: CandidateProfile) => {
    const pInfo = profile?.personalInfo;
    setFormData(prev => ({
      ...prev,
      personalInfo: {
        ...prev.personalInfo,
        firstName: pInfo?.firstName || prev.personalInfo.firstName,
        lastName: pInfo?.lastName || prev.personalInfo.lastName,
        email: pInfo?.email || prev.personalInfo.email,
        phone: pInfo?.phone || prev.personalInfo.phone,
        address: pInfo?.address || prev.personalInfo.address,
        city: pInfo?.city || prev.personalInfo.city,
        country: pInfo?.country || prev.personalInfo.country,
        targetJob: pInfo?.targetJob || prev.personalInfo.targetJob,
        linkedin: pInfo?.linkedin || prev.personalInfo.linkedin,
        portfolio: pInfo?.portfolio || prev.personalInfo.portfolio,
        photoUrl: pInfo?.photoUrl || prev.personalInfo.photoUrl,
      },
      experiences: profile?.experiences?.length > 0 ? profile.experiences : prev.experiences,
      education: profile?.education?.length > 0 ? profile.education : prev.education,
      skills: profile?.skills?.length > 0 ? profile.skills : prev.skills,
      languages: profile?.languages?.length > 0 ? profile.languages : prev.languages
    }));
    setActiveTab('cv');
    setSuccessMessage("Données de votre Profil Candidat chargées dans le formulaire !");
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // Load Saved Document to Editor
  const handleLoadDocumentToEditor = (loadedFormData: CVFormData, loadedAiData: any) => {
    setFormData(loadedFormData);
    if (loadedAiData) {
      setAiData(loadedAiData);
    }
    setIsCurrentDocPaid(false);
    setCurrentDocId(`DOC-${Date.now()}`);
    setActiveTab('cv');
    setSuccessMessage("Document chargé dans l'Éditeur !");
    setTimeout(() => setSuccessMessage(null), 3500);
  };

  // Main Submit Call using Gemini SDK - Création libre pour tous les utilisateurs (gratuit, invité ou abonné)
  const handleGenerate = async () => {
    setIsLoading(true);
    setErrorMessage(null);

    try {
      const result = await generateCVWithGemini(formData);

      if (!result.success || !result.data) {
        throw new Error(result.error || 'Erreur lors de la génération avec l\'IA.');
      }

      setAiData(result.data);

      // Incrémentation informative du compteur de générations
      setUserProfile(prev => ({
        ...prev,
        generationCount: (prev.generationCount || 0) + 1
      }));

      setSuccessMessage("Document généré et optimisé avec succès par l'IA Gemini !");
      setTimeout(() => setSuccessMessage(null), 3500);

      // Transition to Preview
      if (activeTab === 'letter') {
        setActiveTab('letter_preview');
      } else {
        setActiveTab('cv_preview');
        // Show the RH interview preparation offer modal automatically after CV generation
        setTimeout(() => {
          setIsInterviewOfferOpen(true);
        }, 1200);
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      console.error('Erreur submission:', err);
      setErrorMessage(err.message || 'Une erreur est survenue lors de la communication avec l\'IA Gemini.');
    } finally {
      setIsLoading(false);
    }
  };

  // Generate customized Interview Prep Sheet with Gemini
  const handleGenerateInterviewPrep = async () => {
    setIsGeneratingInterviewPrep(true);
    setErrorMessage(null);
    try {
      const res = await generateInterviewPrepWithGemini(formData, aiData);
      if (res.data) {
        setInterviewPrepData(res.data);
        setIsInterviewOfferOpen(false);
        setActiveTab('interview_prep');

        // Auto-save interview prep to Saved Documents and Account Storage
        const nowIso = new Date().toISOString();
        const prepDoc: SavedUserDocument = {
          id: `PREP-${Date.now()}`,
          userId: auth.currentUser?.uid || 'guest-user',
          title: `Fiche Entretien RH - ${res.data.candidateName || formData?.personalInfo?.firstName || 'Candidat'} (${res.data.targetJob || formData?.personalInfo?.targetJob || 'Poste Cible'})`,
          generationMode: 'interview_prep' as any,
          formData: formData,
          aiData: aiData,
          interviewPrepData: res.data,
          createdAt: nowIso,
          updatedAt: nowIso,
          isPaid: true
        };

        try {
          const docKey = getLocalDocumentsKey(auth.currentUser?.uid);
          const raw = localStorage.getItem(docKey);
          let list: SavedUserDocument[] = raw ? JSON.parse(raw) : [];
          list = [prepDoc, ...list.filter(d => d.id !== prepDoc.id)];
          localStorage.setItem(docKey, JSON.stringify(list));
        } catch (e) {
          console.error('Erreur sauvegarde locale:', e);
        }

        if (auth.currentUser) {
          saveUserDocument(prepDoc).catch(err => console.error('Erreur sync Firestore:', err));
          createNotification(auth.currentUser.uid, {
            title: 'Fiche d\'entretien prête',
            message: `Votre simulation et fiche pour le poste de "${res.data.targetJob || formData?.personalInfo?.targetJob || 'Candidat'}" est prête.`,
            type: 'document',
            tabTarget: 'entretiens'
          }).catch(() => {});
        }

        setSuccessMessage("Fiche de préparation d'entretien générée et enregistrée dans votre Espace !");
        setTimeout(() => setSuccessMessage(null), 3500);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        throw new Error(res.error || "Impossible de générer la préparation d'entretien.");
      }
    } catch (err: any) {
      console.error("Erreur génération préparation d'entretien:", err);
      setErrorMessage(err.message || "Erreur lors de la création de la fiche d'entretien.");
    } finally {
      setIsGeneratingInterviewPrep(false);
    }
  };

  // Business Doc Generation / Preview Trigger
  const handleGenerateBusinessDoc = (type: 'devis' | 'facture' | 'pack_business') => {
    setSuccessMessage("Document commercial mis à jour avec succès !");
    setTimeout(() => setSuccessMessage(null), 3000);

    // Save/Sync to Firestore Business Invoices
    try {
      const currentUid = auth.currentUser?.uid || 'guest';
      const itemsSubtotal = (businessDocData.items || []).reduce((acc, it) => acc + ((it.quantity || 0) * (it.unitPrice || 0)), 0);
      const discount = (itemsSubtotal * (businessDocData.discountPercent || 0)) / 100;
      const taxable = itemsSubtotal - discount;
      const vat = businessDocData.applyVat ? (taxable * (businessDocData.vatRate || 18)) / 100 : 0;
      const totalTTC = taxable + vat;

      saveBusinessInvoice(currentUid, {
        docNumber: businessDocData.docNumber || (type === 'devis' ? 'DEV-2026-001' : 'FAC-2026-001'),
        type: type === 'devis' ? 'devis' : 'facture',
        customerId: businessDocData.customerId,
        customerName: businessDocData.client?.companyName || businessDocData.client?.name || 'Client',
        customerPhone: businessDocData.client?.phone || '',
        customerEmail: businessDocData.client?.email || '',
        issueDate: businessDocData.issueDate || new Date().toISOString().split('T')[0],
        dueDate: businessDocData.dueDate || '',
        totalHT: taxable,
        totalTTC: totalTTC,
        currency: businessDocData.currency || 'FCFA',
        status: businessDocData.paymentStatus || 'UNPAID',
        businessDocData: businessDocData
      }).catch(err => console.error('Error auto-saving invoice:', err));
    } catch (e) {
      console.error('Error calculating and saving business invoice:', e);
    }

    if (type === 'devis') {
      setActiveTab('devis_preview');
    } else if (type === 'facture') {
      setActiveTab('facture_preview');
    } else {
      setActiveTab('pack_business_preview');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Gestion des quotas mensuels et contrôle d'accès (Paywall) à l'export
  const checkAndConsumeQuota = async (category: 'cv_letter' | 'invoice'): Promise<{ allowed: boolean; watermark: boolean }> => {
    // 1. Utilisateurs abonnés ou document déjà débloqué à l'acte : accès illimité direct HD sans filigrane
    const isSubscriber = isVip || userProfile?.subscriptionStatus === 'active' || userProfile?.subscriptionStatus === 'unlimited';
    if (isSubscriber || isCurrentDocPaid) {
      return { allowed: true, watermark: false };
    }

    // 2. Utilisateurs gratuits : Vérifier quota mensuel (1 CV / Lettre par mois, 1 Facture / Devis par mois)
    const currentMonthKey = new Date().toISOString().slice(0, 7); // 'YYYY-MM'
    const uid = currentUser?.uid || 'guest';
    const localMonthKey = `dokya_quota_month_${uid}`;
    const localCountKey = category === 'cv_letter' ? `dokya_cv_quota_count_${uid}` : `dokya_invoice_quota_count_${uid}`;

    const savedMonth = localStorage.getItem(localMonthKey);
    let count = 0;
    if (savedMonth === currentMonthKey) {
      count = Number(localStorage.getItem(localCountKey) || 0);
    } else {
      localStorage.setItem(localMonthKey, currentMonthKey);
      localStorage.setItem(`dokya_cv_quota_count_${uid}`, '0');
      localStorage.setItem(`dokya_invoice_quota_count_${uid}`, '0');
      count = 0;
    }

    // Synchronisation avec les quotas enregistrés en BDD dans userProfile
    const bddMonth = category === 'cv_letter' ? (userProfile as any)?.cvQuotaMonth : (userProfile as any)?.invoiceQuotaMonth;
    const bddCount = category === 'cv_letter' ? Number((userProfile as any)?.cvQuotaCount || 0) : Number((userProfile as any)?.invoiceQuotaCount || 0);
    if (bddMonth === currentMonthKey && bddCount > count) {
      count = bddCount;
    }

    // Si quota mensuel gratuit dépassé (>= 1), déclencher le paywall
    if (count >= 1) {
      return { allowed: false, watermark: true };
    }

    // Quota mensuel disponible : autoriser avec filigrane et incrémenter
    const newCount = count + 1;
    localStorage.setItem(localCountKey, String(newCount));

    if (currentUser?.uid && currentUser.uid !== 'guest') {
      try {
        const updateData = category === 'cv_letter'
          ? { cvQuotaMonth: currentMonthKey, cvQuotaCount: newCount }
          : { invoiceQuotaMonth: currentMonthKey, invoiceQuotaCount: newCount };
        await setDoc(doc(db, 'users', currentUser.uid), updateData, { merge: true });
        await setDoc(doc(db, 'candidates', currentUser.uid), updateData, { merge: true });
      } catch (e) {
        console.warn('Erreur mise à jour quota BDD:', e);
      }
    }

    setUserProfile(prev => ({
      ...prev,
      ...(category === 'cv_letter'
        ? { cvQuotaMonth: currentMonthKey, cvQuotaCount: newCount }
        : { invoiceQuotaMonth: currentMonthKey, invoiceQuotaCount: newCount })
    }));

    return { allowed: true, watermark: true };
  };

  // Handlers pour déblocage filigrane / formule VIP depuis la modale WatermarkPaywallModal
  const handlePayPerUseUnlock = async () => {
    setIsWatermarkModalOpen(false);

    // Si l'utilisateur dispose d'un solde portefeuille >= 300 XOF, débit direct instantané
    if (userBalance >= 300 && currentUser?.uid && currentUser.uid !== 'guest') {
      try {
        const res = await fetch('/api/payment', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'wallet_pay',
            userId: currentUser.uid,
            itemType: 'pay_per_use',
            price: 300,
            amount: 300,
            userEmail: currentUser.email || 'candidat@dokya.site',
            userName: currentUser.displayName || 'Client Dokya'
          })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success) {
          const newBal = data.newBalance ?? Math.max(0, userBalance - 300);
          setUserBalance(newBal);
          setUserProfile(prev => ({
            ...prev,
            plan: prev?.plan === 'vip' ? 'vip' : 'pay_per_use',
            credits: (prev?.credits || 0) + 1
          }));
          setSuccessMessage("1 Crédit Document HD sans filigrane ajouté (+1 crédit) !");
          setTimeout(() => setSuccessMessage(null), 4000);
          return;
        }
      } catch (e) {
        console.warn('Erreur débit solde pay_per_use:', e);
      }
    }

    // Sinon ouverture de la modale de paiement avec prix à 300 XOF
    setPaymentDocTitle(watermarkDocTitle || 'Suppression Filigrane (1 Document HD)');
    setPaymentPrice(300);
    setPaywallRestrictionReason('watermark');
    setIsPaymentModalOpen(true);
  };

  const handleVipUnlock = () => {
    setIsWatermarkModalOpen(false);
    setPaymentDocTitle('Pass VIP Illimité Dokya (Exports HD, Factures, Stocks & Outils)');
    setPaymentPrice(4300);
    setPaywallRestrictionReason('compare');
    setIsPaymentModalOpen(true);
  };

  // PDF Downloads (avec logique stricte 3-tiers : VIP sans filigrane, Pay-per-use décrémente 1 crédit, Free avec filigrane + pop-up 300/4300 XOF)
  const downloadCVPDF = async () => {
    setIsGeneratingPDF(true);
    setErrorMessage(null);
    try {
      const perm = getDocumentDownloadPermission(userProfile);
      const fullName = `${formData?.personalInfo?.firstName || ''}_${formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat';
      const fileName = `CV_${fullName.replace(/[\s\/\\]+/g, '_')}.pdf`;
      const docTitle = `CV Professionnel - ${fullName}`;

      if (perm.canExportClean) {
        const success = await downloadElementAsPDF('cv-preview', fileName, {
          watermark: false
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          if (perm.shouldDecrementCredit && currentUser?.uid && currentUser.uid !== 'guest') {
            await decrementUserCredit(currentUser.uid);
            setUserProfile(prev => ({
              ...prev,
              credits: Math.max(0, (prev.credits || 1) - 1),
              plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
            }));
            setSuccessMessage("CV HD exporté sans filigrane (1 crédit utilisé) !");
          } else {
            setSuccessMessage("CV HD exporté sans filigrane (Membre VIP Dokya) !");
          }
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        const success = await downloadElementAsPDF('cv-preview', fileName, {
          watermark: true,
          watermarkText: 'Généré sur Dokya.site'
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          setWatermarkDocTitle(docTitle);
          setIsWatermarkModalOpen(true);
          setSuccessMessage("CV exporté avec filigrane discret Dokya.site.");
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      }
    } catch (err: any) {
      console.error('Erreur lors du téléchargement du CV:', err);
      window.print();
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const downloadLetterPDF = async () => {
    setIsGeneratingPDF(true);
    setErrorMessage(null);
    try {
      const perm = getDocumentDownloadPermission(userProfile);
      const fullName = `${formData?.personalInfo?.firstName || ''}_${formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat';
      const fileName = `Lettre_Motivation_${fullName.replace(/[\s\/\\]+/g, '_')}.pdf`;
      const docTitle = `Lettre de Motivation - ${fullName}`;

      if (perm.canExportClean) {
        const success = await downloadElementAsPDF('letter-preview', fileName, {
          watermark: false
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          if (perm.shouldDecrementCredit && currentUser?.uid && currentUser.uid !== 'guest') {
            await decrementUserCredit(currentUser.uid);
            setUserProfile(prev => ({
              ...prev,
              credits: Math.max(0, (prev.credits || 1) - 1),
              plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
            }));
            setSuccessMessage("Lettre HD exportée sans filigrane (1 crédit utilisé) !");
          } else {
            setSuccessMessage("Lettre HD exportée sans filigrane (Membre VIP Dokya) !");
          }
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        const success = await downloadElementAsPDF('letter-preview', fileName, {
          watermark: true,
          watermarkText: 'Généré sur Dokya.site'
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          setWatermarkDocTitle(docTitle);
          setIsWatermarkModalOpen(true);
          setSuccessMessage("Lettre exportée avec filigrane discret Dokya.site.");
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      }
    } catch (err: any) {
      console.error('Erreur lors du téléchargement de la Lettre:', err);
      window.print();
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  const downloadBusinessDocPDF = async () => {
    setIsGeneratingPDF(true);
    try {
      const perm = getDocumentDownloadPermission(userProfile);
      const isDevis = businessDocData.type === 'devis';
      const fileName = `${isDevis ? 'Devis' : 'Facture'}_${businessDocData.docNumber || 'Pro'}.pdf`;
      const docTitle = `${isDevis ? 'Devis Professionnel' : 'Facture Client'} N°${businessDocData.docNumber || 'Pro'}`;

      if (perm.canExportClean) {
        const success = await downloadElementAsPDF('business-doc-preview', fileName, {
          watermark: false
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          if (perm.shouldDecrementCredit && currentUser?.uid && currentUser.uid !== 'guest') {
            await decrementUserCredit(currentUser.uid);
            setUserProfile(prev => ({
              ...prev,
              credits: Math.max(0, (prev.credits || 1) - 1),
              plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
            }));
            setSuccessMessage("Document commercial HD exporté sans filigrane (1 crédit utilisé) !");
          } else {
            setSuccessMessage("Document commercial HD exporté sans filigrane (Membre VIP Dokya) !");
          }
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      } else {
        const success = await downloadElementAsPDF('business-doc-preview', fileName, {
          watermark: true,
          watermarkText: 'Généré sur Dokya.site'
        });
        if (success) {
          handlePostDownloadArchival('PDF');
          setWatermarkDocTitle(docTitle);
          setIsWatermarkModalOpen(true);
          setSuccessMessage("Document commercial exporté avec filigrane discret Dokya.site.");
          setTimeout(() => setSuccessMessage(null), 4000);
        }
      }
    } catch (err) {
      console.error('Error generating Business Doc PDF:', err);
      setErrorMessage('Erreur lors de la création du fichier PDF.');
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Export as Word (.docx)
  const handleExportDOCX = async () => {
    const isDocxDocLetter = activeTab.startsWith('letter');
    const isDocxDocBusiness = activeTab.startsWith('devis') || activeTab.startsWith('facture') || activeTab.startsWith('pack_business');
    const perm = getDocumentDownloadPermission(userProfile);
    const docTitle = isDocxDocLetter ? 'Lettre de Motivation (Word)' :
      isDocxDocBusiness ? (activeTab.startsWith('devis') ? 'Devis Pro (Word)' : 'Facture Client (Word)') :
      'CV Professionnel (Word)';

    setIsGeneratingDocx(true);
    setErrorMessage(null);
    try {
      if (perm.canExportClean) {
        if (isDocxDocLetter) {
          await exportLetterToDocx(formData, aiData, { watermark: false });
        } else if (isDocxDocBusiness) {
          await exportBusinessDocToDocx(businessDocData, { watermark: false });
        } else {
          await exportCVToDocx(formData, aiData, { watermark: false });
        }
        handlePostDownloadArchival('DOCX');
        if (perm.shouldDecrementCredit && currentUser?.uid && currentUser.uid !== 'guest') {
          await decrementUserCredit(currentUser.uid);
          setUserProfile(prev => ({
            ...prev,
            credits: Math.max(0, (prev.credits || 1) - 1),
            plan: Math.max(0, (prev.credits || 1) - 1) === 0 ? 'free' : prev.plan
          }));
          setSuccessMessage("Document Word (.docx) HD exporté sans filigrane (1 crédit utilisé) !");
        } else {
          setSuccessMessage("Document Word (.docx) HD exporté sans filigrane (Membre VIP) !");
        }
        setTimeout(() => setSuccessMessage(null), 4000);
      } else {
        if (isDocxDocLetter) {
          await exportLetterToDocx(formData, aiData, { watermark: true });
        } else if (isDocxDocBusiness) {
          await exportBusinessDocToDocx(businessDocData, { watermark: true });
        } else {
          await exportCVToDocx(formData, aiData, { watermark: true });
        }
        handlePostDownloadArchival('DOCX');
        setWatermarkDocTitle(docTitle);
        setIsWatermarkModalOpen(true);
        setSuccessMessage("Document Word (.docx) exporté avec filigrane Dokya.site.");
        setTimeout(() => setSuccessMessage(null), 4000);
      }
    } catch (err: any) {
      console.error("Erreur lors de l'export DOCX:", err);
      setErrorMessage("Impossible de générer le fichier Word (.docx).");
    } finally {
      setIsGeneratingDocx(false);
    }
  };

  const hasActiveData = (formData?.experiences?.length || 0) > 0 || !!formData?.personalInfo?.firstName || !!businessDocData?.issuer?.name;
  const isTelemarketerView = activeTab === 'telemarketer';
  const isDashboardView = activeTab === 'dashboard' || activeTab === 'tarifs' || activeTab === 'subscription' || (activeTab as string) === 'invoices' || (activeTab as string) === 'factures' || (activeTab as string) === 'business' || (activeTab as string) === 'clients' || (activeTab as string) === 'store' || (activeTab as string) === 'boutique' || activeTab === 'help' || activeTab === 'support';
  const isLandingView = activeTab === 'landing';
  const isTemplatesView = activeTab === 'templates';

  // -------------------------------------------------------------
  // ROUTE 1: PUBLIC LANDING PAGE (Vitrine commerciale aérée)
  // -------------------------------------------------------------
  if (isLandingView) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col">
        <LandingPage
          onGoToAuth={(mode) => {
            setAuthModalInitialMode(mode || 'login');
            setIsAuthModalOpen(true);
          }}
          onGoToDashboard={() => {
            if (currentUser) {
              setActiveTab('hub');
            } else {
              setAuthModalInitialMode('login');
              setIsAuthModalOpen(true);
            }
          }}
          onGoToTelemarketer={() => {
            if (currentUser) {
              handleSelectSpaceFromHub('teleseller');
            } else {
              setAuthModalInitialMode('login');
              setIsAuthModalOpen(true);
            }
          }}
          onSelectService={(service) => {
            if (currentUser) {
              handleSelectService(service);
            } else {
              setAuthModalInitialMode('signup');
              setIsAuthModalOpen(true);
            }
          }}
          onOpenTarifs={() => navigateToView('tarifs')}
          onOpenTemplates={(service) => {
            if (currentUser) {
              navigateToView('templates', (service || 'cv') as any);
            } else {
              setAuthModalInitialMode('signup');
              setIsAuthModalOpen(true);
            }
          }}
        />

        {/* Global Auth Modal */}
        <AuthModal
          isOpen={isAuthModalOpen}
          initialMode={authModalInitialMode}
          onClose={() => setIsAuthModalOpen(false)}
          onSuccess={() => {
            setIsAuthModalOpen(false);
            setActiveTab('hub');
            if (typeof window !== 'undefined') {
              window.history.pushState(null, '', '/hub');
            }
          }}
        />
      </div>
    );
  }

  // -------------------------------------------------------------
  // ROUTE 1.5: STANDALONE HUB DOKYA (DISPATCHER CENTRAL HORS DASHBOARD)
  // Dès la connexion, l'utilisateur arrive sur cet écran avec 3 grands rectangles
  // -------------------------------------------------------------
  if (activeTab === 'hub') {
    return (
      <div className="min-h-screen bg-[#070a12] text-slate-100 font-sans flex flex-col selection:bg-indigo-500 selection:text-white relative">
        {/* Global Floating Toast Notifications */}
        {successMessage && (
          <div id="global-success-toast" className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-xl w-[92%] sm:w-auto p-4 bg-emerald-950/95 border-2 border-emerald-500 rounded-2xl text-emerald-100 text-sm sm:text-base flex items-center justify-between gap-4 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="font-semibold">{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
              aria-label="Fermer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <DokyaHubView
          profile={userProfile}
          userBalance={userBalance}
          onSelectSpace={handleSelectSpaceFromHub}
          onOpenRecharge={() => setIsRechargeModalOpen(true)}
          onOpenTarifs={() => navigateToView('tarifs')}
          onOpenProfile={() => {
            setSelectedSpace('career');
            setActiveTab('dashboard');
          }}
          onSignOut={handleSignOut}
        />

        {/* Global Wallet Recharge Modal */}
        <RechargeWalletModal
          isOpen={isRechargeModalOpen}
          onClose={() => setIsRechargeModalOpen(false)}
          userBalance={userBalance}
          userId={currentUser?.uid}
          userEmail={currentUser?.email || undefined}
          userName={currentUser?.displayName || undefined}
          onSuccess={(amount) => {
            setUserBalance(prev => prev + amount);
            setUserProfile(prev => ({
              ...prev,
              balance: (prev.balance ?? 0) + amount,
              walletBalance: ((prev as any).walletBalance ?? 0) + amount
            }));
            setSuccessMessage(`Félicitations ! Votre compte a été rechargé de ${amount.toLocaleString('fr-FR')} XOF avec succès.`);
            setIsRechargeModalOpen(false);
            setTimeout(() => setSuccessMessage(null), 5000);
          }}
        />
      </div>
    );
  }

  // -------------------------------------------------------------
  // ROUTE 2, 3, 4, 5: DASHBOARD, TEMPLATES GALLERY, EDITOR & PREVIEWS
  // -------------------------------------------------------------
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 font-sans flex flex-col selection:bg-indigo-500 selection:text-white relative">
      
      {/* Global Floating Toast Notifications (Visible on Dashboard, Editor & All Views) */}
      {successMessage && (
        <div id="global-success-toast" className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-xl w-[92%] sm:w-auto p-4 bg-emerald-950/95 border-2 border-emerald-500 rounded-2xl text-emerald-100 text-sm sm:text-base flex items-center justify-between gap-4 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span className="font-semibold">{successMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            className="text-emerald-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMessage && (
        <div id="global-error-toast" className="fixed top-4 left-1/2 -translate-x-1/2 z-50 max-w-xl w-[92%] sm:w-auto p-4 bg-rose-950/95 border-2 border-rose-500 rounded-2xl text-rose-100 text-sm sm:text-base flex items-center justify-between gap-4 shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-top-4">
          <div className="flex items-center gap-3">
            <X className="w-5 h-5 text-rose-400 shrink-0" />
            <span className="font-semibold">{errorMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMessage(null)}
            className="text-rose-400 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            aria-label="Fermer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. TOP HEADER (When in Editor or Studio) */}
      {!isDashboardView && !isTemplatesView && !isTelemarketerView && (
        <Header
          currentView={activeTab}
          userBalance={userBalance}
          userRole="seller"
          onSwitchRole={(role) => {
            if (role === 'telemarketer') {
              navigateToView('telemarketer');
            } else {
              navigateToView('dashboard');
            }
          }}
          onOpenTelemarketer={() => navigateToView('telemarketer')}
          onLoadSample={handleLoadSample}
          onReset={handleReset}
          hasData={hasActiveData}
          onOpenDashboard={() => navigateToView('dashboard')}
          onOpenAuth={() => {
            setAuthModalInitialMode('login');
            setIsAuthModalOpen(true);
          }}
          onSignOut={handleSignOut}
          onBackToTemplates={() => {
            const service = (activeTab.startsWith('letter') ? 'letter' : activeTab.startsWith('devis') ? 'devis' : activeTab.startsWith('facture') ? 'facture' : activeTab.startsWith('pack_business') ? 'pack_business' : 'cv') as any;
            navigateToView('templates', service);
          }}
          onGoServices={() => navigateToView('templates', 'cv')}
          onOpenAdmin={onOpenAdmin}
          onOpenRecharge={() => setIsRechargeModalOpen(true)}
        />
      )}

      {/* 2. MAIN WORKSPACE */}
      {isTelemarketerView ? (
        <DokyaTelemarketerPortal
          profile={userProfile}
          onUpdateProfile={(updated) => {
            setUserProfile(prev => {
              const next = { ...prev, ...updated };
              if (updated.balance !== undefined) {
                setUserBalance(updated.balance);
              }
              return next;
            });
          }}
          onSwitchToSeller={() => {
            if (typeof window !== 'undefined') {
              localStorage.setItem('dokya_user_role', 'seller');
            }
            navigateToView('dashboard');
          }}
          onSignOut={handleSignOut}
        />
      ) : isDashboardView ? (
        <CandidateDashboard
          initialTab={
            activeTab === 'tarifs' ? 'tarifs' : 
            activeTab === 'subscription' ? 'subscription' : 
            (activeTab as string) === 'invoices' || (activeTab as string) === 'factures' ? 'invoices' :
            (activeTab as string) === 'entretiens' ? 'entretiens' : 
            (activeTab as string) === 'business' || (activeTab as string) === 'clients' ? 'business' : 
            (activeTab as string) === 'store' || (activeTab as string) === 'boutique' ? 'store' :
            (activeTab as string) === 'settings' || (activeTab as string) === 'parametres' ? 'settings' :
            activeTab === 'help' || activeTab === 'support' ? 'help' : 'dashboard_home'
          }
          activeSpace={selectedSpace}
          onReturnToHub={handleReturnToHub}
          userRole={selectedSpace === 'teleseller' ? 'telemarketer' : 'seller'}
          onSwitchToTelemarketer={() => {
            setSelectedSpace('teleseller');
            setActiveTab('dashboard');
          }}
          onSwitchRole={(role) => {
            if (role === 'telemarketer') {
              setSelectedSpace('teleseller');
            } else {
              setSelectedSpace('vendor');
            }
            setActiveTab('dashboard');
          }}
          onApplyProfileToEditor={handleApplyProfileToEditor}
          onLoadDocumentToEditor={handleLoadDocumentToEditor}
          onSelectService={handleSelectService}
          onOpenAdmin={onOpenAdmin}
          onOpenPublicProduct={onOpenPublicProduct}
          onOpenPublicStore={onOpenPublicStore}
          onSignOut={handleSignOut}
          onOpenInterviewPrepDocument={(prepData) => {
            setInterviewPrepData(prepData);
            setActiveTab('interview_prep');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onLoadBusinessDocToEditor={(docData) => {
            setBusinessDocData(docData);
            setActiveTab(docData.type === 'devis' ? 'devis' : 'facture');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenInvoiceGenerator={(customer, type = 'facture', business) => {
            setBusinessDocData(prev => {
              let updated = { ...prev, type };
              if (customer) {
                updated = {
                  ...updated,
                  customerId: customer.id,
                  client: {
                    ...updated.client,
                    companyName: customer.name,
                    phone: customer.phone || '',
                    email: customer.email || '',
                    address: customer.address || '',
                    ninea: customer.ninea || ''
                  }
                };
              }
              if (business) {
                updated = {
                  ...updated,
                  businessId: business.id,
                  issuer: {
                    ...updated.issuer,
                    companyName: business.companyName,
                    phone: business.phone || '',
                    email: business.email || '',
                    address: business.address || '',
                    ninea: business.ninea || '',
                    logoUrl: business.logoUrl || ''
                  }
                };
              }
              return updated;
            });
            setActiveTab(type);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onOpenDedicatedPreview={handleOpenDocumentDedicatedPreview}
          onGenerateInvoiceForOrder={handleGenerateInvoiceFromOrder}
        />
      ) : isTemplatesView ? (
        <div className="flex-1 w-full bg-[#090D16] min-h-screen">
          <TemplatesView
            initialService={templatesService}
            onSelectCVTemplate={handleSelectCVTemplate}
            onSelectLetterTemplate={handleSelectLetterTemplate}
            onSelectBusinessTemplate={handleSelectBusinessTemplate}
            onBackToDashboard={() => navigateToView('dashboard')}
          />
        </div>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-7 space-y-6">
        
        {/* Success Alert Box */}
        {successMessage && (
          <div className="p-3.5 bg-emerald-950/80 border border-emerald-500/40 rounded-2xl text-emerald-200 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-lg animate-in fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span className="font-bold">{successMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-emerald-400 hover:text-white font-bold text-xs cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* Error Alert Box */}
        {errorMessage && (
          <div className="p-3.5 bg-rose-950/80 border border-rose-500/40 rounded-2xl text-rose-200 text-xs sm:text-sm flex items-center justify-between gap-3 shadow-lg">
            <span>{errorMessage}</span>
            <button
              type="button"
              onClick={() => setErrorMessage(null)}
              className="text-rose-400 hover:text-white font-bold text-xs cursor-pointer"
            >
              Fermer
            </button>
          </div>
        )}

        {/* Top Navigation Bar: Back to Dashboard & Change Template */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 border border-slate-800 p-2.5 sm:p-3.5 rounded-2xl shadow-sm">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigateToView('dashboard')}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white text-xs font-bold transition-all cursor-pointer shadow-sm border border-slate-700/60"
            >
              <ArrowLeft className="w-4 h-4 text-indigo-400" />
              <span>← Tableau de Bord</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const service = (activeTab.startsWith('letter') ? 'letter' : activeTab.startsWith('devis') ? 'devis' : activeTab.startsWith('facture') ? 'facture' : activeTab.startsWith('pack_business') ? 'pack_business' : 'cv') as any;
                navigateToView('templates', service);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 text-indigo-300 text-xs font-bold transition-all cursor-pointer border border-indigo-500/30"
            >
              <Layers className="w-3.5 h-3.5 text-indigo-400" />
              <span>Changer de Modèle (Galerie)</span>
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400 font-semibold">
            <span className="hidden sm:inline">Étape 3 / 4 : Saisie & Génération IA</span>
            <span className="px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-300 text-[10px] font-black uppercase">
              Éditeur Actif
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* VIEW 2A-GAL : GALERIE DES MODÈLES CV                                      */}
        {/* ========================================================================= */}
        {activeTab === 'cv_gallery' && (
          <div className="w-full bg-[#090D16] min-h-screen">
            <CVTemplateGallery
              selectedTemplateId={formData.templateStyle}
              selectedColor={formData.themeColor}
              onSelectTemplate={handleSelectCVTemplate}
              onGoServices={() => navigateToView('dashboard')}
              isVipActive={isVip || userProfile?.subscriptionStatus === 'active'}
              onOpenPaywall={(tpl) => {
                setPaywallRestrictionReason('template_pro');
                setPaymentDocTitle(`Modèle Pro : ${tpl.label}`);
                setIsPaymentModalOpen(true);
              }}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2A : SAISIE DU CV PRO ATS (1 000 FCFA)                               */}
        {/* ========================================================================= */}
        {activeTab === 'cv' && (
          <div className="space-y-6 animate-in fade-in max-w-5xl mx-auto">
            <StepForm
              formData={formData}
              onChange={setFormData}
              onSubmit={handleGenerate}
              onPreview={() => setActiveTab('cv_preview')}
              isLoading={isLoading}
              hideModeSelector={true}
              forceMode="cv_only"
              onChangeTemplateRequest={() => navigateToView('templates', 'cv')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 2B : APERÇU PLEIN ÉCRAN DU CV PRO ATS                                */}
        {/* ========================================================================= */}
        {activeTab === 'cv_preview' && (
          <div className="animate-in fade-in">
            <DocumentDedicatedPreview
              docType="cv"
              formData={formData}
              setFormData={setFormData}
              aiData={aiData}
              businessDocData={businessDocData}
              setBusinessDocData={setBusinessDocData}
              isPaid={isCurrentDocPaid}
              isVipActive={isVip}
              isEditingDirectly={isEditingDirectly}
              setIsEditingDirectly={setIsEditingDirectly}
              onEditForm={() => {
                setActiveTab('cv');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPayToUnlock={() => handleOpenPaymentModal('cv')}
              onDownloadPDF={downloadCVPDF}
              onExportDocx={handleExportDOCX}
              isGeneratingPDF={isGeneratingPDF}
              isGeneratingDocx={isGeneratingDocx}
              onPrint={downloadCVPDF}
              onGoServices={() => navigateToView('dashboard')}
              onOpenInterviewPrep={() => {
                if (interviewPrepData) {
                  setActiveTab('interview_prep');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  setIsInterviewOfferOpen(true);
                }
              }}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3A-GAL : GALERIE MODÈLES LETTRE DE MOTIVATION                        */}
        {/* ========================================================================= */}
        {activeTab === 'letter_gallery' && (
          <LetterTemplateGallery
            selectedStyleId={formData.templateStyle as any}
            selectedLetterType={formData.letterType}
            onSelectTemplate={handleSelectLetterTemplate}
            onGoServices={() => navigateToView('dashboard')}
          />
        )}

        {/* ========================================================================= */}
        {/* VIEW 3A : SAISIE LETTRE DE MOTIVATION (1 000 FCFA)                        */}
        {/* ========================================================================= */}
        {activeTab === 'letter' && (
          <div className="space-y-6 animate-in fade-in max-w-5xl mx-auto">
            <LetterEditorForm
              formData={formData}
              onChange={setFormData}
              onGenerate={handleGenerate}
              onPreview={() => setActiveTab('letter_preview')}
              isLoading={isLoading}
              onOpenWizard={() => handleOpenPaymentModal('letter')}
              onChangeTemplateRequest={() => navigateToView('templates', 'letter')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 3B : APERÇU PLEIN ÉCRAN DE LA LETTRE                                 */}
        {/* ========================================================================= */}
        {activeTab === 'letter_preview' && (
          <div className="animate-in fade-in">
            <DocumentDedicatedPreview
              docType="letter"
              formData={formData}
              setFormData={setFormData}
              aiData={aiData}
              businessDocData={businessDocData}
              setBusinessDocData={setBusinessDocData}
              isPaid={isCurrentDocPaid}
              isVipActive={isVip}
              isEditingDirectly={isEditingDirectly}
              setIsEditingDirectly={setIsEditingDirectly}
              onEditForm={() => {
                setActiveTab('letter');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPayToUnlock={() => handleOpenPaymentModal('letter')}
              onDownloadPDF={downloadLetterPDF}
              onExportDocx={handleExportDOCX}
              isGeneratingPDF={isGeneratingPDF}
              isGeneratingDocx={isGeneratingDocx}
              onPrint={downloadLetterPDF}
              onGoServices={() => navigateToView('dashboard')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 4A-GAL : GALERIE MODÈLES DE DEVIS PROFESSIONNEL                      */}
        {/* ========================================================================= */}
        {activeTab === 'devis_gallery' && (
          <BusinessDocTemplateGallery
            docType="devis"
            selectedTemplateId={businessDocData.templateStyle}
            selectedColor={businessDocData.themeColor}
            onSelectTemplate={(tplId, theme) => handleSelectBusinessTemplate('devis', tplId, theme)}
            onGoServices={() => navigateToView('dashboard')}
          />
        )}

        {/* ========================================================================= */}
        {/* VIEW 4A : SAISIE DEVIS PROFESSIONNEL (1 000 FCFA)                         */}
        {/* ========================================================================= */}
        {activeTab === 'devis' && (
          <div className="space-y-6 animate-in fade-in max-w-5xl mx-auto">
            <DevisFactureForm
              data={businessDocData}
              onChange={setBusinessDocData}
              onOpenWizard={() => handleGenerateBusinessDoc('devis')}
              onPreview={() => setActiveTab('devis_preview')}
              hideTypeSwitch={true}
              onChangeTemplateRequest={() => navigateToView('templates', 'devis')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 4B : APERÇU PLEIN ÉCRAN DU DEVIS                                     */}
        {/* ========================================================================= */}
        {activeTab === 'devis_preview' && (
          <div className="animate-in fade-in">
            <DocumentDedicatedPreview
              docType="devis"
              formData={formData}
              setFormData={setFormData}
              aiData={aiData}
              businessDocData={businessDocData}
              setBusinessDocData={setBusinessDocData}
              isPaid={isCurrentDocPaid}
              isVipActive={isVip}
              isEditingDirectly={isEditingDirectly}
              setIsEditingDirectly={setIsEditingDirectly}
              onEditForm={() => {
                setActiveTab('devis');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPayToUnlock={() => handleOpenPaymentModal('devis')}
              onDownloadPDF={downloadBusinessDocPDF}
              onExportDocx={handleExportDOCX}
              isGeneratingPDF={isGeneratingPDF}
              isGeneratingDocx={isGeneratingDocx}
              onPrint={downloadBusinessDocPDF}
              onGoServices={() => navigateToView('dashboard')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 5A-GAL : GALERIE MODÈLES DE FACTURE CLIENT                           */}
        {/* ========================================================================= */}
        {activeTab === 'facture_gallery' && (
          <BusinessDocTemplateGallery
            docType="facture"
            selectedTemplateId={businessDocData.templateStyle}
            selectedColor={businessDocData.themeColor}
            onSelectTemplate={(tplId, theme) => handleSelectBusinessTemplate('facture', tplId, theme)}
            onGoServices={() => navigateToView('dashboard')}
          />
        )}

        {/* ========================================================================= */}
        {/* VIEW 5A : SAISIE FACTURE CLIENT (1 000 FCFA)                              */}
        {/* ========================================================================= */}
        {activeTab === 'facture' && (
          <div className="space-y-6 animate-in fade-in max-w-5xl mx-auto">
            <DevisFactureForm
              data={businessDocData}
              onChange={setBusinessDocData}
              onOpenWizard={() => handleGenerateBusinessDoc('facture')}
              onPreview={() => setActiveTab('facture_preview')}
              hideTypeSwitch={true}
              onChangeTemplateRequest={() => navigateToView('templates', 'facture')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 5B : APERÇU PLEIN ÉCRAN DE LA FACTURE                                */}
        {/* ========================================================================= */}
        {activeTab === 'facture_preview' && (
          <div className="animate-in fade-in">
            <DocumentDedicatedPreview
              docType="facture"
              formData={formData}
              setFormData={setFormData}
              aiData={aiData}
              businessDocData={businessDocData}
              setBusinessDocData={setBusinessDocData}
              isPaid={isCurrentDocPaid}
              isVipActive={isVip}
              isEditingDirectly={isEditingDirectly}
              setIsEditingDirectly={setIsEditingDirectly}
              onEditForm={() => {
                setActiveTab('facture');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPayToUnlock={() => handleOpenPaymentModal('facture')}
              onDownloadPDF={downloadBusinessDocPDF}
              onExportDocx={handleExportDOCX}
              isGeneratingPDF={isGeneratingPDF}
              isGeneratingDocx={isGeneratingDocx}
              onPrint={downloadBusinessDocPDF}
              onGoServices={() => navigateToView('dashboard')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 7A-GAL : GALERIE MODÈLES PACK BUSINESS                               */}
        {/* ========================================================================= */}
        {activeTab === 'pack_business_gallery' && (
          <BusinessDocTemplateGallery
            docType="pack_business"
            selectedTemplateId={businessDocData.templateStyle}
            selectedColor={businessDocData.themeColor}
            onSelectTemplate={(tplId, theme) => handleSelectBusinessTemplate('pack_business', tplId, theme)}
            onGoServices={() => navigateToView('dashboard')}
          />
        )}

        {/* ========================================================================= */}
        {/* VIEW 7A : SAISIE PACK BUSINESS (1 499 FCFA)                               */}
        {/* ========================================================================= */}
        {activeTab === 'pack_business' && (
          <div className="space-y-6 animate-in fade-in max-w-5xl mx-auto">
            <div className="bg-white border-2 border-amber-300 rounded-2xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-black uppercase bg-amber-100 text-amber-900 px-2.5 py-1 rounded-md">
                  Pack Business Pro (Devis + Facture)
                </span>
                <span className="text-xs font-black text-amber-800">1 499 FCFA</span>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setPackBusinessSubTab('devis');
                      setBusinessDocData(prev => ({ ...prev, type: 'devis' }));
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      packBusinessSubTab === 'devis'
                        ? 'bg-amber-500 text-slate-950 font-black shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>1. Formulaire Devis</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPackBusinessSubTab('facture');
                      setBusinessDocData(prev => ({ ...prev, type: 'facture' }));
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      packBusinessSubTab === 'facture'
                        ? 'bg-emerald-600 text-white font-black shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Receipt className="w-3.5 h-3.5" />
                    <span>2. Formulaire Facture</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setActiveTab('pack_business_preview')}
                  className="px-3.5 py-2 rounded-xl text-xs font-black bg-slate-900 hover:bg-slate-800 text-white flex items-center gap-1.5 transition-all cursor-pointer shadow-sm active:scale-95"
                >
                  <Eye className="w-3.5 h-3.5 text-amber-300" />
                  <span>Aperçu Pack Plein Écran</span>
                </button>
              </div>
            </div>

            <DevisFactureForm
              data={businessDocData}
              onChange={setBusinessDocData}
              onOpenWizard={() => handleGenerateBusinessDoc('pack_business')}
              onPreview={() => setActiveTab('pack_business_preview')}
              hideTypeSwitch={false}
              onChangeTemplateRequest={() => navigateToView('templates', 'pack_business')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 7B : APERÇU PLEIN ÉCRAN DU PACK BUSINESS                             */}
        {/* ========================================================================= */}
        {activeTab === 'pack_business_preview' && (
          <div className="animate-in fade-in">
            <DocumentDedicatedPreview
              docType="pack_business"
              formData={formData}
              setFormData={setFormData}
              aiData={aiData}
              businessDocData={businessDocData}
              setBusinessDocData={setBusinessDocData}
              isPaid={isCurrentDocPaid}
              isVipActive={isVip}
              packBusinessSubTab={packBusinessSubTab}
              setPackBusinessSubTab={setPackBusinessSubTab}
              isEditingDirectly={isEditingDirectly}
              setIsEditingDirectly={setIsEditingDirectly}
              onEditForm={() => {
                setActiveTab('pack_business');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onPayToUnlock={() => handleOpenPaymentModal('pack_business')}
              onDownloadPDF={downloadBusinessDocPDF}
              onExportDocx={handleExportDOCX}
              isGeneratingPDF={isGeneratingPDF}
              isGeneratingDocx={isGeneratingDocx}
              onPrint={downloadBusinessDocPDF}
              onGoServices={() => navigateToView('dashboard')}
            />
          </div>
        )}

        {/* ========================================================================= */}
        {/* VIEW 9 : FICHE DE PRÉPARATION D'ENTRETIEN RH PERSONNALISÉE                */}
        {/* ========================================================================= */}
        {activeTab === 'interview_prep' && interviewPrepData && (
          <div className="animate-in fade-in max-w-5xl mx-auto space-y-6">
            <InterviewPrepView
              data={interviewPrepData}
              onBackToDashboard={() => navigateToView('dashboard')}
              onBackToCV={() => {
                setActiveTab('cv_preview');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSaveToProfile={(savedData) => {
                setInterviewPrepData(savedData);
                const nowIso = new Date().toISOString();
                const prepDoc: SavedUserDocument = {
                  id: savedData.id || `PREP-${Date.now()}`,
                  userId: auth.currentUser?.uid || 'guest-user',
                  title: `Fiche Entretien RH - ${savedData.candidateName || formData?.personalInfo?.firstName || 'Candidat'} (${savedData.targetJob || formData?.personalInfo?.targetJob || 'Poste Cible'})`,
                  generationMode: 'interview_prep' as any,
                  formData: formData,
                  aiData: aiData,
                  interviewPrepData: savedData,
                  createdAt: savedData.createdAt || nowIso,
                  updatedAt: nowIso,
                  isPaid: true
                };
                try {
                  const docKey = getLocalDocumentsKey(auth.currentUser?.uid);
                  const raw = localStorage.getItem(docKey);
                  let list: SavedUserDocument[] = raw ? JSON.parse(raw) : [];
                  list = [prepDoc, ...list.filter(d => d.id !== prepDoc.id)];
                  localStorage.setItem(docKey, JSON.stringify(list));
                } catch (e) {}
                if (auth.currentUser) {
                  saveUserDocument(prepDoc).catch(() => {});
                }
                setSuccessMessage("Fiche d'entretien enregistrée dans votre Espace !");
                setTimeout(() => setSuccessMessage(null), 3000);
              }}
            />
          </div>
        )}

        </main>
      )}

      {/* 2.5. POST-GENERATION RH INTERVIEW PREP OFFER MODAL */}
      <InterviewPrepOfferModal
        isOpen={isInterviewOfferOpen}
        onClose={() => setIsInterviewOfferOpen(false)}
        onAccept={handleGenerateInterviewPrep}
        candidateName={`${formData?.personalInfo?.firstName || ''} ${formData?.personalInfo?.lastName || ''}`.trim() || 'Candidat'}
        targetJob={formData?.personalInfo?.targetJob || 'votre poste cible'}
        targetCompany={formData?.targetCompany}
        isLoading={isGeneratingInterviewPrep}
      />

      {/* 2.6. WATERMARK PAYWALL MODAL (300 XOF ACHAT À L'ACTE OU 4 300 XOF VIP ILLIMITÉ) */}
      <WatermarkPaywallModal
        isOpen={isWatermarkModalOpen}
        onClose={() => setIsWatermarkModalOpen(false)}
        documentTitle={watermarkDocTitle}
        userBalance={userBalance}
        userCredits={userProfile?.credits || 0}
        onSelectPayPerUse={handlePayPerUseUnlock}
        onSelectVip={handleVipUnlock}
      />

      {/* 3. MODERN PAYWALL & PRICING MODAL ("PASS VIP & BUSINESS" + PAIEMENT À L'ACTE) */}
      <PaywallModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        documentTitle={paymentDocTitle}
        documentTypeLabel={paymentDocTypeLabel}
        targetDocId={currentDocId}
        documentPrice={paymentPrice}
        restrictionReason={paywallRestrictionReason}
        userBalance={userBalance}
        userId={currentUser?.uid}
        userEmail={currentUser?.email || undefined}
        userName={currentUser?.displayName || undefined}
        onOpenRechargeModal={() => {
          setIsPaymentModalOpen(false);
          setIsRechargeModalOpen(true);
        }}
        onUnlocked={() => {
          setIsCurrentDocPaid(true);
          setVictoryDocTitle(paymentDocTitle || 'Document Professionnel');
          setIsVictoryModalOpen(true);
          setSuccessMessage('Félicitations, votre document est débloqué');
          setTimeout(() => setSuccessMessage(null), 4500);
        }}
        onDownloadAction={(format) => {
          setIsCurrentDocPaid(true);
          setVictoryDocTitle(paymentDocTitle || 'Document Professionnel');
          setIsVictoryModalOpen(true);
          if (format === 'pdf') {
            if (activeTab === 'cv_preview') downloadCVPDF();
            else if (activeTab === 'letter_preview') downloadLetterPDF();
            else downloadBusinessDocPDF();
          } else {
            handleExportDOCX();
          }
        }}
        onBalanceUpdated={(newBal) => {
          setUserBalance(newBal);
        }}
        contentData={{
          formData,
          aiData,
          businessDocData,
          generationMode: (
            paymentDocType === 'letter' ? 'letter_only'
            : paymentDocType === 'devis' ? 'devis'
            : paymentDocType === 'facture' ? 'facture'
            : paymentDocType === 'pack_business' ? 'pack_business'
            : 'cv_only'
          )
        }}
        documentData={{
          title: paymentDocTitle,
          formData,
          aiData,
          businessDocData
        }}
      />


      {/* 4. RECHARGE WALLET MODAL */}
      <RechargeWalletModal
        isOpen={isRechargeModalOpen}
        onClose={() => setIsRechargeModalOpen(false)}
        userBalance={userBalance}
        userId={currentUser?.uid}
        userEmail={currentUser?.email || undefined}
        userName={currentUser?.displayName || undefined}
        onSuccess={(addedAmount) => {
          const newBal = userBalance + addedAmount;
          setUserBalance(newBal);
          
          const profileKey = getLocalProfileKey(currentUser?.uid);
          const profileStr = localStorage.getItem(profileKey);
          let profileObj: any = {};
          if (profileStr) {
            try { profileObj = JSON.parse(profileStr); } catch (e) {}
          }
          profileObj.balance = newBal;
          localStorage.setItem(profileKey, JSON.stringify(profileObj));

          setSuccessMessage(`Solde rechargé avec succès (+${(addedAmount || 0).toLocaleString('fr-FR')} FCFA) !`);
          setTimeout(() => setSuccessMessage(null), 4000);
        }}
      />

      {/* 5. AUTH MODAL (LOGIN & SIGNUP WITH DIRECT REDIRECT TO DASHBOARD) */}
      <AuthModal
        isOpen={isAuthModalOpen}
        initialMode={authModalInitialMode}
        onClose={() => setIsAuthModalOpen(false)}
        onSuccess={() => {
          setIsAuthModalOpen(false);
          const savedRole = typeof window !== 'undefined' ? localStorage.getItem('dokya_user_role') : null;
          if (savedRole === 'telemarketer') {
            navigateToView('telemarketer');
          } else {
            navigateToView('dashboard');
          }
        }}
      />

      {/* 6. VICTORY & CELEBRATION MODAL */}
      <VictoryModal
        isOpen={isVictoryModalOpen}
        onClose={() => setIsVictoryModalOpen(false)}
        documentTitle={victoryDocTitle || paymentDocTitle || 'Document Professionnel'}
        onDownloadAction={(format) => {
          setIsCurrentDocPaid(true);
          if (format === 'pdf') {
            if (activeTab === 'cv_preview') downloadCVPDF();
            else if (activeTab === 'letter_preview') downloadLetterPDF();
            else downloadBusinessDocPDF();
          } else {
            handleExportDOCX();
          }
        }}
        onViewDocumentAction={() => {
          setIsVictoryModalOpen(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        actionButtonLabel="Consulter mon document"
      />

    </div>
  );
}
