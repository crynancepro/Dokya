import React, { useState } from 'react';
import {
  Car,
  Sparkles,
  ShieldCheck,
  Wallet,
  ArrowRight,
  Check,
  Lock,
  Zap,
  MapPin,
  AlertCircle,
  Droplets,
  MessageCircle
} from 'lucide-react';
import {
  DEFAULT_MAINTENANCE_MESSAGE,
  DEFAULT_PRICING_CONFIG,
  SUPPORT_WHATSAPP_DISPLAY,
  SUPPORT_WHATSAPP_URL,
  formatFCFA,
  HomeServiceRole,
  isServiceAvailableInConfig
} from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { PWAInstallButton } from '../pwa/PWAInstallButton';
import heroSuvEco3dImg from '../../assets/images/hero_suv_eco_3d_1796349096257.jpg';
import serviceSprayerMicrofiber3dImg from '../../assets/images/service_sprayer_microfiber_3d_1796349095366.jpg';
import serviceSofaCleaning3dImg from '../../assets/images/service_sofa_cleaning_3d_1796349095833.jpg';
import ecoDroplet3dImg from '../../assets/images/eco_droplet_3d_1796349098664.jpg';

const resolveImgSrc = (asset: string | { src: string }): string =>
  typeof asset === 'string' ? asset : asset.src;

interface LandingHomeViewProps {
  onOpenAuth: (role: Exclude<HomeServiceRole, 'admin'>, mode: 'login' | 'signup') => void;
}

export const LandingHomeView: React.FC<LandingHomeViewProps> = ({ onOpenAuth }) => {
  const { pricing, catalog } = useDynamicPricing();
  const carWash = catalog.car_wash;
  const homeCleaning = catalog.home_cleaning;
  const urgentCarWash = pricing.car_wash_urgent || DEFAULT_PRICING_CONFIG.car_wash_urgent;
  const isCarWashAvailable = isServiceAvailableInConfig(pricing, 'car_wash');
  const isHomeCleaningAvailable = isServiceAvailableInConfig(pricing, 'home_cleaning');
  const maintenanceMsg = pricing.maintenance_message?.trim() || DEFAULT_MAINTENANCE_MESSAGE;

  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [dropletImgFailed, setDropletImgFailed] = useState(false);
  const [carImgFailed, setCarImgFailed] = useState(false);
  const [homeImgFailed, setHomeImgFailed] = useState(false);

  return (
    <div id="top" className="min-h-dvh bg-[#070B12] text-slate-100 pb-20 md:pb-0">
      {/* Top Bar Contract: 3 zones — Wordmark | 4 single-line links | 1 primary CTA */}
      <header className="sticky top-0 z-30 bg-[#070B12]/90 backdrop-blur-xl border-b border-white/10 pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#0052D4] to-emerald-500 text-white flex items-center justify-center font-extrabold text-sm">
              D
            </span>
            <span>Dokya</span>
          </a>

          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300"
          >
            <a
              href="#ecologie"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Technologie 0,6 L
            </a>
            <a
              href="#services"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Services
            </a>
            <a
              href="#fonctionnement"
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Comment ça marche
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('client', 'login')}
              className="hover:text-white hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="min-h-[40px] px-5 py-2 rounded-xl bg-[#0052D4] hover:bg-[#1D6BFF] text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Commander
            </button>
          </div>
        </div>
      </header>

      {/* 1. HERO SECTION: Strong Hook + Photorealistic 3D SUV + 0,6 L Anchor */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(0,82,212,0.18),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(16,185,129,0.12),transparent_50%)]" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left Column: Core Proposition */}
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs sm:text-sm font-semibold text-emerald-400">
                Technologie écologique sans rayures · 0,6 L d’eau par véhicule · 07h00 – 20h00
              </p>

              <h1 className="mt-3 text-[clamp(2rem,3.6vw,3.35rem)] font-extrabold tracking-tight text-white leading-[1.09] [text-wrap:balance]">
                Lavage Auto Haute Précision : Seulement 0,6 Litre d’eau utilisé !
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-300 leading-relaxed max-w-xl">
                Grâce à notre technologie écologique à pulvérisation contrôlée et produits biodégradables, nous lavons votre véhicule à domicile avec seulement 0,6 L d’eau (contre 150 L en station classique), pour un résultat miroir sans rayures.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenAuth('client', 'signup')}
                  className="w-full sm:w-auto min-h-[50px] px-6 py-3 rounded-xl bg-gradient-to-r from-[#0052D4] to-emerald-600 hover:opacity-95 text-white text-sm font-bold inline-flex items-center justify-center gap-2 shadow-lg shadow-[#0052D4]/25 transition-opacity cursor-pointer whitespace-nowrap shrink-0 android-press"
                >
                  <span>Commander un lavage maintenant</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => onOpenAuth('operator', 'signup')}
                  className="w-full sm:w-auto min-h-[50px] px-5 py-3 rounded-xl border border-white/15 bg-white/[0.05] hover:bg-white/[0.1] backdrop-blur-md text-white text-sm font-semibold inline-flex items-center justify-center transition-colors cursor-pointer whitespace-nowrap shrink-0 android-press"
                >
                  Devenir prestataire
                </button>

                <PWAInstallButton variant="hero" className="w-full sm:w-auto justify-center" />
              </div>

              {/* Clean unboxed price & service line */}
              <div className="mt-7 pt-5 border-t border-white/10 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs sm:text-sm text-slate-300">
                <span>
                  Lavage Auto dès{' '}
                  <strong className="font-mono text-white tabular-nums">
                    {formatFCFA(carWash.clientPrice)}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span>
                  Nettoyage Maison dès{' '}
                  <strong className="font-mono text-white tabular-nums">
                    {formatFCFA(homeCleaning.clientPrice)}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-emerald-400 font-semibold">Paiement séquestre protégé</span>
              </div>
            </div>

            {/* Right Column: Photorealistic 3D SUV Render with Micro-Droplets & Eco Mist */}
            <div className="lg:col-span-6 flex">
              <div className="group relative w-full min-h-[300px] sm:min-h-[380px] lg:h-full rounded-3xl overflow-hidden border border-white/10 bg-[#090D16] shadow-2xl">
                {!heroImgFailed ? (
                  <img
                    src={resolveImgSrc(heroSuvEco3dImg)}
                    alt="Rendu 3D photoréaliste d’un SUV brillant recouvert de micro-gouttelettes cristallines et de brume écologique sur fond sombre"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover object-center transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                  />
                ) : (
                  <div className="w-full h-full min-h-[340px] bg-gradient-to-br from-[#090D16] via-[#0F2758] to-emerald-950 flex flex-col items-center justify-center p-8 text-center">
                    <Car className="w-12 h-12 text-sky-400 mb-3" />
                    <p className="text-lg font-bold text-white">Lavage Auto Haute Précision · 0,6 L</p>
                    <p className="mt-1 text-sm text-slate-300">Finition miroir sans rayures à domicile</p>
                  </div>
                )}

                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070B12] via-[#070B12]/65 to-transparent p-5 sm:p-6">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="text-xs font-semibold text-emerald-400">
                        Micro-pulvérisation haute précision · Résultat miroir
                      </p>
                      <p className="mt-0.5 text-sm sm:text-base font-bold text-white">
                        SUV, berlines & intérieurs nettoyés directement chez vous
                      </p>
                    </div>
                    <span className="font-mono text-sm font-extrabold text-emerald-300 tabular-nums whitespace-nowrap">
                      0,6 L / lavage
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. ECOLOGICAL INNOVATION PROOF: 0,6 L vs 150 L Visual Comparison */}
      <section id="ecologie" className="border-t border-white/10 bg-[#0B111E] py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-3xl bg-white/[0.03] backdrop-blur-xl border border-white/10 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            {/* 3D Macro Water Droplet Visual */}
            <div className="lg:col-span-4">
              <div className="group relative aspect-square max-w-[300px] mx-auto rounded-3xl overflow-hidden border border-white/10 bg-[#090D16]">
                {!dropletImgFailed ? (
                  <img
                    src={resolveImgSrc(ecoDroplet3dImg)}
                    alt="Rendu 3D macro d’une goutte d’eau cristalline illustrant l’économie d’eau de 99 pour cent"
                    referrerPolicy="no-referrer"
                    onError={() => setDropletImgFailed(true)}
                    className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-[#090D16] to-emerald-950">
                    <Droplets className="w-12 h-12 text-emerald-400 mb-2" />
                    <span className="font-mono text-2xl font-extrabold text-white">0,6 L</span>
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070B12]/90 via-[#070B12]/40 to-transparent p-4 text-center">
                  <p className="font-mono text-xl font-extrabold text-emerald-400 tabular-nums">
                    99% d’eau économisée
                  </p>
                </div>
              </div>
            </div>

            {/* Comparative Bars & Ecological Breakdown */}
            <div className="lg:col-span-8 space-y-6">
              <div>
                <p className="text-xs font-semibold text-emerald-400">
                  Comparatif écologique certifié
                </p>
                <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                  0,6 L chez nous vs 150 L en lavage traditionnel — 99% d’eau économisée
                </h2>
                <p className="mt-2.5 text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  Fini le gaspillage d’eau potable dans votre cour ou en station. Nos opérateurs utilisent des atomiseurs haute précision et des actifs biodégradables qui encapsulent la saleté avant l’essuyage microfibre doux.
                </p>
              </div>

              {/* Visual Bar Comparison */}
              <div className="space-y-4 rounded-2xl bg-[#070B12]/80 border border-white/10 p-5 sm:p-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                    <span className="text-emerald-400">Dokya · Pulvérisation écologique</span>
                    <span className="font-mono text-emerald-300 tabular-nums">0,6 L / véhicule</span>
                  </div>
                  <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-[4%] min-w-[16px] rounded-full bg-gradient-to-r from-[#0052D4] to-emerald-400" />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs sm:text-sm font-medium">
                    <span className="text-slate-400">Station de lavage traditionnelle</span>
                    <span className="font-mono text-slate-400 tabular-nums">150 L / véhicule</span>
                  </div>
                  <div className="h-3 rounded-full bg-white/10 overflow-hidden">
                    <div className="h-full w-full rounded-full bg-slate-600/80" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <div>
                  <p className="font-mono text-2xl font-extrabold text-white tabular-nums">0,6 L</p>
                  <p className="text-xs text-slate-400 mt-0.5">Consommation totale par voiture</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-extrabold text-emerald-400 tabular-nums">149,4 L</p>
                  <p className="text-xs text-slate-400 mt-0.5">Eau préservée à chaque prestation</p>
                </div>
                <div>
                  <p className="font-mono text-2xl font-extrabold text-sky-400 tabular-nums">100%</p>
                  <p className="text-xs text-slate-400 mt-0.5">Formule biodégradable sans rayures</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. SERVICES SECTION: 3D Objects & Glassmorphism Cards */}
      <section id="services" className="border-t border-white/10 bg-[#070B12] py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold text-emerald-400">Nos services en 3D</p>
              <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                Matériel haute précision pour votre véhicule et votre logement
              </h2>
            </div>
            <p className="text-sm text-slate-400 max-w-md">
              Tarifs transparents affichés à l’avance, aucune négociation et opérateurs certifiés envoyés à votre position GPS exacte.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Service Card 1: Lavage Auto Mobile (3D Sprayer + Microfiber) */}
            <article
              className={`group rounded-3xl bg-white/[0.04] backdrop-blur-xl border border-white/10 overflow-hidden flex flex-col justify-between transition-all duration-300 ${
                !isCarWashAvailable ? 'opacity-65' : 'hover:border-sky-400/40 hover:bg-white/[0.06]'
              }`}
            >
              <div>
                <div className="relative aspect-[16/9] bg-[#0B111E] overflow-hidden">
                  {!carImgFailed ? (
                    <img
                      src={resolveImgSrc(serviceSprayerMicrofiber3dImg)}
                      alt="Rendu 3D d’un pulvérisateur haute précision, chiffon microfibre et solution biodégradable sur piédestal sombre"
                      referrerPolicy="no-referrer"
                      onError={() => setCarImgFailed(true)}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#0A2563] to-[#070B12] flex flex-col items-center justify-center p-6 text-white">
                      <Car className="w-10 h-10 mb-2 text-sky-400" />
                      <span className="text-sm font-bold">{carWash.name}</span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070B12] via-[#070B12]/60 to-transparent px-6 py-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-sky-300">
                        {carWash.tagline} · {carWash.durationEstimate}
                      </p>
                      <h3 className="text-xl font-extrabold text-white">{carWash.name}</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-300">Tarif fixe</p>
                      <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {formatFCFA(carWash.clientPrice)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-7 space-y-5">
                  <p className="text-sm text-slate-300 leading-relaxed">{carWash.description}</p>

                  <div className="flex items-center justify-between gap-3 py-3 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Option Lavage Urgent prioritaire</span>
                    </span>
                    <span className="font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap">
                      {formatFCFA(urgentCarWash.clientPrice)}
                    </span>
                  </div>

                  {!isCarWashAvailable && (
                    <div className="flex items-start gap-2.5 rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                      <span>Temporairement indisponible · {maintenanceMsg}</span>
                    </div>
                  )}

                  <ul className="space-y-2.5 pt-3 border-t border-white/10">
                    {carWash.includedItems.map((item) => (
                      <li key={item} className="flex items-center gap-2.5 text-sm text-slate-200">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-6 sm:px-7 pb-6 sm:pb-7">
                <button
                  type="button"
                  disabled={!isCarWashAvailable}
                  onClick={() => onOpenAuth('client', 'signup')}
                  className={`w-full min-h-[48px] px-5 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    !isCarWashAvailable
                      ? 'bg-slate-700 cursor-not-allowed'
                      : 'bg-[#0052D4] hover:bg-[#1D6BFF] cursor-pointer'
                  }`}
                >
                  <span>
                    {!isCarWashAvailable
                      ? 'Temporairement indisponible'
                      : `Réserver un Lavage Auto · ${formatFCFA(carWash.clientPrice)}`}
                  </span>
                  {isCarWashAvailable && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </article>

            {/* Service Card 2: Nettoyage Maison (3D Clean Sofa Studio Render) */}
            <article
              className={`group rounded-3xl bg-white/[0.04] backdrop-blur-xl border border-white/10 overflow-hidden flex flex-col justify-between transition-all duration-300 ${
                !isHomeCleaningAvailable ? 'opacity-65' : 'hover:border-emerald-400/40 hover:bg-white/[0.06]'
              }`}
            >
              <div>
                <div className="relative aspect-[16/9] bg-[#0B111E] overflow-hidden">
                  {!homeImgFailed ? (
                    <img
                      src={resolveImgSrc(serviceSofaCleaning3dImg)}
                      alt="Rendu 3D studio d’un canapé propre avec linge frais et spray écologique sur fond sombre"
                      referrerPolicy="no-referrer"
                      onError={() => setHomeImgFailed(true)}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-[#064E3B] to-[#070B12] flex flex-col items-center justify-center p-6 text-white">
                      <Sparkles className="w-10 h-10 mb-2 text-emerald-400" />
                      <span className="text-sm font-bold">{homeCleaning.name}</span>
                    </div>
                  )}

                  <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#070B12] via-[#070B12]/60 to-transparent px-6 py-4 flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs font-medium text-emerald-300">
                        {homeCleaning.tagline} · {homeCleaning.durationEstimate}
                      </p>
                      <h3 className="text-xl font-extrabold text-white">{homeCleaning.name}</h3>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-[11px] text-slate-300">Tarif fixe</p>
                      <p className="font-mono text-2xl font-extrabold text-white tabular-nums">
                        {formatFCFA(homeCleaning.clientPrice)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="p-6 sm:p-7 space-y-5">
                  <p className="text-sm text-slate-300 leading-relaxed">{homeCleaning.description}</p>

                  <div className="flex items-center justify-between gap-3 py-3 px-4 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-white">
                      <MapPin className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Détection GPS du quartier à la commande</span>
                    </span>
                    <span className="font-semibold text-emerald-300 whitespace-nowrap">
                      Trajet +30 min inclus
                    </span>
                  </div>

                  {!isHomeCleaningAvailable && (
                    <div className="flex items-start gap-2.5 rounded-xl bg-rose-950/60 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                      <span>Temporairement indisponible · {maintenanceMsg}</span>
                    </div>
                  )}

                  <ul className="space-y-2.5 pt-3 border-t border-white/10">
                    {homeCleaning.includedItems.map((item) => (
                      <li key={item} className="flex items-center gap-2.5 text-sm text-slate-200">
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="px-6 sm:px-7 pb-6 sm:pb-7">
                <button
                  type="button"
                  disabled={!isHomeCleaningAvailable}
                  onClick={() => onOpenAuth('client', 'signup')}
                  className={`w-full min-h-[48px] px-5 py-3 rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                    !isHomeCleaningAvailable
                      ? 'bg-slate-700 cursor-not-allowed'
                      : 'bg-emerald-600 hover:bg-emerald-500 cursor-pointer'
                  }`}
                >
                  <span>
                    {!isHomeCleaningAvailable
                      ? 'Temporairement indisponible'
                      : `Réserver un Nettoyage · ${formatFCFA(homeCleaning.clientPrice)}`}
                  </span>
                  {isHomeCleaningAvailable && <ArrowRight className="w-4 h-4" />}
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      {/* 4. COMMENT ÇA MARCHE EN 3 ÉTAPES */}
      <section id="fonctionnement" className="border-t border-white/10 bg-[#0B111E] py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-emerald-400">Comment ça marche</p>
            <h2 className="mt-1.5 text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              Intervention rapide et paiement protégé en 3 étapes
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-white/[0.03] backdrop-blur-md border border-white/10">
              <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">01.</p>
              <h3 className="mt-2 text-base font-bold text-white">Commande GPS & Séquestre</h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Partagez votre position GPS exacte et réglez par Wave, Orange Money ou Crypto. Vos fonds restent protégés jusqu’à la fin de la mission.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.03] backdrop-blur-md border border-white/10">
              <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">02.</p>
              <h3 className="mt-2 text-base font-bold text-white">Pulvérisation 0,6 L & Chronomètre</h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Un prestataire certifié accepte la demande, arrive devant chez vous et réalise le lavage écologique ou le nettoyage sous chronomètre en direct.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-white/[0.03] backdrop-blur-md border border-white/10">
              <p className="font-mono text-xs font-bold text-emerald-400 tabular-nums">03.</p>
              <h3 className="mt-2 text-base font-bold text-white">Clôture & Paiement libéré</h3>
              <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                Dès la fin du chronomètre, la rémunération du prestataire est automatiquement versée et vous évaluez le résultat sur 5 étoiles.
              </p>
            </div>
          </div>

          {/* Primary Conversion CTA Block */}
          <div className="mt-10 rounded-3xl bg-gradient-to-r from-[#0B1F4D] via-[#0F2758] to-[#064E3B] border border-white/15 p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-xl">
              <h3 className="text-xl sm:text-2xl font-extrabold text-white tracking-tight">
                Prêt pour un lavage miroir avec seulement 0,6 L d’eau ?
              </h3>
              <p className="mt-2 text-sm text-slate-200">
                Choisissez votre créneau entre 07h00 et 20h00 et recevez un opérateur certifié directement à votre porte.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="w-full lg:w-auto min-h-[52px] px-7 py-3.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 android-press"
            >
              <span>Commander un lavage maintenant</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Provider Spaces CTA */}
      <section id="prestataires" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
        <div className="rounded-3xl bg-white/[0.03] border border-white/10 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-semibold text-emerald-400">
              Espaces Prestataires · Profils certifiés
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Encaissez vos missions directement dans votre Wallet
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-xl">
              Après certification de votre compte par l’administration, recevez les missions payées en temps réel avec alerte sonore et retirez vos gains dès 1 000 FCFA vers Wave, Orange Money ou Crypto.
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('operator', 'signup')}
              className="min-h-[54px] px-5 py-3 rounded-2xl bg-white text-slate-950 hover:bg-slate-100 font-bold text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Car className="w-5 h-5 text-[#0052D4] shrink-0" />
                <span className="truncate">Espace Opérateur Lavage Auto</span>
              </span>
              <span className="font-mono text-xs text-slate-700 tabular-nums shrink-0">
                {formatFCFA(carWash.providerShare)}/mission
              </span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('cleaner', 'signup')}
              className="min-h-[54px] px-5 py-3 rounded-2xl bg-emerald-600 text-white hover:bg-emerald-500 font-bold text-sm flex items-center justify-between gap-3 transition-colors cursor-pointer whitespace-nowrap"
            >
              <span className="flex items-center gap-2.5 truncate">
                <Sparkles className="w-5 h-5 text-emerald-100 shrink-0" />
                <span className="truncate">Espace Agent d’Entretien</span>
              </span>
              <span className="font-mono text-xs text-emerald-100 tabular-nums shrink-0">
                {formatFCFA(homeCleaning.providerShare)}/mission
              </span>
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-[#070B12] py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Dokya Services à Domicile · Lavage écologique 0,6 L & paiements sécurisés</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <a
              href={SUPPORT_WHATSAPP_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-emerald-400 hover:text-emerald-300 transition-colors whitespace-nowrap"
            >
              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
              <span>Service client WhatsApp : <span className="font-mono tabular-nums">{SUPPORT_WHATSAPP_DISPLAY}</span></span>
            </a>
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Prestataires certifiés
            </span>
            <span className="flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" />
              Wave, Orange Money & Crypto
            </span>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (< 768px, compact height <= 15% mobile viewport) */}
      <nav
        aria-label="Actions rapides mobile"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#070B12]/95 backdrop-blur-xl border-t border-white/10 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.4)]"
      >
        <div className="grid grid-cols-3 h-16 px-2 items-center gap-1.5">
          <button
            type="button"
            onClick={() => onOpenAuth('client', 'login')}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-slate-300 hover:text-white rounded-xl cursor-pointer android-press"
          >
            <Lock className="w-4 h-4" />
            <span>Connexion</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth('client', 'signup')}
            className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#0052D4] to-emerald-600 text-white text-xs font-extrabold flex flex-col items-center justify-center gap-0.5 shadow-sm cursor-pointer android-press"
          >
            <Sparkles className="w-4 h-4" />
            <span>Commander</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenAuth('operator', 'signup')}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-bold text-slate-300 hover:text-white rounded-xl cursor-pointer android-press"
          >
            <Car className="w-4 h-4 text-emerald-400" />
            <span>Prestataire</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
