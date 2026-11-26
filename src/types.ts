export interface PersonalInfo {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  address: string;
  city: string; // e.g. Dakar, Thiès, Saint-Louis, Abidjan...
  country: string;
  targetJob: string;
  linkedin?: string;
  portfolio?: string;
  photoUrl?: string;
}

export interface Experience {
  id: string;
  company: string;
  position: string;
  location: string;
  startDate: string;
  endDate: string;
  current?: boolean;
  description?: string;
  optimizedDescription?: string[];
}

export interface Education {
  id: string;
  institution: string; // e.g., UCAD, ESP Dakar, BEM, ISM, INP-HB
  degree: string;
  fieldOfStudy: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description?: string;
}

export interface SkillCategory {
  category: string; // e.g. Technique, Logiciels, Soft Skills
  skills: string[];
}

export interface Language {
  name: string; // e.g. Français, Wolof, Anglais, Espagnol
  level: 'Débutant' | 'Intermédiaire' | 'Avancé' | 'Courant' | 'Bilingue / Maternelle';
}

export type GenerationMode = 'cv_only' | 'letter_only' | 'full_pack' | 'devis' | 'facture' | 'pack_business' | 'pass_illimite';

export type DokyaSpace = 'hub' | 'career' | 'vendor' | 'teleseller';

export interface EbookCoverProposal {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  genreBadge?: string;
  tagline?: string;
  artStyle?: 'photorealistic' | 'illustration' | 'minimalist' | 'abstract' | string;
  artStyleLabel?: string;
  paletteName: string;
  bgGradient: string;
  bgPattern?: 'grid' | 'dots' | 'radial' | 'minimal' | 'waves' | 'mesh' | 'gold_frame' | 'geometric' | 'stars' | 'watercolor' | 'marble';
  textColor: string;
  subtitleColor: string;
  accentColor: string;
  fontFamily: 'serif' | 'sans' | 'display' | 'mono';
  layoutVariant: 'centered' | 'editorial' | 'bold_modern' | 'split_frame' | 'minimalist_luxury' | 'geometric' | 'illustrated_storybook' | 'cinematic_poster';
  coverArtEmojiOrIcon?: string;
  artImageUrl?: string;
  imagePrompt?: string;
  artTexture?: 'linen' | 'leather' | 'marble' | 'parchment' | 'gold_foil' | 'slate' | 'cyber_grid' | 'watercolor_paper' | 'none';
  customImageUrl?: string;
}

export interface EbookBackCoverProposal {
  id: string;
  synopsis: string;
  authorBio: string;
  keyTakeaways: string[];
  quoteOrCallToAction: string;
  artStyle?: 'photorealistic' | 'illustration' | 'minimalist' | 'abstract' | string;
  artStyleLabel?: string;
  paletteName?: string;
  isbnNumber?: string;
  barcodeDigits?: string;
  bgGradient: string;
  textColor: string;
  accentColor: string;
  layoutVariant: 'card_synopsis' | 'editorial_split' | 'minimal_quote' | 'author_focus' | 'illustrated_story' | 'cinematic_dark';
  artImageUrl?: string;
  imagePrompt?: string;
  artTexture?: 'linen' | 'leather' | 'marble' | 'parchment' | 'gold_foil' | 'slate' | 'cyber_grid' | 'watercolor_paper' | 'none';
  customImageUrl?: string;
}

export interface EbookTOCItem {
  id: string;
  chapterNumber: number;
  title: string;
  summary?: string;
}

export interface EbookChapter {
  id: string;
  chapterNumber: number;
  title: string;
  subtitle?: string;
  content: string;
  keyTakeaways?: string[];
  readingTimeMinutes?: number;
}

export interface BookPlanSection {
  id?: string;
  chapterTitle: string;
  sectionTitle: string;
  summary: string;
  content?: string;
  wordCount?: number;
  status?: 'pending' | 'generating' | 'completed' | 'error';
}

export interface EbookData {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  language: string; // 'Français' | 'Anglais' | 'Espagnol' | 'Arabe' | 'Allemand' | 'Italien' | 'Portugais' | 'Wolof'
  genre: string;
  targetAudience: string;
  tone: string;
  summaryOrPrompt: string;
  userSynopsisOrIdeas?: string;
  chapterCount: number;
  targetPageCount: number; // Nombre exact de pages que le livre doit contenir (ex: 5, 10, 15, 20, 30, 50, 100...)
  pageFormat: '6x9' | 'A5' | 'A4'; // 6x9 standard self-publishing
  fontFamily: 'serif' | 'sans' | 'garamond';
  fontSize: 'normal' | 'large' | 'compact';
  
  // Étape 1 : Couverture Avant (Front Cover)
  frontCover: {
    selectedIndex: number;
    proposals: EbookCoverProposal[];
    customPrompt: string;
    customImageUrl: string;
    mode: 'proposal' | 'custom_prompt' | 'uploaded';
  };

  // Étape 2 : Page de Fermeture (Quatrième de couverture / Back Cover)
  backCover: {
    selectedIndex: number;
    proposals: EbookBackCoverProposal[];
    customPrompt: string;
    customImageUrl: string;
    mode: 'proposal' | 'custom_prompt' | 'uploaded';
  };

  // Étape 3 : Rédaction & Structure
  bookPlan?: BookPlanSection[];
  tableOfContents: EbookTOCItem[];
  chapters: EbookChapter[];
  
  currentStep: 1 | 2 | 3;
  createdAt: string;
  updatedAt: string;
}

export interface BusinessDocItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  total: number;
  productId?: string;
  sku?: string;
  purchasePrice?: number;
}

export interface IssuerInfo {
  name: string;
  companyName: string;
  ninea?: string;
  rc?: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  logoUrl?: string;
}

export interface ClientInfo {
  name: string;
  companyName?: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  country: string;
  ninea?: string;
  rc?: string;
}

export interface PaymentInfo {
  waveNumber?: string;
  orangeMoneyNumber?: string;
  freeMoneyNumber?: string;
  bankName?: string;
  ibanOrRib?: string;
  accountName?: string;
  paymentTerms?: string;
}

export type BusinessDocTemplateId = 
  | 'classique_ohada'
  | 'minimaliste_pro'
  | 'corporate_executif'
  | 'modern_clean'
  | 'compact_business'
  | 'freelance_creative'
  | 'deux_colonnes'
  | 'standard_international'
  | 'btp_service'
  | 'elegant_line';

export interface BusinessDocTemplateOption {
  id: BusinessDocTemplateId;
  name: string;
  description: string;
  badge?: string;
  isFree?: boolean; // true = Gratuit (formule free), false = PRO
}

export interface BusinessDocData {
  id?: string;
  type: 'devis' | 'facture';
  docNumber: string;
  issueDate: string;
  dueDate?: string;
  validityDays?: number;
  templateId?: BusinessDocTemplateId;
  issuer: IssuerInfo;
  client: ClientInfo;
  items: BusinessDocItem[];
  applyVat: boolean;
  vatRate: number; // 18% standard UEMOA
  discountPercent: number;
  depositAmount?: number; // Acompte versé en FCFA
  themeStyle?: 'indigo' | 'emerald' | 'amber' | 'slate';
  themeColor?: string;
  templateStyle?: string;
  companyName?: string;
  companyAddress?: string;
  companyPhone?: string;
  companyEmail?: string;
  companyNinea?: string;
  clientName?: string;
  clientAddress?: string;
  clientPhone?: string;
  clientEmail?: string;
  clientNinea?: string;
  paymentMethod?: string;
  paymentDetails?: string;
  signatoryName?: string;
  signatoryRole?: string;
  signatureDate?: string;
  notes?: string;
  paymentInfo: PaymentInfo;
  currency: string; // 'FCFA'
  status?: 'brouillon' | 'envoye' | 'valide' | 'paye';
  customerId?: string;
  businessId?: string;
  orderId?: string;
  paymentStatus?: 'PAID' | 'UNPAID';
  quoteStatus?: 'BROUILLON' | 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE';
  paidAt?: string;
  paymentDate?: string;
  docId?: string;
  stockDeducted?: boolean;
}

export interface UserBusiness {
  id: string;
  companyName: string;
  phone: string;
  email: string;
  address: string;
  ninea: string;
  logoUrl?: string;
  isDefault: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export interface Customer {
  id: string;
  name: string; // Nom ou Entreprise
  phone: string; // Numéro WhatsApp (+221...)
  email: string;
  address: string;
  ninea?: string; // Facultatif
  paymentTerms?: string; // Conditions (ex: Comptant, 15 jours)
  notes?: string;
  totalSpent?: number; // Total réglé / encaissé en FCFA
  totalBilled?: number; // Total facturé
  totalUnpaid?: number; // Total impayé
  createdAt?: any;
  updatedAt?: any;
}

export interface Product {
  id: string;
  businessId: string;
  userId?: string; // UID de l'utilisateur propriétaire
  name: string;
  sku?: string;
  purchasePrice: number; // Prix d'achat (FCFA)
  sellingPrice: number;  // Prix de vente (FCFA)
  quantity: number;      // Quantité en stock
  lowStockThreshold: number; // default: 3
  createdAt?: any;
  updatedAt?: any;
}

export interface BusinessInvoice {
  id: string;
  userId?: string;
  businessId?: string;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerNinea?: string;
  docNumber: string;
  type: 'devis' | 'facture';
  totalHT: number;
  totalTTC: number;
  currency: string;
  status: 'PAID' | 'UNPAID';
  quoteStatus?: 'BROUILLON' | 'EN_ATTENTE' | 'ACCEPTE' | 'REFUSE';
  paidAt?: string;
  issueDate: string;
  dueDate?: string;
  businessDocData?: BusinessDocData;
  items?: BusinessDocItem[];
  stockDeducted?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

export type LetterCategory = 
  | 'candidature' // Candidature & Carrière (Motivation, Stage, Démission, Recommandation)
  | 'administration' // Administration & Formalités (Demande d'explication, Demande de congé, Visa, Procuration, Résiliation)
  | 'business' // Business & Commercial (Proposition commerciale, Relance de paiement, Partenariat)
  | 'sur_mesure'; // Sur-Mesure / Autre (Saisie totalement libre du sujet)

export type CoverLetterType = 
  // Candidature & Carrière
  | 'offre' // Réponse à une offre d'emploi
  | 'spontanee' // Candidature spontanée
  | 'motivation' // Lettre de motivation classique
  | 'stage' // Demande de stage / alternance
  | 'demission' // Lettre de démission
  | 'recommandation' // Recommandation / Réseau
  | 'reconversion' // Reconversion professionnelle
  // Administration & Formalités
  | 'demande_explication' // Réponse à demande d'explication
  | 'demande_conge' // Demande de congé annuel / exceptionnel
  | 'visa' // Demande de visa / attestation consulaire
  | 'procuration' // Procuration officielle
  | 'resiliation' // Résiliation de contrat / bail / abonnement
  // Business & Commercial
  | 'proposition_commerciale' // Proposition commerciale / devis d'accompagnement
  | 'relance_paiement' // Relance de paiement / facture impayée
  | 'partenariat' // Demande de partenariat stratégique
  // Sur-Mesure / Autre
  | 'sur_mesure' // Saisie totalement libre du sujet
  | 'autre'
  | string;

export type CoverLetterStyle = 
  | 'moderne_epuree'
  | 'executive_classique'
  | 'creative_accent'
  | 'minimaliste_chic'
  | 'impact_direct'
  | 'diplomatique';

export type LetterTone = 'Formelle' | 'Dynamique' | 'Convaincante' | 'Chaleureuse';

export interface CustomSection {
  id: string;
  title: string;
  content: string;
}

export interface FreeTextBlock {
  id: string;
  title?: string;
  text: string;
  style?: 'badge' | 'card' | 'banner' | 'quote' | 'simple';
  bgColor?: string;
  textColor?: string;
}

export interface CVFormData {
  generationMode?: GenerationMode; // 'full' (CV + Lettre) or 'letter_only' (Lettre de motivation seule)
  letterCategory?: LetterCategory; // Catégorie universelle de lettre
  letterType?: CoverLetterType; // Type de lettre sélectionné
  targetCompany?: string; // Nom de l'entreprise cible ou Destinataire
  letterSubject?: string; // Objet de la lettre (pour administration, business ou sur-mesure)
  letterInstructions?: string; // Contexte & Consignes particulières pour la lettre
  highlightsSummary?: string; // Résumé rapide des points forts / expériences (rétrocompatibilité)
  letterTone?: LetterTone; // Ton de rédaction de la lettre
  
  // Conditional fields
  diplomaOrSchool?: string; // Si Stage / Alternance: Diplôme préparé / École
  previousCareer?: string; // Si Reconversion: Ancien métier / Domaine d'origine
  referrerNameAndRole?: string; // Si Recommandation: Nom et rôle de la personne qui me recommande

  personalInfo: PersonalInfo;
  experiences: Experience[];
  education: Education[];
  skills: SkillCategory[];
  languages: Language[];
  hobbies?: string[];
  customSections?: CustomSection[];
  freeTextBlocks?: FreeTextBlock[];
  targetSector?: string;
  templateStyle?: TemplateStyle;
  themeColor?: string;
  aiOptimizedData?: any;

  // Visual & Manual Customization Tools (Canva-like)
  fontSize?: 'small' | 'normal' | 'large';
  spacing?: 'compact' | 'normal' | 'relaxed';
  fontFamily?: 'sans' | 'serif' | 'mono' | 'display';
  photoShape?: 'round' | 'square' | 'rounded' | 'ring';
  textAlign?: 'left' | 'center' | 'justify';
  sectionOrder?: string[]; // Custom order for sections
  hidePhoto?: boolean;
  hideSummary?: boolean;
  hideLanguages?: boolean;
  hideSkills?: boolean;
  hideEducation?: boolean;
  hideExperiences?: boolean;
}

export interface AIOptimizedData {
  profileSummary: string; // 3-line professional hook
  experiences: {
    id: string;
    optimizedDescription: string[];
  }[];
  suggestedKeywords: string[];
  hobbies?: string[]; // 3-4 smart, prestigious hobbies tailored to the role
  enrichedSkills?: SkillCategory[];
  coverLetter: {
    subject: string;
    greeting: string;
    opening: string;
    bodyParagraphs: string[];
    callToAction: string;
    closing: string;
  };
  interviewTips?: string[];
}

export type TemplateStyle = 
  // Modèles Sans Photo (1 à 30)
  | 'moderne' 
  | 'classique' 
  | 'elegant' 
  | 'creative' 
  | 'executive' 
  | 'minimal' 
  | 'tech' 
  | 'compact' 
  | 'prestige' 
  | 'startup'
  | 'swiss_grid'
  | 'nordic_clean'
  | 'monaco_banking'
  | 'tokyo_editorial'
  | 'bauhaus_modern'
  | 'legal_heritage'
  | 'silicon_dark'
  | 'atlantic_navy'
  | 'architect_blueprint'
  | 'eco_forest'
  | 'paris_couture'
  | 'amber_consulting'
  | 'cyber_security'
  | 'zenith_academic'
  | 'vanguard_split'
  | 'diplomatic_affairs'
  | 'financial_audit'
  | 'medical_research'
  | 'supply_chain'
  | 'ngo_humanitarian'

  // Modèles Avec Photo (31 à 50)
  | 'photo_executive'
  | 'photo_modern'
  | 'photo_creative'
  | 'photo_minimal'
  | 'photo_corporate'
  | 'photo_tech'
  | 'photo_sidebar'
  | 'photo_horizon'
  | 'photo_impact'
  | 'photo_medical'
  | 'photo_art_director'
  | 'photo_luxe_gold'
  | 'photo_scandinavian'
  | 'photo_silicon_exec'
  | 'photo_hospitality'
  | 'photo_aviation'
  | 'photo_media_press'
  | 'photo_energy_green'
  | 'photo_fintech_pro'
  | 'photo_quantum_ai';

export interface ThemeOption {
  id: string;
  name: string;
  primaryColor: string;
  secondaryColor: string;
  bgClass: string;
  badgeBg: string;
}

export interface UserSubscription {
  planId: 'PASS_VIP' | 'weekly' | 'monthly' | 'annual' | 'none' | string;
  planName?: string;
  status: 'ACTIVE' | 'INACTIVE' | 'EXPIRED' | 'active' | 'expired' | 'pending' | 'rejected' | 'none';
  activatedAt?: any; // Firestore Timestamp, string or Date
  startedAt?: any;
  expiresAt?: any;   // Firestore Timestamp, string or Date
  autoRenew?: boolean;
  pricePaid?: number;
  paymentMethod?: string;
  unlimitedDownloads?: boolean;
  documentsGeneratedCount?: number;
  receiptImage?: string;
  transactionReference?: string;
  senderPhone?: string;
  countryCode?: string;
  countryName?: string;
  submittedAt?: string;
  adminValidationNote?: string;
  adminNote?: string;
  updatedBy?: string;
}

/**
 * Safely extracts timestamp in milliseconds from Firestore Timestamp, Date, ISO string, or number
 */
export function getTimestampMillis(val: any): number | null {
  if (!val) return null;
  if (typeof val === 'number') return val;
  if (val && typeof val.toDate === 'function') {
    try {
      return val.toDate().getTime();
    } catch (_e) {
      // ignore
    }
  }
  if (val && typeof val.seconds === 'number') {
    return val.seconds * 1000;
  }
  if (typeof val === 'string') {
    const t = new Date(val).getTime();
    return isNaN(t) ? null : t;
  }
  if (val instanceof Date) {
    return val.getTime();
  }
  return null;
}

/**
 * Checks if user has an active VIP Pass (expiresAt / subscriptionEndDate > now)
 * Supports passing CandidateProfile, FirebaseUserProfile, or raw UserSubscription
 */
export function isUserVipActive(userOrProfileOrSub?: { 
  plan?: string;
  subscriptionEndDate?: any;
  subscription?: UserSubscription | any; 
  subscriptionStatus?: string; 
  status?: string; 
  expiresAt?: any;
  subscriptionExpiresAt?: any;
  role?: string;
  userRole?: string;
} | null): boolean {
  if (!userOrProfileOrSub) return false;
  if ((userOrProfileOrSub as any).role === 'admin' || (userOrProfileOrSub as any).userRole === 'admin') return true;
  
  // 1. Check direct 'plan' field
  if ((userOrProfileOrSub as any).plan === 'vip') {
    const endDate = (userOrProfileOrSub as any).subscriptionEndDate || 
                    (userOrProfileOrSub as any).subscriptionExpiresAt || 
                    (userOrProfileOrSub as any).subscription?.expiresAt;
    if (!endDate) return true;
    const endMillis = getTimestampMillis(endDate);
    if (endMillis === null) return true;
    return endMillis > Date.now();
  }

  // 2. If user passed a container object with .subscription
  const sub = (userOrProfileOrSub as any).subscription
    ? (userOrProfileOrSub as any).subscription
    : (('status' in userOrProfileOrSub && !('subscription' in userOrProfileOrSub)) ? userOrProfileOrSub : null);

  if (!sub) {
    return (userOrProfileOrSub as any).subscriptionStatus === 'unlimited' || (userOrProfileOrSub as any).subscriptionStatus === 'active';
  }

  const status = (sub.status || '').toUpperCase();
  if (status !== 'ACTIVE') {
    return false;
  }

  if (!sub.expiresAt) {
    // Active with no expiration date = lifetime/permanent
    return true;
  }

  const expiresMillis = getTimestampMillis(sub.expiresAt);
  if (expiresMillis === null) return true;
  return expiresMillis > Date.now();
}

/**
 * Standard alias for checking VIP status
 */
export const isUserVip = isUserVipActive;

/**
 * Formats remaining subscription time (e.g. "Il reste 18 jours", "Expiré", "Accès à vie")
 */
export function formatRemainingSubscriptionTime(sub?: UserSubscription | any): string {
  if (!sub) return 'Aucun abonnement';
  const status = (sub.status || '').toUpperCase();
  if (status !== 'ACTIVE') {
    if (status === 'EXPIRED') return 'Expiré';
    if (status === 'INACTIVE') return 'Suspendu / Inactif';
    return 'Inactif';
  }
  if (!sub.expiresAt) {
    return 'Accès permanent (À vie)';
  }
  const expiresMillis = getTimestampMillis(sub.expiresAt);
  if (expiresMillis === null) return 'Accès permanent (À vie)';
  const diff = expiresMillis - Date.now();
  if (diff <= 0) return 'Expiré';
  
  const diffDays = Math.floor(diff / (1000 * 60 * 60 * 24));
  const diffHours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
  
  if (diffDays > 3650) {
    return 'Accès permanent (À vie)';
  }
  if (diffDays > 365) {
    const years = Math.floor(diffDays / 365);
    const remDays = diffDays % 365;
    return `Il reste ${years} an(s)${remDays > 0 ? ` et ${remDays} j` : ''}`;
  }
  if (diffDays > 0) {
    return `Il reste ${diffDays} jour${diffDays > 1 ? 's' : ''}`;
  }
  if (diffHours > 0) {
    return `Il reste ${diffHours} heure${diffHours > 1 ? 's' : ''}`;
  }
  return 'Expire dans moins d\'une heure';
}

export type UserRole = 'user' | 'seller' | 'admin' | 'candidate' | 'telemarketer';
export type SubscriptionPlan = 'free' | 'monthly' | 'six_months' | 'yearly';
export type SubscriptionStatus = 'active' | 'inactive' | 'expired' | 'free' | 'pro' | 'unlimited' | 'pending';

export interface CandidateProfile {
  uid: string;
  email: string;
  phone?: string;
  displayName?: string;
  personalInfo: PersonalInfo;
  experiences: Experience[];
  education: Education[];
  skills: SkillCategory[];
  languages: Language[];
  
  // NOUVELLE STRUCTURE DE DROITS & PAYWALL (Dokya Restrictions)
  plan?: 'free' | 'pay_per_use' | 'vip'; // 'free' | 'pay_per_use' | 'vip'
  subscriptionEndDate?: any; // Date, string ISO ou Timestamp Firestore
  credits: number; // Nombre de crédits de téléchargement sans filigrane

  balance: number; // Solde utilisateur en FCFA (ex: 3 000 FCFA)
  walletBalance?: number;
  purchasedDocIds?: string[];

  // Modèle d'Abonnement, Rôles & Restrictions
  role?: UserRole; // 'user' | 'seller' | 'admin'
  userRole?: 'seller' | 'telemarketer' | 'candidate'; // Compatibilité rôle actif
  subscriptionPlan?: SubscriptionPlan; // 'free' | 'monthly' | 'six_months' | 'yearly'
  subscriptionStatus: SubscriptionStatus; // 'active' | 'inactive' | 'expired' | 'free' | 'pro' | 'unlimited' | 'pending'
  subscriptionExpiresAt?: any; // Timestamp / Date / string / number
  teleSellerBadge?: boolean; // Badge Télévendeur Certifié (alias telemarketerBadge)
  generationCount?: number; // Nombre de documents générés ce mois-ci

  subscription?: UserSubscription;
  referralCode?: string; // Code unique de parrainage (ex: "PETER25")
  referredBy?: string; // UID du parrain si inscrit via affiliation
  affiliateCodeUsed?: string; // Code d'affiliation utilisé à l'inscription (ex: "PETER25")
  referredAt?: string; // Date d'inscription via le parrain
  referrerName?: string; // Nom ou email du parrain
  affiliateBalance?: number; // Solde d'affiliation disponible pour retrait en FCFA
  totalAffiliateEarnings?: number; // Cumul historique des commissions approuvées en FCFA
  totalReferred?: number; // Nombre de filleuls apportés
  telemarketerBadge?: boolean; // Badge Télévendeur Certifié acheté
  telemarketerBadgeDate?: string;
  isTelemarketerCertified?: boolean;
  certifiedBadgePurchased?: boolean;
  certifiedBadgeDate?: string;
  telemarketerPlan?: 'vip' | 'standard';
  telemarketerMode?: 'standard' | 'vip'; // standard = prélèvement 20%, vip = 100% commissions conservées
  telemarketerVipExpiresAt?: string;
  languagePreference?: 'fr' | 'en';
  preferredCurrency?: string; // XOF, XAF, EUR, USD
  updatedAt: string;
}

/**
 * Helper : Vérifie si un utilisateur dispose d'un abonnement actif (Payant : mensuel, 6 mois, annuel ou VIP)
 */
export function isSubscriptionActive(userOrProfileOrSub?: any): boolean {
  if (!userOrProfileOrSub) return false;
  // Vérifie si le statut est 'active' ou 'unlimited'
  const status = (userOrProfileOrSub.subscriptionStatus || userOrProfileOrSub.status || '').toLowerCase();
  if (status === 'active' || status === 'unlimited') {
    const expires = userOrProfileOrSub.subscriptionExpiresAt || userOrProfileOrSub.expiresAt || userOrProfileOrSub.subscription?.expiresAt;
    if (!expires) return true;
    const expiresMillis = getTimestampMillis(expires);
    if (expiresMillis === null) return true;
    return expiresMillis > Date.now();
  }
  return isUserVipActive(userOrProfileOrSub);
}

/**
 * LOGIQUE DE TÉLÉCHARGEMENT DE DOCUMENT (CV, Lettres, Devis, Factures) :
 * - SI plan === 'vip' ET subscriptionEndDate > maintenant : Export HD Sans Filigrane.
 * - SI plan === 'pay_per_use' ET credits > 0 : Export HD Sans Filigrane, puis décrémente credits de 1.
 * - SI plan === 'free' OU credits === 0 :
 *     - Ajoute automatiquement un FILIGRANE DISCRET "Généré sur Dokya.site" en arrière-plan du document.
 *     - Affiche une modale (Pop-up) proposant : "Supprimer le filigrane pour 300 XOF" ou "Passer au Pass Illimité à 4 300 XOF".
 */
export function getDocumentDownloadPermission(userOrProfile?: any): {
  canExportClean: boolean;
  isVip: boolean;
  isPayPerUse: boolean;
  shouldDecrementCredit: boolean;
  applyWatermark: boolean;
  showPaywallModal: boolean;
} {
  if (!userOrProfile) {
    return {
      canExportClean: false,
      isVip: false,
      isPayPerUse: false,
      shouldDecrementCredit: false,
      applyWatermark: true,
      showPaywallModal: true
    };
  }

  // 1. SI plan === 'vip' ET subscriptionEndDate > maintenant : Export HD Sans Filigrane
  if (isUserVip(userOrProfile)) {
    return {
      canExportClean: true,
      isVip: true,
      isPayPerUse: false,
      shouldDecrementCredit: false,
      applyWatermark: false,
      showPaywallModal: false
    };
  }

  // 2. SI plan === 'pay_per_use' ET credits > 0 : Export HD Sans Filigrane, puis décrémente credits de 1
  const credits = Number(userOrProfile?.credits || 0);
  const isPayPerUseActive = (userOrProfile?.plan === 'pay_per_use' || credits > 0) && credits > 0;
  if (isPayPerUseActive) {
    return {
      canExportClean: true,
      isVip: false,
      isPayPerUse: true,
      shouldDecrementCredit: true,
      applyWatermark: false,
      showPaywallModal: false
    };
  }

  // 3. SI plan === 'free' OU credits === 0 : Filigrane automatique + modale pop-up
  return {
    canExportClean: false,
    isVip: false,
    isPayPerUse: false,
    shouldDecrementCredit: false,
    applyWatermark: true,
    showPaywallModal: true
  };
}

/**
 * Helper : Vérifie si l'utilisateur peut utiliser l'assistant IA de rédaction
 * (Réservé aux abonnés payants ou admin)
 */
export function canUseAiAssistant(userOrProfileOrSub?: any): boolean {
  if (!userOrProfileOrSub) return false;
  const role = userOrProfileOrSub.role || userOrProfileOrSub.userRole;
  if (role === 'admin') return true;
  return isSubscriptionActive(userOrProfileOrSub);
}

/**
 * Helper : Vérifie si l'export Word (.docx) est débloqué pour ce document
 * (Débloqué si abonné actif OU si le document précis a été acheté à l'acte)
 */
export function canExportDocx(userOrProfile: any, docId?: string, isCurrentDocPaid: boolean = false): boolean {
  if (!userOrProfile) return isCurrentDocPaid;
  const role = userOrProfile.role || userOrProfile.userRole;
  if (role === 'admin') return true;
  if (isSubscriptionActive(userOrProfile)) return true;
  if (isCurrentDocPaid) return true;
  if (docId && Array.isArray(userOrProfile.purchasedDocIds) && userOrProfile.purchasedDocIds.includes(docId)) {
    return true;
  }
  return false;
}

/**
 * Helper : Indique si le document doit comporter le filigrane "Créé avec Dokya"
 * (Sans filigrane pour les abonnés et documents achetés à l'acte ; avec filigrane pour les gratuits)
 */
export function shouldApplyWatermark(userOrProfile: any, docId?: string, isCurrentDocPaid: boolean = false): boolean {
  return !canExportDocx(userOrProfile, docId, isCurrentDocPaid);
}

/**
 * Helper : Vérifie si l'utilisateur gratuit a droit à la génération de son document mensuel (1 max/mois)
 */
export function getMonthlyFreeDocumentLimit(): number {
  return 1;
}

export function canGenerateFreeDocument(userOrProfile: any, currentMonthDocCount: number = 0): { allowed: boolean; remaining: number } {
  if (isSubscriptionActive(userOrProfile)) {
    return { allowed: true, remaining: 999999 };
  }
  const count = typeof userOrProfile?.generationCount === 'number' ? userOrProfile.generationCount : currentMonthDocCount;
  const remaining = Math.max(0, 1 - count);
  return {
    allowed: remaining > 0,
    remaining
  };
}

export interface DokyaNotification {
  id: string;
  userId?: string;
  title: string;
  message: string;
  type?: 'info' | 'success' | 'warning' | 'stock' | 'invoice' | 'commission' | 'order' | 'system' | 'recharge' | 'document' | 'subscription';
  read: boolean;
  link?: string;
  tabTarget?: string;
  createdAt: string;
  metadata?: Record<string, any>;
}

export interface SavedUserDocument {
  id: string;
  docId?: string;
  userId: string;
  title: string;
  generationMode: GenerationMode;
  createdAt: string;
  updatedAt: string;
  isPaid: boolean;
  isUnlocked?: boolean;
  status?: 'PENDING' | 'UNLOCKED' | string;
  content?: any;
  paymentGateway?: string;
  formData?: CVFormData;
  aiData?: AIOptimizedData | null;
  businessDocData?: BusinessDocData;
  ebookData?: EbookData;
  interviewPrepData?: InterviewPrepData;
  selectedFormat?: string;
}

export interface TransactionRecord {
  id: string;
  userId: string;
  userEmail?: string;
  userName?: string;
  userPhone?: string;
  title?: string;
  network?: string;
  type: 'recharge' | 'document_purchase' | 'subscription_purchase' | 'debit' | 'admin_adjustment' | 'DIRECT_PURCHASE' | 'WALLET_RECHARGE' | 'SUBSCRIPTION_PURCHASE' | 'VIP_PASS' | string;
  amount: number; // e.g. +3000 FCFA for recharge, -1000 FCFA for purchase
  expectedAmount?: number;
  extractedAmount?: number;
  currency: string;
  description: string;
  status: 'success' | 'COMPLETED' | 'pending' | 'PENDING' | 'PENDING_APPROVAL' | 'cancel' | 'failed' | 'VALIDATED_BY_AI' | 'REJECTED_BY_AI' | 'MANUALLY_VALIDATED' | 'REJECTED_BY_ADMIN' | 'REJECTED' | 'APPROVED' | string;
  aiStatus?: 'VALIDATED_BY_AI' | 'REJECTED_BY_AI' | 'MANUALLY_VALIDATED' | 'REJECTED_BY_ADMIN' | 'PENDING' | 'PENDING_APPROVAL' | 'COMPLETED' | string;
  createdAt: string;
  updatedAt?: string;
  paymentMethod?: 'wallet' | 'wave' | 'orange_money' | 'free_money' | 'card' | 'receipt_ai' | 'admin_manual' | 'free' | 'WAVE' | 'ORANGE_MONEY' | string;
  transactionId?: string;
  transactionReference?: string;
  receiptTimestamp?: string;
  rejectionReason?: string;
  rejectionCode?: string;
  receiptImage?: string;
  receiptUrl?: string;
  receiptPurged?: boolean;
  receiptPurgedAt?: string;
  senderPhone?: string;
  countryCode?: string;
  countryName?: string;
  targetDocId?: string;
  unlockedDocId?: string;
  targetDocType?: string;
  approvedAt?: string;
  approvedBy?: string;
  planId?: string;
  planTitle?: string;
  durationDays?: number;
  promoCode?: string;
  discountApplied?: number;
  originalAmount?: number;
  extractedData?: {
    recipient_phone?: string;
    recipient_name?: string;
    sender_phone?: string;
    amount?: number;
    expectedAmount?: number;
    transaction_id?: string;
    date_time?: string;
    validation_reason?: string;
    details?: string;
    rawAiText?: string;
  };
  manuallyValidatedBy?: string;
  manuallyValidatedAt?: string;
  adminValidationNote?: string;
  newBalance?: number;
  documentTitle?: string;
  creditsAdded?: number;
  reason?: string;
  adminEmail?: string;
  purpose?: string;
}

export interface ReceiptVerificationResult {
  success: boolean;
  status?: 'COMPLETED' | 'REJECTED' | 'INVALID';
  method?: 'wave' | 'orange_money' | 'unknown';
  transactionId?: string;
  amount?: number;
  currency?: string;
  date?: string;
  senderPhone?: string;
  recipientNameOrPhone?: string;
  error?: string;
  errorCode?: 'INVALID_RECEIPT' | 'ALREADY_USED' | 'INSUFFICIENT_AMOUNT' | 'EXPIRED_RECEIPT' | 'INVALID_RECIPIENT' | 'AI_ERROR' | 'UNSUPPORTED_FORMAT';
  message?: string;
  newBalance?: number;
}


export interface AdminUserRecord {
  uid: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  city?: string;
  targetJob?: string;
  balance: number;
  credits: number;
  role: 'admin' | 'candidate' | 'user' | 'seller' | 'telemarketer';
  userRole?: 'seller' | 'telemarketer' | 'candidate';
  subscriptionPlan?: SubscriptionPlan;
  subscriptionStatus: 'free' | 'pro' | 'unlimited' | 'active' | 'inactive' | 'expired';
  subscriptionExpiresAt?: any;
  subscription?: UserSubscription;
  teleSellerBadge?: boolean;
  telemarketerBadge?: boolean;
  isTelemarketerCertified?: boolean;
  telemarketerPlan?: 'standard' | 'vip';
  telemarketerMode?: 'standard' | 'vip';
  totalSalesVolume?: number;
  generationCount?: number;
  status?: 'active' | 'suspended';
  suspendedReason?: string;
  documentsCount: number;
  ordersCount: number;
  unlockedDocsCount?: number;
  hasForceUnlockedDocs?: boolean;
  referredBy?: string; // UID du parrain
  affiliateCodeUsed?: string; // Code d'affiliation utilisé (ex: "PETER25")
  referredAt?: string; // Date d'inscription
  referrerName?: string; // Nom ou email du parrain
  referralCode?: string; // Code d'affiliation de l'utilisateur
  affiliateBalance?: number; // Solde d'affiliation disponible
  totalAffiliateEarnings?: number; // Total des commissions générées
  totalReferred?: number; // Nombre de filleuls apportés
  certifiedBadgePurchased?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserReferralItem {
  id: string; // ID du document ou UID du filleul
  referredUserId: string;
  referredName: string;
  referredEmail?: string;
  affiliateCodeUsed?: string;
  joinedAt: string;
  conversionStatus: 'registered' | 'converted';
  totalSpent: number; // Montant total dépensé en FCFA
  commissionEarned: number; // Commission générée (20%) en FCFA
}

export interface ImpersonatedSession {
  adminEmail: string;
  targetUser: AdminUserRecord;
  startedAt: string;
  originalPath?: string;
}

export interface PlatformPricingConfig {
  cvOnlyPrice: number;       // 1.99 $
  letterOnlyPrice: number;   // 1.99 $
  fullPackPrice: number;     // 2.99 $
  devisPrice: number;        // 1.99 $
  facturePrice: number;      // 1.99 $
  businessPackPrice: number; // 2.99 $
  payPerUsePrice?: number;   // 300 XOF
  unlimitedPassPrice: number;// 4300 XOF (Pass Mensuel)
  unlimitedPassMonthlyPrice?: number; // 4300 XOF
  unlimitedPassSemesterPrice?: number;// 25000 XOF (6 Mois)
  unlimitedPassAnnualPrice?: number;  // 40000 XOF (1 An)
  recruiterSearchPrice: number; // 10000 XOF
  currency: string;          // 'XOF'
  updatedAt: string;
  updatedBy?: string;
}

export interface PromoCode {
  id: string;
  code: string;              // e.g. 'TERANGA20', 'PROMO50'
  discountType: 'percentage' | 'fixed'; // percentage (e.g. 50%) or fixed
  discountValue: number;     // 50 or 10
  minOrderAmount?: number;   // e.g. 0 $
  maxUsageLimit?: number;    // e.g. 100 uses
  currentUsageCount: number; // e.g. 14 uses
  active: boolean;
  isPublished?: boolean;     // Switch "Publier" pour appliquer publiquement sur la Landing Page et au checkout
  expiresAt?: string;
  description: string;
  createdAt: string;
  createdBy?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  category: 'auth' | 'payment' | 'wallet' | 'document' | 'admin_action' | 'pricing' | 'promo' | 'security';
  action: string;
  actorEmail: string;
  actorRole: 'admin' | 'system' | 'candidate';
  targetUserEmail?: string;
  targetUserId?: string;
  details: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  status: 'success' | 'warning' | 'error';
}

export interface AdminKPIs {
  totalRevenue: number;
  totalCVsGenerated: number;
  totalUsersCount: number;
  totalTransactionsCount: number;
  totalCirculatingBalance: number;
  successPaymentRate: number;
  revenueByService: {
    cvOnly: number;
    letterOnly: number;
    fullPack: number;
    devis: number;
    facture: number;
    businessPack: number;
    unlimitedPass: number;
    walletRecharge: number;
  };
  dailyRevenueTrend: {
    date: string;
    label: string;
    revenue: number;
    transactionsCount: number;
    documentsCount: number;
  }[];
}

export interface AdminWalletAdjustmentPayload {
  userId: string;
  userEmail?: string;
  amount: number; // Positive number
  type: 'credit' | 'debit';
  reason: string;
  adminEmail?: string;
}

// ==========================================
// RH INTERVIEW PREPARATION (PRÉPARATION ENTRETIEN RH)
// ==========================================

export type InterviewQuestionCategory = 
  | 'technique'
  | 'comportementale'
  | 'motivation'
  | 'situationnelle'
  | 'leadership'
  | 'piege';

export interface InterviewQuestionItem {
  id: string;
  category: InterviewQuestionCategory | string;
  categoryLabel?: string;
  question: string;
  recruiterIntent: string; // Ce que le RH / recruteur cherche réellement à tester
  suggestedAnswer: string; // Réponse modèle structurée (Méthode STAR : Contexte, Action, Résultat chiffré)
  keyStrengthsToHighlight: string[]; // 2-4 points forts indispensables à placer
  pitfallsToAvoid: string; // Erreur classique ou piège à éviter absolument
}

export interface InterviewPrepData {
  id: string;
  candidateName: string;
  targetJob: string;
  targetCompany?: string;
  city?: string;
  country?: string;
  createdAt: string;
  pitch2Min: {
    hook: string; // 0-30s : Qui je suis, vision & accroche immédiate
    careerHighlights: string; // 30-90s : Réalisations majeures & compétences clés
    valueProposition: string; // 90-120s : Pourquoi vous, valeur ajoutée pour l'entreprise & conclusion
    fullText: string; // Texte intégral fluide prêt à être déclamé
  };
  questions: InterviewQuestionItem[];
  behavioralTips: string[]; // 4-6 conseils de posture, communication non-verbale & négociation
  suggestedQuestionsToAskRecruiter: string[]; // 4-5 questions stratégiques intelligentes à poser en fin d'entretien
  questionsToAskRecruiter?: string[];
  strengthsSummary?: string[]; // Synthèse des atouts majeurs détectés
}

export interface AffiliateCommission {
  id: string;
  transactionId: string; // Lien avec la transaction d'achat du client
  referrerId: string; // UID du parrain (affilié)
  referrerName: string;
  referrerPhone?: string;
  referrerEmail?: string;
  referrerCode?: string;
  referredUserId: string; // UID du client apporté
  referredUserName: string;
  referredUserEmail?: string;
  serviceTitle?: string;
  totalAmount: number; // Montant payé par le client (ex: 5 000 FCFA)
  affiliateCommission: number; // Part de l'affilié (ex: 20% = 1 000 FCFA)
  adminNetGain: number; // Gain net admin (ex: 80% = 4 000 FCFA)
  status: 'PENDING' | 'APPROVED' | 'REJECTED'; // En attente de validation admin
  createdAt: string;
  approvedAt?: string;
  rejectedAt?: string;
  adminNote?: string;
}

export interface AffiliatePayoutRequest {
  id: string;
  affiliateId: string; // UID de l'affilié demandeur
  affiliateName: string;
  affiliatePhone: string;
  affiliateEmail?: string;
  network: 'wave' | 'orange_money';
  phoneNumber: string;
  amount: number; // minimum 2 000 FCFA
  status: 'PENDING' | 'PAID' | 'REJECTED';
  requestedAt: string;
  createdAt?: string;
  paidAt?: string;
  rejectedAt?: string;
  adminNote?: string;
}

export type SupportConversationStatus = 'AI_ASSISTED' | 'HUMAN_REQUESTED' | 'IN_PROGRESS' | 'RESOLVED';
export type SupportSenderType = 'user' | 'ai' | 'agent' | 'system';
export type SupportSenderRole = 'USER' | 'ADMIN';
export type SupportMessageType = 'TEXT' | 'IMAGE' | 'AUDIO';

export interface SupportMessage {
  id: string;
  chatId?: string;
  conversationId?: string;
  senderId: string; // user.uid | admin.uid | 'system'
  senderRole?: SupportSenderRole; // 'USER' | 'ADMIN'
  senderType?: SupportSenderType; // 'user' | 'agent' | 'ai' | 'system'
  senderName?: string;
  text: string;
  mediaUrl?: string; // base64 or remote URL (optional)
  type?: SupportMessageType; // 'TEXT' | 'IMAGE' | 'AUDIO'
  mediaType?: 'image' | 'audio';
  audioDuration?: number; // duration in seconds
  createdAt: any; // serverTimestamp() or Firestore Timestamp or string
  timestamp?: number; // milliseconds
}

export interface SupportConversation {
  id: string;
  userId: string;
  userEmail: string;
  userName: string;
  userPhone?: string;
  status: SupportConversationStatus;
  lastMessage?: string;
  lastMessageText?: string;
  lastMessageSender?: string;
  lastMessageAt: any;
  unreadByAdmin?: boolean; // EXACTLY as required by Firestore schema
  unreadAdmin?: boolean;
  unreadUser?: boolean;
  urgent?: boolean;
  createdAt?: any;
  updatedAt?: any;
}

// ============================================================================
// MODULE BOUTIQUE & LIENS DE VENTE (DOKYA STORE & SELLER PRODUCTS)
// ============================================================================
export type ProductSaleType = 'redirect' | 'direct_order';
export type ProductStatus = 'active' | 'archived' | 'draft';

export interface ProductItem {
  id: string;
  userId: string; // Propriétaire du produit / vendeur
  sellerId?: string; // Alias pour userId
  sellerUsername: string; // ex: 'moussa-diop' pour dokya.site/b/moussa-diop
  sellerName: string;
  sellerPhone?: string;
  sellerEmail?: string;
  sellerWhatsapp?: string;
  title: string;
  slug: string; // ex: 'formation-cv-ats' pour dokya.site/p/formation-cv-ats
  description: string;
  price: number; // Montant en FCFA
  currency: string; // 'FCFA'
  category?: string;
  images: string[];
  imageUrl?: string; // Première image ou image principale
  saleType: ProductSaleType;
  redirectUrl?: string; // Si Option A (Redirection externe)
  enableDirectOrder?: boolean; // Si Option B (Formulaire direct Dokya)
  status: ProductStatus;
  viewsCount?: number;
  ordersCount?: number;
  // Type de produit (Physique vs Digital / Chariow Style)
  product_type?: 'physical' | 'digital';
  productType?: 'physical' | 'digital';
  digitalFiles?: Array<{
    id: string;
    name: string;
    size?: string;
    type?: string;
    downloadUrl?: string;
    previewUrl?: string;
    pagesCount?: number;
    description?: string;
  }>;
  // Télévendeurs / Marketplace d'Affiliation
  commissionType?: 'fixed' | 'percent'; // Type de commission
  commissionValue?: number; // Valeur (ex: 2000 FCFA ou 15%)
  targetCountries?: string[]; // 'ALL' ou codes pays ['SN', 'CI', 'CM', 'CG', 'BF', 'ML', 'BJ', 'TG', 'GA', 'FR', 'US', etc.]
  isAffiliationEnabled?: boolean; // Visible sur la marketplace télévendeurs (défaut true si commission définie)
  sellerRating?: number; // Note moyenne du vendeur (1-5)
  sellerReviewsCount?: number;
  createdAt: string;
  updatedAt: string;
}

export type StoreOrderStatus = 'pending' | 'validated' | 'delivered' | 'cancelled';

export interface StoreOrder {
  id: string; // ex: 'CMD-174829'
  productId: string;
  productSlug?: string;
  productTitle: string;
  productPrice: number;
  productImage?: string;
  sellerId: string;
  sellerName?: string;
  sellerUsername: string;
  buyerName: string;
  buyerPhone: string; // WhatsApp ou Téléphone
  buyerAddress: string; // Ville, quartier ou adresse de livraison
  buyerNotes?: string;
  quantity: number;
  totalAmount: number; // total = price * quantity
  currency: string;
  status: StoreOrderStatus;
  paymentMethod?: string;
  // Flux Télévendeur / Marketplace & Anti-Fraude
  telemarketerId?: string; // UID du télévendeur
  telemarketerName?: string;
  telemarketerPhone?: string;
  telemarketerEmail?: string;
  commissionGross?: number; // Montant brut de commission
  commissionNet?: number; // Montant net après prélèvement 20% (si standard) ou 100% (si VIP)
  commissionRateDokya?: number; // 20 si standard, 0 si VIP
  telemarketerMode?: 'standard' | 'vip';
  dokyaFeeDebited?: number; // Frais de service Dokya (20% en standard, 0% en VIP) débités du solde
  telemarketerBalanceAfterDebit?: number; // Solde restant du télévendeur après débit Dokya
  commissionStatus?: 'pending' | 'paid' | 'cancelled';
  forceValidatedByAdmin?: boolean;
  adminValidatedAt?: string;
  adminValidatorEmail?: string;
  adminValidationNote?: string;
  isCommissionCancelled?: boolean;
  adminCancelledAt?: string;
  adminCancellerEmail?: string;
  adminCancellationReason?: string;
  proofUrl?: string; // Image ou document de preuve (conversation WhatsApp, bordereau, etc.)
  proofNote?: string;
  sourceType?: 'direct_store' | 'telemarketer_offsite'; // Source commande
  createdAt: string;
  updatedAt: string;
}

/**
 * Seuil Minimum Dokya Wallet requis pour enregistrer et valider des commandes (Modèle Yango)
 */
export const MINIMUM_TELESELLER_BALANCE = 1000; // 1 000 FCFA minimum requis

export interface SellerReview {
  id: string;
  sellerId: string;
  sellerName?: string;
  sellerUsername?: string;
  telemarketerId: string;
  telemarketerName: string;
  rating: number; // 1 à 5 étoiles
  comment: string;
  tags?: string[]; // ex: ['Paiement rapide', 'Produit conforme', 'Support réactif']
  status?: 'approved' | 'pending' | 'rejected';
  moderatedAt?: string;
  moderatedBy?: string;
  moderationReason?: string;
  createdAt: string;
}

export interface SellerStoreProfile {
  id: string; // store_{userId}
  userId: string;
  username: string; // Identifiant boutique unique (ex: 'moussa')
  storeName: string;
  tagline?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  whatsappNumber?: string;
  phone?: string;
  email?: string;
  city?: string;
  country?: string;
  createdAt: string;
  updatedAt: string;
}

