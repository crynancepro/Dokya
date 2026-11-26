'use client';

import React, { useState } from 'react';
import { 
  X, Sparkles, Crown, Zap, CheckCircle2, ShieldCheck, 
  ArrowRight, FileCheck, Layers, HelpCircle, Lock, Download
} from 'lucide-react';

export interface WatermarkPaywallModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentTitle?: string;
  userBalance?: number;
  userCredits?: number;
  onSelectPayPerUse: () => void; // Supprimer le filigrane pour 300 XOF
  onSelectVip: () => void; // Passer au Pass Illimité à 4 300 XOF
  onKeepWatermarked?: () => void;
}

export const WatermarkPaywallModal: React.FC<WatermarkPaywallModalProps> = ({
  isOpen,
  onClose,
  documentTitle = 'Votre Document',
  userBalance = 0,
  userCredits = 0,
  onSelectPayPerUse,
  onSelectVip,
  onKeepWatermarked
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-200 overflow-y-auto">
      <div 
        className="relative w-full max-w-xl bg-slate-900 border border-slate-800 rounded-3xl shadow-2xl overflow-hidden my-auto flex flex-col animate-in zoom-in-95 duration-200"
        role="dialog"
        aria-modal="true"
      >
        {/* Top Accent Gradient Bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-indigo-500 to-emerald-500" />

        {/* Modal Header */}
        <div className="p-5 sm:p-6 pb-4 flex items-start justify-between gap-4 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 shadow-inner">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-500/10 text-amber-300 border border-amber-500/30">
                  Export Document Dokya
                </span>
                <span className="text-xs text-slate-400">Filigrane appliqué</span>
              </div>
              <h2 className="text-lg sm:text-xl font-black text-white mt-1">
                Supprimer le filigrane Dokya.site
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white rounded-xl bg-slate-800/60 hover:bg-slate-800 transition cursor-pointer shrink-0"
            aria-label="Fermer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Info Banner */}
        <div className="px-5 sm:px-6 pt-4">
          <div className="p-3.5 rounded-2xl bg-slate-800/40 border border-slate-700/50 flex items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2.5 text-slate-300">
              <Download className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>
                Document téléchargé avec succès avec le filigrane discret : <strong className="text-white">"Généré sur Dokya.site"</strong>.
              </span>
            </div>
          </div>
        </div>

        {/* Modal Content - The 2 Options */}
        <div className="p-5 sm:p-6 space-y-4">
          <p className="text-xs sm:text-sm text-slate-400">
            Pour obtenir un document <strong>100% Haute Définition et Sans Filigrane</strong>, choisissez la formule de votre choix :
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            
            {/* OPTION 1 : Achat à l'acte (300 XOF) */}
            <div className="relative rounded-2xl bg-slate-800/50 border border-slate-700 hover:border-indigo-500/50 p-4 flex flex-col justify-between transition-all group">
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                    Achat à l'acte
                  </span>
                  <Zap className="w-4 h-4 text-indigo-400" />
                </div>
                
                <h3 className="text-sm font-bold text-white mb-1">
                  1 Crédit Document HD
                </h3>
                
                <div className="flex items-baseline gap-1 my-2">
                  <span className="text-2xl font-black text-white">300</span>
                  <span className="text-xs font-bold text-indigo-300">XOF</span>
                  <span className="text-[10px] text-slate-400">/ document</span>
                </div>

                <ul className="space-y-1.5 text-[11px] text-slate-300 my-3">
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Export HD Sans aucun filigrane</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Téléchargement immédiat</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>Valable pour 1 document</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectPayPerUse();
                  onClose();
                }}
                className="w-full mt-3 py-2.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition shadow-lg shadow-indigo-600/20 cursor-pointer"
              >
                <span>Supprimer le filigrane pour 300 XOF</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* OPTION 2 : Pass Illimité VIP (3 600 XOF) */}
            <div className="relative rounded-2xl bg-gradient-to-b from-amber-500/10 via-slate-800/60 to-slate-800/80 border-2 border-amber-500/40 hover:border-amber-400 p-4 flex flex-col justify-between transition-all group shadow-xl shadow-amber-500/5">
              <div className="absolute -top-2.5 right-3 px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-md">
                Recommandé
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Pass VIP Dokya
                  </span>
                  <Crown className="w-4 h-4 text-amber-400" />
                </div>
                
                <h3 className="text-sm font-bold text-white mb-1">
                  Pass Illimité (VIP)
                </h3>
                
                <div className="flex items-baseline gap-1 my-2">
                  <span className="text-2xl font-black text-amber-300">3 600</span>
                  <span className="text-xs font-bold text-amber-200">XOF</span>
                  <span className="text-[10px] text-slate-400">/ mois</span>
                </div>

                <ul className="space-y-1.5 text-[11px] text-slate-300 my-3">
                  <li className="flex items-center gap-1.5 font-medium text-white">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Exports illimités Sans Filigrane</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Export Word (.docx) & PDF</span>
                  </li>
                  <li className="flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span>Gestion de stock & clients VIP</span>
                  </li>
                </ul>
              </div>

              <button
                type="button"
                onClick={() => {
                  onSelectVip();
                  onClose();
                }}
                className="w-full mt-3 py-2.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 text-xs font-black flex items-center justify-center gap-1.5 transition shadow-lg shadow-amber-500/20 cursor-pointer"
              >
                <Crown className="w-3.5 h-3.5" />
                <span>Passer au Pass Illimité à 3 600 XOF</span>
              </button>
            </div>

          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 sm:p-5 bg-slate-950/60 border-t border-slate-800/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>Paiement sécurisé Wave, Orange Money & Solde interne</span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onKeepWatermarked) onKeepWatermarked();
              onClose();
            }}
            className="text-xs text-slate-400 hover:text-white transition px-3 py-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            Garder la version avec filigrane
          </button>
        </div>

      </div>
    </div>
  );
};
