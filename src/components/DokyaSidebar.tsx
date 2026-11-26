import React, { useState } from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Wand2, 
  CreditCard, 
  Crown, 
  UserCircle2, 
  ChevronDown, 
  ChevronRight, 
  Sparkles, 
  Receipt, 
  Mail, 
  Wallet, 
  ShieldCheck, 
  LogOut, 
  X, 
  Building2, 
  Users, 
  MessageSquare, 
  Boxes, 
  ShoppingBag, 
  Store,
  Briefcase,
  Settings,
  GraduationCap,
  Headphones,
  Compass,
  Package,
  ClipboardList,
  Award,
  Layers,
  ArrowLeftRight
} from 'lucide-react';
import { CandidateProfile, SavedUserDocument, isUserVipActive, DokyaSpace } from '../types';
import { auth } from '../lib/firebase';
import { isAdminEmail } from '../lib/adminAuth';
import { DokyaLogo } from './DokyaLogo';
import { DokyaVirtualCard } from './DokyaVirtualCard';

export type SidebarTab = 
  | 'dashboard_home'
  | 'career_dashboard'
  | 'vendor_dashboard'
  | 'teleseller_dashboard'
  | 'teleseller_offers'
  | 'teleseller_order'
  | 'teleseller_badge'
  | 'gallery'
  | 'documents'
  | 'entretiens'
  | 'business'
  | 'inventory'
  | 'store'
  | 'marketplace'
  | 'affiliation'
  | 'help'
  | 'support'
  | 'gen_cv'
  | 'gen_letter'
  | 'gen_business'
  | 'tarifs'
  | 'subscription'
  | 'invoices'
  | 'profile'
  | 'settings'
  | 'wallet'
  | 'transactions'
  | 'hub';

interface DokyaSidebarProps {
  activeTab: SidebarTab | string;
  onSelectTab: (tab: SidebarTab | string) => void;
  profile: CandidateProfile;
  documentsCount?: number;
  userBalance: number;
  activeSpace?: DokyaSpace;
  onSelectSpace?: (space: DokyaSpace) => void;
  onReturnToHub?: () => void;
  userRole?: 'seller' | 'telemarketer';
  onSwitchRole?: (role: 'seller' | 'telemarketer') => void;
  onSwitchToTelemarketer?: () => void;
  onOpenRecharge: () => void;
  onOpenAdmin?: () => void;
  onSignOut?: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
}

export function calculateProfileCompletion(profile: CandidateProfile): number {
  if (!profile) return 20;
  let score = 0;

  // Personal Info (max 35)
  if (profile.personalInfo?.firstName) score += 5;
  if (profile.personalInfo?.lastName) score += 5;
  if (profile.personalInfo?.email || profile.email) score += 5;
  if (profile.personalInfo?.phone) score += 5;
  if (profile.personalInfo?.city) score += 5;
  if (profile.personalInfo?.targetJob) score += 5;
  if (profile.personalInfo?.photoUrl) score += 5;

  // Experiences (max 25)
  if (profile.experiences && profile.experiences.length > 0) {
    score += Math.min(25, profile.experiences.length * 12.5);
  }

  // Education (max 20)
  if (profile.education && profile.education.length > 0) {
    score += Math.min(20, profile.education.length * 10);
  }

  // Skills (max 10)
  if (profile.skills && profile.skills.length > 0 && profile.skills[0].skills?.length > 0) {
    score += 10;
  }

  // Languages (max 10)
  if (profile.languages && profile.languages.length > 0) {
    score += 10;
  }

  return Math.min(100, Math.max(15, Math.round(score)));
}

export const DokyaSidebar: React.FC<DokyaSidebarProps> = ({
  activeTab,
  onSelectTab,
  profile,
  documentsCount = 0,
  userBalance,
  activeSpace = 'career',
  onSelectSpace,
  onReturnToHub,
  onOpenRecharge,
  onOpenAdmin,
  onSignOut,
  isMobileOpen = false,
  onCloseMobile
}) => {
  const [isGeneratorOpen, setIsGeneratorOpen] = useState<boolean>(true);
  const completionPercentage = calculateProfileCompletion(profile);

  const currentUser = auth.currentUser;
  const isUserAdmin = isAdminEmail(currentUser?.email || profile?.email);

  const displayName = [profile?.personalInfo?.firstName, profile?.personalInfo?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim() || profile?.email?.split('@')[0] || currentUser?.email?.split('@')[0] || 'Utilisateur Dokya';

  const userInitial = displayName.charAt(0).toUpperCase() || 'U';

  const isSubscriptionActive = isUserVipActive(profile?.subscription) || profile?.subscriptionStatus === 'unlimited';

  const isGenTabActive = ['gen_cv', 'gen_letter', 'gen_business'].includes(activeTab);

  const handleNavClick = (tab: SidebarTab | string) => {
    onSelectTab(tab);
    if (onCloseMobile) onCloseMobile();
  };

  const handleSpaceChange = (space: DokyaSpace) => {
    if (onSelectSpace) {
      onSelectSpace(space);
    }
    if (onCloseMobile) onCloseMobile();
  };

  // Human-readable labels and colors for active space
  const spaceInfo = {
    career: {
      label: 'Espace Carrière',
      subtitle: 'CV, Lettres & Recrutement',
      icon: GraduationCap,
      color: 'text-indigo-400',
      bg: 'bg-indigo-500/10 border-indigo-500/20'
    },
    vendor: {
      label: 'Espace Boutique & Vendeur',
      subtitle: 'E-Commerce & Gestion',
      icon: Store,
      color: 'text-emerald-400',
      bg: 'bg-emerald-500/10 border-emerald-500/20'
    },
    teleseller: {
      label: 'Espace Télévendeur',
      subtitle: 'Commissions & Affiliation',
      icon: Headphones,
      color: 'text-amber-400',
      bg: 'bg-amber-500/10 border-amber-500/20'
    },
    hub: {
      label: 'Hub Dokya',
      subtitle: 'Sélecteur d\'univers',
      icon: Compass,
      color: 'text-purple-400',
      bg: 'bg-purple-500/10 border-purple-500/20'
    }
  }[activeSpace] || {
    label: 'Espace Carrière',
    subtitle: 'Suite Bureautique',
    icon: GraduationCap,
    color: 'text-indigo-400',
    bg: 'bg-indigo-500/10 border-indigo-500/20'
  };

  const SpaceIcon = spaceInfo.icon;

  return (
    <>
      {/* Mobile Backdrop */}
      {isMobileOpen && (
        <div 
          onClick={onCloseMobile}
          className="fixed inset-0 z-40 bg-slate-950/70 backdrop-blur-xs md:hidden animate-in fade-in duration-200"
        />
      )}

      {/* Main Sidebar Shell */}
      <aside 
        id="dokya-native-sidebar"
        className={`fixed top-0 bottom-0 left-0 z-50 w-72 bg-slate-950 text-slate-100 border-r border-slate-800/80 flex flex-col justify-between transition-transform duration-300 ease-in-out md:translate-x-0 ${
          isMobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* ========================================================================= */}
        {/* TOP SECTION: BRAND, ACTIVE SPACE BADGE & USER PROFILE HEADER              */}
        {/* ========================================================================= */}
        <div className="flex flex-col flex-1 overflow-y-auto scrollbar-thin scrollbar-thumb-slate-800">
          
          {/* Brand Logo Header */}
          <div className="p-4 border-b border-slate-800/80 flex items-center justify-between">
            <DokyaLogo 
              size="md" 
              subtitle="Suite Bureautique & Business" 
            />

            {/* Close Button on Mobile */}
            {onCloseMobile && (
              <button
                type="button"
                onClick={onCloseMobile}
                className="p-1.5 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 md:hidden transition-colors"
                title="Fermer le menu"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Active Space Indicator Banner */}
          <div className="px-3 pt-3">
            <div className={`p-2.5 rounded-xl border flex items-center justify-between gap-2.5 ${spaceInfo.bg}`}>
              <div className="flex items-center gap-2 min-w-0">
                <div className={`w-7 h-7 rounded-lg bg-slate-900 flex items-center justify-center shrink-0 ${spaceInfo.color}`}>
                  <SpaceIcon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-black text-white truncate leading-tight">
                    {spaceInfo.label}
                  </div>
                  <div className="text-[10px] text-slate-400 truncate">
                    {spaceInfo.subtitle}
                  </div>
                </div>
              </div>

              {/* Quick switch button */}
              {onSelectSpace && activeSpace !== 'hub' && (
                <button
                  type="button"
                  onClick={() => handleSpaceChange('hub')}
                  className="px-2 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-[10px] font-bold shrink-0 transition-colors cursor-pointer"
                  title="Revenir au Hub"
                >
                  Changer
                </button>
              )}
            </div>
          </div>

          {/* User Profile Card (Photo, Name, Profile Completion Level) */}
          <div className="p-3.5 mx-3 my-2.5 rounded-2xl bg-slate-900/90 border border-slate-800 shadow-inner space-y-2.5">
            <div className="flex items-center gap-3">
              {profile?.personalInfo?.photoUrl ? (
                <img 
                  src={profile.personalInfo.photoUrl} 
                  alt={displayName}
                  className="w-10 h-10 rounded-xl object-cover ring-2 ring-indigo-500/30 shrink-0"
                />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-black text-base shadow-md shrink-0">
                  {userInitial}
                </div>
              )}

              <div className="min-w-0 flex-1">
                <h4 className="text-xs font-black text-white truncate" title={displayName}>
                  {displayName}
                </h4>
                <p className="text-[11px] text-slate-400 truncate mt-0.5">
                  {profile?.personalInfo?.targetJob || profile?.email || 'Membre Dokya'}
                </p>
              </div>
            </div>

            {/* VIP Status Badge or Completion Bar */}
            {isSubscriptionActive ? (
              <div className="flex items-center justify-between px-2.5 py-1.5 rounded-xl bg-slate-800/80 border border-slate-700/80 text-slate-200">
                <div className="flex items-center gap-1.5">
                  <Crown className="w-3.5 h-3.5 text-amber-400" />
                  <span className="text-[11px] font-bold text-white tracking-wide">
                    Pass VIP Actif
                  </span>
                </div>
                <span className="w-2 h-2 rounded-full bg-emerald-400" title="Actif" />
              </div>
            ) : (
              <div className="space-y-1 pt-0.5">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-slate-400 font-medium">Complétion profil</span>
                  <span className={`font-bold ${completionPercentage >= 80 ? 'text-emerald-400' : completionPercentage >= 50 ? 'text-amber-400' : 'text-indigo-400'}`}>
                    {completionPercentage}%
                  </span>
                </div>
                <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                  <div 
                    className={`h-full transition-all duration-500 rounded-full ${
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
            )}
          </div>

          {/* ========================================================================= */}
          {/* NAVIGATION LINKS (DYNAMIC PER activeSpace)                                 */}
          {/* ========================================================================= */}
          <nav className="px-3 py-1 space-y-1">

            {/* --------------------------------------------------------------------- */}
            {/* 1. ESPACE CARRIÈRE (activeSpace === 'career')                         */}
            {/* --------------------------------------------------------------------- */}
            {activeSpace === 'career' && (
              <>
                {/* 1.1 Tableau de bord Carrière */}
                <button
                  id="nav-career-dashboard"
                  type="button"
                  onClick={() => handleNavClick('dashboard_home')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'dashboard_home' || activeTab === 'dashboard' || activeTab === 'career_dashboard'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LayoutDashboard className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'dashboard_home' || activeTab === 'dashboard' || activeTab === 'career_dashboard' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Tableau de bord Carrière</span>
                  </div>
                </button>

                {/* 1.2 Mes Documents */}
                <button
                  id="nav-documents"
                  type="button"
                  onClick={() => handleNavClick('documents')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'documents'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <FileText className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'documents' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Mes Documents</span>
                  </div>
                  {documentsCount > 0 && (
                    <span className="text-[11px] font-mono text-slate-400">
                      {documentsCount}
                    </span>
                  )}
                </button>

                {/* 1.3 Préparation Entretiens */}
                <button
                  id="nav-entretiens"
                  type="button"
                  onClick={() => handleNavClick('entretiens')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'entretiens' || activeTab === 'interview_prep'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'entretiens' || activeTab === 'interview_prep' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Préparation Entretiens</span>
                  </div>
                </button>

                {/* 1.4 Générateur IA (Accordion propre : CV, Lettre, Devis & Facture) */}
                <div className="space-y-0.5 pt-1">
                  <button
                    id="nav-generators-toggle"
                    type="button"
                    onClick={() => setIsGeneratorOpen(!isGeneratorOpen)}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                      isGenTabActive
                        ? 'text-white font-semibold bg-white/5'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Wand2 className={`w-4 h-4 shrink-0 transition-colors ${
                        isGenTabActive ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                      }`} />
                      <span>Générateur IA</span>
                    </div>
                    {isGeneratorOpen ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 transition-transform" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 transition-transform" />
                    )}
                  </button>

                  {/* Sub-menu Generator Items */}
                  {isGeneratorOpen && (
                    <div className="pl-4 pr-1 py-1 space-y-0.5 animate-in slide-in-from-top-1 duration-150 border-l border-slate-800 ml-3.5 my-0.5">
                      {/* CV ATS */}
                      <button
                        id="nav-gen-cv"
                        type="button"
                        onClick={() => handleNavClick('gen_cv')}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                          activeTab === 'gen_cv' || activeTab === 'cv' || activeTab === 'cv_gallery' || activeTab === 'cv_preview'
                            ? 'bg-white/10 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                        }`}
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span>CV ATS Professionnel</span>
                      </button>

                      {/* Lettre de Motivation */}
                      <button
                        id="nav-gen-letter"
                        type="button"
                        onClick={() => handleNavClick('gen_letter')}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                          activeTab === 'gen_letter' || activeTab === 'letter' || activeTab === 'letter_gallery' || activeTab === 'letter_preview'
                            ? 'bg-white/10 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span>Lettre de Motivation</span>
                      </button>

                      {/* Facture & Devis UEMOA */}
                      <button
                        id="nav-gen-business"
                        type="button"
                        onClick={() => handleNavClick('gen_business')}
                        className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                          activeTab === 'gen_business' || activeTab === 'devis' || activeTab === 'facture' || activeTab === 'pack_business' || activeTab.includes('devis_') || activeTab.includes('facture_')
                            ? 'bg-white/10 text-white font-medium'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                        }`}
                      >
                        <Receipt className="w-3.5 h-3.5 shrink-0 opacity-70" />
                        <span>Facture & Devis UEMOA</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}

            {/* --------------------------------------------------------------------- */}
            {/* 2. ESPACE BOUTIQUE & VENDEUR (activeSpace === 'vendor')               */}
            {/* --------------------------------------------------------------------- */}
            {activeSpace === 'vendor' && (
              <>
                {/* 2.1 Tableau de bord Vendeur */}
                <button
                  id="nav-vendor-dashboard"
                  type="button"
                  onClick={() => handleNavClick('business')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'vendor_dashboard' || (activeTab === 'business' && !activeTab.includes('inventory') && !activeTab.includes('store'))
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LayoutDashboard className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'vendor_dashboard' || activeTab === 'business' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Tableau de bord Vendeur</span>
                  </div>
                </button>

                {/* 2.2 Boutique & Liens (Produits) */}
                <button
                  id="nav-dokya-store"
                  type="button"
                  onClick={() => handleNavClick('store')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'store' || activeTab === 'boutique'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ShoppingBag className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'store' || activeTab === 'boutique' ? 'text-emerald-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Boutique & Liens</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Vitrine
                  </span>
                </button>

                {/* 2.3 Stock & Inventaire */}
                <button
                  id="nav-dokya-inventory"
                  type="button"
                  onClick={() => handleNavClick('inventory')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'inventory'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Boxes className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'inventory' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Stock & Inventaire</span>
                  </div>
                </button>

                {/* 2.4 Mes Clients & Ventes */}
                <button
                  id="nav-dokya-clients"
                  type="button"
                  onClick={() => handleNavClick('business')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'clients'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Building2 className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'clients' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Mes Clients & Ventes</span>
                  </div>
                </button>
              </>
            )}

            {/* --------------------------------------------------------------------- */}
            {/* 3. ESPACE TÉLÉVENDEUR & COMMISSIONS (activeSpace === 'teleseller')     */}
            {/* --------------------------------------------------------------------- */}
            {activeSpace === 'teleseller' && (
              <>
                {/* 3.1 Tableau de bord Télévendeur */}
                <button
                  id="nav-teleseller-dashboard"
                  type="button"
                  onClick={() => handleNavClick('teleseller_dashboard')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'teleseller_dashboard'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <LayoutDashboard className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'teleseller_dashboard' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Tableau de bord Télévendeur</span>
                  </div>
                </button>

                {/* 3.2 Catalogue d'offres produits */}
                <button
                  id="nav-teleseller-offers"
                  type="button"
                  onClick={() => handleNavClick('teleseller_offers')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'teleseller_offers' || activeTab === 'marketplace'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Package className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'teleseller_offers' || activeTab === 'marketplace' ? 'text-amber-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Catalogue d'offres produits</span>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Commissions
                  </span>
                </button>

                {/* 3.3 Prise de commande client */}
                <button
                  id="nav-teleseller-order"
                  type="button"
                  onClick={() => handleNavClick('teleseller_order')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'teleseller_order' || activeTab === 'new_order'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ClipboardList className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'teleseller_order' || activeTab === 'new_order' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Prise de commande client</span>
                  </div>
                </button>

                {/* 3.4 Mon Badge & Pass VIP */}
                <button
                  id="nav-teleseller-badge"
                  type="button"
                  onClick={() => handleNavClick('teleseller_badge')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'teleseller_badge' || activeTab === 'badge'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Award className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'teleseller_badge' || activeTab === 'badge' ? 'text-amber-400' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Mon Badge & Pass VIP</span>
                  </div>
                  {profile?.teleSellerBadge && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" title="Badge Certifié" />
                  )}
                </button>

                {/* 3.5 Parrainage & Affiliation */}
                <button
                  id="nav-affiliation"
                  type="button"
                  onClick={() => handleNavClick('affiliation')}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer group ${
                    activeTab === 'affiliation'
                      ? 'bg-white/10 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className={`w-4 h-4 shrink-0 transition-colors ${
                      activeTab === 'affiliation' ? 'text-white' : 'text-slate-400 group-hover:text-slate-200'
                    }`} />
                    <span>Parrainage & Affiliation</span>
                  </div>
                </button>
              </>
            )}

          </nav>
        </div>

        {/* ========================================================================= */}
        {/* RENDER FIXE EN BAS DE SIDEBAR (ACCESSIBLE PARTOUT DANS TOUS LES ESPACES)   */}
        {/* ========================================================================= */}
        <div className="p-3 border-t border-slate-800/80 bg-slate-950/95 space-y-2.5">
          
          {/* 1. Bouton "Changer d'univers" (Retour au Hub) */}
          <button
            id="nav-switch-universe"
            type="button"
            onClick={() => {
              if (onReturnToHub) {
                onReturnToHub();
              } else {
                handleSpaceChange('hub');
              }
              if (onCloseMobile) onCloseMobile();
            }}
            className="w-full py-2.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800/90 border border-slate-800 hover:border-indigo-500/50 text-slate-200 hover:text-white text-xs font-bold flex items-center justify-between transition-all cursor-pointer group active:scale-98 shadow-xs"
          >
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-indigo-400 group-hover:rotate-45 transition-transform duration-300" />
              <span>Changer d'univers</span>
            </div>
            <span className="text-[10px] font-medium text-slate-400 group-hover:text-slate-300 flex items-center gap-1">
              Hub Dokya
              <ArrowLeftRight className="w-3 h-3 opacity-70" />
            </span>
          </button>

          {/* 2. Dokya Wallet (Carte Bancaire Virtuelle Dokya avec Solde XOF & +Recharger) */}
          <DokyaVirtualCard
            userName={displayName}
            userEmail={currentUser?.email || profile?.email}
            balance={userBalance ?? 0}
            currency="XOF"
            onRecharge={onOpenRecharge}
            variant="sidebar"
            isVip={isSubscriptionActive}
          />

          {/* 3. Liens Fixes Permanents : Paramètres, Mon Profil, Tarifs & Abonnements, Factures */}
          <div className="pt-1 border-t border-slate-800/60 grid grid-cols-2 gap-1 text-[11px]">
            {/* Tarifs & Abonnements */}
            <button
              id="nav-fixed-tarifs"
              type="button"
              onClick={() => handleNavClick('tarifs')}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer truncate ${
                activeTab === 'tarifs' || activeTab === 'subscription'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              title="Tarifs & Abonnements"
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0 text-amber-400" />
              <span className="truncate">Tarifs & Offres</span>
            </button>

            {/* Historique des Factures */}
            <button
              id="nav-fixed-invoices"
              type="button"
              onClick={() => handleNavClick('invoices')}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer truncate ${
                activeTab === 'invoices' || activeTab === 'factures'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              title="Historique des factures"
            >
              <Receipt className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
              <span className="truncate">Mes Factures</span>
            </button>

            {/* Mon Profil */}
            <button
              id="nav-fixed-profile"
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer truncate ${
                activeTab === 'profile'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              title="Mon Profil"
            >
              <UserCircle2 className="w-3.5 h-3.5 shrink-0 text-indigo-400" />
              <span className="truncate">Mon Profil</span>
            </button>

            {/* Paramètres */}
            <button
              id="nav-fixed-settings"
              type="button"
              onClick={() => handleNavClick('settings')}
              className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg transition-colors cursor-pointer truncate ${
                activeTab === 'settings'
                  ? 'bg-white/10 text-white font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/5'
              }`}
              title="Paramètres"
            >
              <Settings className="w-3.5 h-3.5 shrink-0 text-slate-400" />
              <span className="truncate">Paramètres</span>
            </button>
          </div>

          {/* Admin Dashboard Shortcut if user is Admin */}
          {isUserAdmin && onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="w-full py-1.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-[11px] font-bold flex items-center justify-center gap-2 transition-all cursor-pointer active:scale-95"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-indigo-400" />
              <span>Dashboard Admin</span>
            </button>
          )}

          {/* Déconnexion */}
          {onSignOut && currentUser && (
            <button
              type="button"
              onClick={onSignOut}
              className="w-full py-1.5 px-3 rounded-xl text-slate-500 hover:text-slate-300 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Se déconnecter</span>
            </button>
          )}
        </div>

      </aside>
    </>
  );
};
