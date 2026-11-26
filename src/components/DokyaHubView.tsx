import React from 'react';
import { 
  GraduationCap, 
  Store, 
  Headphones, 
  ArrowRight, 
  Sparkles, 
  CheckCircle2, 
  Crown, 
  Wallet, 
  CreditCard, 
  UserCircle2,
  LogOut,
  ShieldCheck,
  Zap,
  Globe
} from 'lucide-react';
import { CandidateProfile, DokyaSpace, isUserVipActive } from '../types';
import { useLocale } from '../contexts/LocaleContext';
import { DokyaLogo } from './DokyaLogo';

interface DokyaHubViewProps {
  profile: CandidateProfile;
  userBalance: number;
  onSelectSpace: (space: DokyaSpace) => void;
  onOpenRecharge: () => void;
  onOpenTarifs: () => void;
  onOpenProfile: () => void;
  onSignOut?: () => void;
}

export const DokyaHubView: React.FC<DokyaHubViewProps> = ({
  profile,
  userBalance,
  onSelectSpace,
  onOpenRecharge,
  onOpenTarifs,
  onOpenProfile,
  onSignOut
}) => {
  const { formatPrice } = useLocale();
  const isVip = isUserVipActive(profile?.subscription) || profile?.subscriptionStatus === 'unlimited';
  
  const displayName = [profile?.personalInfo?.firstName, profile?.personalInfo?.lastName]
    .filter(Boolean)
    .join(' ')
    .trim() || profile?.email?.split('@')[0] || 'Membre Dokya';

  const userInitial = displayName.charAt(0).toUpperCase() || 'U';

  const spaces = [
    {
      id: 'career' as DokyaSpace,
      route: '/app/career',
      title: 'Espace Carrière & Documents',
      subtitle: 'RECRUTEMENT & BUREAUTIQUE',
      tag: 'Candidats & Freelances',
      description: 'Concevez vos CV ATS percutants, lettres de motivation sur-mesure, préparez vos entretiens et exportez devis & factures.',
      icon: GraduationCap,
      accentGlow: 'hover:shadow-[0_0_40px_rgba(99,102,241,0.22)] hover:border-indigo-500/70',
      iconBg: 'bg-gradient-to-br from-indigo-500 to-violet-600 shadow-indigo-500/30 ring-indigo-400/30',
      tagBadge: 'bg-indigo-500/10 text-indigo-300 border-indigo-500/30',
      subColor: 'text-indigo-400',
      btnGradient: 'bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 shadow-indigo-600/30 text-white',
      checkColor: 'text-indigo-400',
      quickTags: ['CV ATS 2026', 'Lettre IA', 'Simulateur RH', 'Devis & Factures'],
      features: [
        'Générateur de CV ATS & Lettres IA ultra-optimisés',
        'Simulateur & Préparation aux Entretiens RH',
        'Mes Documents archivés & Export PDF/Docx',
        'Factures & Devis conformes UEMOA'
      ],
      ctaText: 'Entrer dans l\'Espace Carrière'
    },
    {
      id: 'vendor' as DokyaSpace,
      route: '/app/vendor',
      title: 'Espace Boutique & Vendeur',
      subtitle: 'E-COMMERCE & COMMERCE LOCAL',
      tag: 'Boutiques & Commerçants',
      description: 'Développez votre commerce en ligne, partagez votre vitrine produits, gérez vos stocks et fidélisez vos clients.',
      icon: Store,
      accentGlow: 'hover:shadow-[0_0_40px_rgba(16,185,129,0.22)] hover:border-emerald-500/70',
      iconBg: 'bg-gradient-to-br from-emerald-500 to-teal-600 shadow-emerald-500/30 ring-emerald-400/30',
      tagBadge: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      subColor: 'text-emerald-400',
      btnGradient: 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 shadow-emerald-600/30 text-white',
      checkColor: 'text-emerald-400',
      quickTags: ['Vitrine en Ligne', 'Stocks Temps Réel', 'Fichier Clients', 'Paiements Wave & OM'],
      features: [
        'Boutique en ligne avec liens de vente directs',
        'Gestion de Stock & Inventaire en temps réel',
        'Fichier Clients, Devis & Facturation automatisée',
        'Paiements directs Wave & Orange Money'
      ],
      ctaText: 'Entrer dans l\'Espace Vendeur'
    },
    {
      id: 'teleseller' as DokyaSpace,
      route: '/app/teleseller',
      title: 'Espace Télévendeur & Commissions',
      subtitle: 'AFFILIATION & VENTE DIRECTE',
      tag: 'Télévendeurs & Affiliés',
      description: 'Vendez les produits du catalogue sans aucun stock, enregistrez les commandes clients et percevez vos commissions.',
      icon: Headphones,
      accentGlow: 'hover:shadow-[0_0_40px_rgba(245,158,11,0.22)] hover:border-amber-500/70',
      iconBg: 'bg-gradient-to-br from-amber-500 to-orange-600 shadow-amber-500/30 ring-amber-400/30',
      tagBadge: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      subColor: 'text-amber-400',
      btnGradient: 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 shadow-amber-500/30 text-slate-950 font-black',
      checkColor: 'text-amber-400',
      quickTags: ['Offres Commissionnées', 'Commande Express', 'Badge VIP Certifié', 'Affiliation 20%'],
      features: [
        'Catalogue d\'offres produits avec commissions claires',
        'Formulaire de prise de commande client express',
        'Badge Télévendeur Certifié & Accès VIP',
        'Parrainage & Retraits instantanés vers votre Wallet'
      ],
      ctaText: 'Entrer dans l\'Espace Télévendeur'
    }
  ];

  return (
    <div className="min-h-screen bg-[#070a12] text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white relative overflow-x-hidden">
      
      {/* ========================================================================= */}
      {/* AMBIENT GLOW BACKDROPS (SUBTLE, EXPENSIVE LOOK)                            */}
      {/* ========================================================================= */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute -top-32 -left-32 w-96 h-96 bg-indigo-600/15 rounded-full blur-[120px]" />
        <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-[600px] h-96 bg-purple-600/10 rounded-full blur-[140px]" />
        <div className="absolute -top-32 -right-32 w-96 h-96 bg-amber-500/10 rounded-full blur-[120px]" />
        <div className="absolute -bottom-32 left-1/3 w-96 h-96 bg-emerald-500/10 rounded-full blur-[140px]" />
      </div>

      {/* ========================================================================= */}
      {/* TOP NAVIGATION BAR                                                        */}
      {/* ========================================================================= */}
      <header className="relative z-10 w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
        {/* Brand */}
        <DokyaLogo 
          size="md" 
          subtitle="Plateforme SaaS Multi-Espaces" 
        />

        {/* User Identity & Wallet Controls */}
        <div className="flex items-center gap-3">
          
          {/* Dokya Wallet Pill */}
          <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-800/90 hover:border-slate-700 px-3 py-1.5 rounded-xl shadow-inner transition-colors">
            <div className="w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0">
              <Wallet className="w-3.5 h-3.5" />
            </div>
            <div className="text-right">
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400 leading-none">
                Wallet
              </div>
              <div className="text-xs font-black text-white font-mono leading-tight mt-0.5">
                {formatPrice(userBalance ?? 0)}
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenRecharge}
              className="ml-1 px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              + Recharger
            </button>
          </div>

          {/* VIP Status */}
          {isVip ? (
            <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold shadow-xs">
              <Crown className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
              <span>Pass VIP Actif</span>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenTarifs}
              className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-amber-300 text-xs font-bold transition-all cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5 text-amber-400" />
              <span>Tarifs & Offres</span>
            </button>
          )}

          {/* User Profile Mini Card */}
          <div 
            onClick={onOpenProfile}
            className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-900/60 hover:bg-slate-900 border border-slate-800 cursor-pointer transition-colors"
            title="Consulter mon profil"
          >
            {profile?.personalInfo?.photoUrl ? (
              <img 
                src={profile.personalInfo.photoUrl} 
                alt={displayName}
                className="w-7 h-7 rounded-lg object-cover ring-1 ring-indigo-500/40 shrink-0"
              />
            ) : (
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-xs shadow-xs shrink-0">
                {userInitial}
              </div>
            )}
            <span className="text-xs font-semibold text-white max-w-[120px] truncate hidden md:inline">
              {displayName}
            </span>
          </div>

          {/* Logout Button */}
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="p-2 rounded-xl text-slate-400 hover:text-rose-300 hover:bg-rose-950/30 border border-transparent hover:border-rose-900/40 transition-all cursor-pointer shrink-0"
              title="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}

        </div>
      </header>

      {/* ========================================================================= */}
      {/* HERO SECTION : CLEAN, CENTERED & PRESTIGIOUS                              */}
      {/* ========================================================================= */}
      <main className="relative z-10 flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 flex flex-col justify-center">
        
        <div className="text-center max-w-3xl mx-auto space-y-3 mb-10 sm:mb-14">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-slate-900 border border-slate-800 text-slate-300 text-xs font-medium shadow-xs">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-semibold text-slate-200">Portail Officiel Dokya</span>
            <span className="text-slate-600">·</span>
            <span className="text-indigo-400 font-semibold">Système Multi-Univers</span>
          </div>

          <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight">
            Choisissez votre univers de travail
          </h1>

          <p className="text-sm sm:text-base text-slate-400 leading-relaxed max-w-2xl mx-auto">
            Trois espaces indépendants conçus pour chaque facette de votre activité professionnelle. Sélectionnez l'univers dans lequel vous souhaitez opérer aujourd'hui.
          </p>
        </div>

        {/* ========================================================================= */}
        {/* 3 GRAND INTERACTIVE RECTANGLES (CARDS)                                    */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
          {spaces.map((space) => {
            const Icon = space.icon;
            return (
              <div
                key={space.id}
                onClick={() => onSelectSpace(space.id)}
                className={`group relative flex flex-col justify-between bg-gradient-to-b from-slate-900/90 via-slate-900/70 to-slate-950/90 hover:from-slate-850 hover:to-slate-950 border border-slate-800/90 rounded-3xl p-7 sm:p-8 transition-all duration-300 cursor-pointer backdrop-blur-xl ${space.accentGlow} hover:-translate-y-1.5 shadow-2xl overflow-hidden`}
              >
                {/* Subtle top card accent shine */}
                <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/20 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                
                <div>
                  {/* Top Row: Icon + Tag */}
                  <div className="flex items-start justify-between gap-4 mb-6">
                    <div className={`w-14 h-14 rounded-2xl ${space.iconBg} flex items-center justify-center text-white ring-2 shadow-lg group-hover:scale-105 transition-transform duration-300 shrink-0`}>
                      <Icon className="w-7 h-7" />
                    </div>
                    <span className={`text-[11px] font-bold px-3 py-1 rounded-full border shadow-xs ${space.tagBadge}`}>
                      {space.tag}
                    </span>
                  </div>

                  {/* Subtitle & Title */}
                  <div className={`text-[11px] font-black tracking-wider uppercase ${space.subColor}`}>
                    {space.subtitle}
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black text-white mt-1 group-hover:text-white transition-colors tracking-tight">
                    {space.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-400 mt-3 leading-relaxed">
                    {space.description}
                  </p>

                  {/* Quick Feature Badges */}
                  {space.quickTags && (
                    <div className="flex flex-wrap gap-1.5 mt-4">
                      {space.quickTags.map((tag, tIdx) => (
                        <span 
                          key={tIdx}
                          className="px-2 py-0.5 rounded-lg bg-slate-950/70 border border-slate-800/80 text-[10px] font-bold text-slate-300 group-hover:border-slate-700 transition-colors"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Feature Checklist */}
                  <div className="mt-6 pt-6 border-t border-slate-800/80 space-y-3">
                    {space.features.map((feature, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs sm:text-sm text-slate-300">
                        <CheckCircle2 className={`w-4 h-4 shrink-0 mt-0.5 ${space.checkColor}`} />
                        <span className="leading-snug">{feature}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Bottom CTA Button & Path Indicator */}
                <div className="mt-8 pt-4">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSpace(space.id);
                    }}
                    className={`w-full py-3.5 px-5 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all duration-200 shadow-md active:scale-98 cursor-pointer ${space.btnGradient}`}
                  >
                    <span>{space.ctaText}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </button>

                  <div className="text-center mt-3">
                    <span className="text-[11px] font-mono text-slate-500 group-hover:text-slate-400 transition-colors">
                      {space.route}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Reassurance Note */}
        <div className="text-center mt-10">
          <p className="text-xs text-slate-400 inline-flex items-center gap-1.5 bg-slate-900/80 border border-slate-800 px-4 py-2 rounded-full shadow-inner">
            <span className="text-amber-400">⚡</span>
            <span>Chaque espace est cloisonné et dispose de son propre menu. Vous pouvez revenir à ce sélecteur à tout moment via le bouton de retour.</span>
          </p>
        </div>

      </main>

      {/* ========================================================================= */}
      {/* MINIMALIST FOOTER                                                         */}
      {/* ========================================================================= */}
      <footer className="relative z-10 border-t border-slate-800/60 bg-slate-950/60 py-4 px-4 sm:px-8">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div>
            Dokya.site • Système multi-univers unifié • Conçu pour la zone UEMOA & Afrique de l'Ouest
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={onOpenTarifs}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Tarifs VIP
            </button>
            <span className="text-slate-700">•</span>
            <button
              type="button"
              onClick={onOpenProfile}
              className="hover:text-slate-200 transition-colors cursor-pointer"
            >
              Mon Compte
            </button>
          </div>
        </div>
      </footer>

    </div>
  );
};
