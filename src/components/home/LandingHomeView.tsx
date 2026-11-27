import React from 'react';
import {
  Car,
  Sparkles,
  ShieldCheck,
  Wallet,
  ArrowRight,
  Check,
  Clock,
  Lock,
  Smartphone
} from 'lucide-react';
import { formatFCFA, HomeServiceRole } from '../../types/homeServices';
import { useDynamicPricing } from '../../hooks/useDynamicPricing';
import { PWAInstallButton } from '../pwa/PWAInstallButton';

interface LandingHomeViewProps {
  onOpenAuth: (role: Exclude<HomeServiceRole, 'admin'>, mode: 'login' | 'signup') => void;
}

export const LandingHomeView: React.FC<LandingHomeViewProps> = ({ onOpenAuth }) => {
  const { catalog } = useDynamicPricing();
  const carWash = catalog.car_wash;
  const homeCleaning = catalog.home_cleaning;

  return (
    <div className="min-h-screen bg-[#F5F7FA] text-slate-900">
      {/* Top Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 pt-safe">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0052D4] to-[#1E3A8A] text-white flex items-center justify-center font-extrabold text-base">
              D
            </div>
            <div>
              <span className="font-extrabold text-lg tracking-tight text-slate-900">Dokya</span>
              <span className="hidden sm:inline text-xs text-slate-500 ml-2 font-medium">
                Services à domicile · Paiement séquestre
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton variant="header" className="hidden sm:inline-flex" />
            <button
              type="button"
              onClick={() => onOpenAuth('client', 'login')}
              className="min-h-[44px] px-4 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="min-h-[44px] px-4 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              Commander
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-14 lg:pt-20 lg:pb-20">
        <div className="max-w-3xl">
          <p className="text-xs font-bold tracking-wide text-[#0052D4]">
            Tarifs fixes · Séquestre en ligne · Preuves photo Avant/Après
          </p>
          <h1 className="mt-3 text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.12]">
            Lavage auto mobile et nettoyage maison, commandés en 60 secondes.
          </h1>
          <p className="mt-5 text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl">
            Tarifs transparents sans négociation. Payez en ligne en toute sécurité via Mobile Money ou Crypto : vos fonds restent protégés en séquestre jusqu’à la clôture de l’intervention avec preuves photo.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-[#0052D4] to-[#1E3A8A] hover:opacity-95 text-white text-sm font-bold inline-flex items-center gap-2 shadow-sm transition-opacity cursor-pointer"
            >
              <span>Commander une prestation</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('operator', 'signup')}
              className="min-h-[48px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold transition-colors cursor-pointer"
            >
              Devenir Prestataire
            </button>
            <PWAInstallButton variant="hero" />
          </div>
        </div>

        {/* Fixed 2-Service Catalog */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Service 1: Lavage Auto Mobile */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col justify-between shadow-xs hover:border-slate-300 transition-colors">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                  <Car className="w-6 h-6" />
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">Tarif fixe tout compris</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                    {formatFCFA(carWash.clientPrice)}
                  </p>
                </div>
              </div>

              <h2 className="mt-5 text-xl font-bold text-slate-900">{carWash.name}</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {carWash.tagline} · Durée estimée : {carWash.durationEstimate}
              </p>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">{carWash.description}</p>

              <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5">
                {carWash.includedItems.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="mt-7 w-full min-h-[48px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Réserver un Lavage Auto · {formatFCFA(carWash.clientPrice)}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Service 2: Nettoyage Maison */}
          <div className="rounded-3xl bg-white border border-slate-200 p-6 sm:p-8 flex flex-col justify-between shadow-xs hover:border-slate-300 transition-colors">
            <div>
              <div className="flex items-start justify-between gap-4">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="text-right">
                  <p className="text-xs font-medium text-slate-500">Tarif fixe tout compris</p>
                  <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-mono tabular-nums">
                    {formatFCFA(homeCleaning.clientPrice)}
                  </p>
                </div>
              </div>

              <h2 className="mt-5 text-xl font-bold text-slate-900">{homeCleaning.name}</h2>
              <p className="mt-1 text-xs font-medium text-slate-500">
                {homeCleaning.tagline} · Durée estimée : {homeCleaning.durationEstimate}
              </p>
              <p className="mt-3 text-sm text-slate-600 leading-relaxed">{homeCleaning.description}</p>

              <ul className="mt-5 space-y-2.5 border-t border-slate-100 pt-5">
                {homeCleaning.includedItems.map((item) => (
                  <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                    <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('client', 'signup')}
              className="mt-7 w-full min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Réserver un Nettoyage · {formatFCFA(homeCleaning.clientPrice)}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* Escrow & PIN Workflow Section */}
      <section className="border-t border-slate-200 bg-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
              Comment fonctionne le paiement sécurisé par séquestre ?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Un processus inspiré des meilleures plateformes de mobilité pour protéger le client et garantir la rémunération automatique du prestataire.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-900 mb-4">
                <Smartphone className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Étape 01</p>
              <h3 className="mt-1 text-base font-bold text-slate-900">Paiement en ligne & Séquestre</h3>
              <p className="mt-2 text-sm text-slate-600">
                Réglez la prestation par Wave, Orange Money ou Crypto. La commande est immédiatement diffusée aux prestataires en ligne.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-900 mb-4">
                <Clock className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Étape 02</p>
              <h3 className="mt-1 text-base font-bold text-slate-900">Suivi d’intervention en direct</h3>
              <p className="mt-2 text-sm text-slate-600">
                Un opérateur ou agent accepte la mission, arrive à votre adresse et démarre le service sous vos yeux.
              </p>
            </div>

            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200">
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-900 mb-4">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Étape 03</p>
              <h3 className="mt-1 text-base font-bold text-slate-900">Clôture photo & paiement automatique</h3>
              <p className="mt-2 text-sm text-slate-600">
                À la fin du travail, le prestataire envoie la photo après service et termine la mission : ses gains sont libérés automatiquement.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Provider Spaces CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="rounded-3xl bg-slate-900 text-white p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7">
            <p className="text-xs font-bold uppercase tracking-widest text-emerald-400">
              Espaces Prestataires · Modèle Yango
            </p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-extrabold tracking-tight">
              Encaissez vos missions directement dans votre Wallet
            </h2>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-xl">
              Passez En ligne quand vous êtes disponible, recevez uniquement les commandes déjà payées de votre spécialité, et retirez vos gains dès 1 000 FCFA vers Wave, Orange Money ou Crypto.
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
            <button
              type="button"
              onClick={() => onOpenAuth('operator', 'signup')}
              className="min-h-[54px] px-5 py-3 rounded-2xl bg-white text-slate-900 hover:bg-slate-100 font-bold text-sm flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Car className="w-5 h-5 text-sky-600" />
                <span>Espace Opérateur Lavage Auto</span>
              </span>
              <span className="font-mono text-xs text-slate-600">{formatFCFA(carWash.providerShare)}/mission</span>
            </button>

            <button
              type="button"
              onClick={() => onOpenAuth('cleaner', 'signup')}
              className="min-h-[54px] px-5 py-3 rounded-2xl bg-emerald-600 text-white hover:bg-emerald-500 font-bold text-sm flex items-center justify-between transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-emerald-100" />
                <span>Espace Agent d’Entretien</span>
              </span>
              <span className="font-mono text-xs text-emerald-100">{formatFCFA(homeCleaning.providerShare)}/mission</span>
            </button>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span>Dokya Services à Domicile · Paiements sécurisés & séquestre protégé</span>
          </div>
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Preuves photo Avant / Après
            </span>
            <span className="flex items-center gap-1">
              <Wallet className="w-3.5 h-3.5" />
              Mobile Money & Crypto
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};
