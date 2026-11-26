import React, { useState } from 'react';
import { Download, Smartphone, Share, PlusSquare, MoreVertical, X } from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'hero';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  className = ''
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  // Never show install prompt when already running in standalone installed mode
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) {
        // User dismissed or browser blocked; keep button quiet
      }
      return;
    }
    setShowGuideModal(true);
  };

  const buttonClass =
    variant === 'hero'
      ? `min-h-[48px] px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${className}`
      : `min-h-[40px] px-3 rounded-xl bg-[#0052D4] hover:bg-[#1E3A8A] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${className}`;

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        {variant === 'hero' ? (
          <Smartphone className="w-4 h-4 text-[#0052D4] shrink-0" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0" />
        )}
        <span>{isIOS ? 'Installer sur iPhone' : "Installer l'app"}</span>
      </button>

      {showGuideModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#0052D4] to-[#1E3A8A] text-white flex items-center justify-center font-extrabold text-lg shrink-0">
                  D
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    Installer l’application Dokya
                  </h3>
                  <p className="text-xs text-slate-500">
                    Accès instantané depuis votre écran d’accueil
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <Share className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <span>
                    1. Touchez le bouton <strong>Partager</strong> dans la barre Safari (en bas ou en haut de l’écran).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <PlusSquare className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    2. Faites défiler et sélectionnez <strong>Sur l’écran d’accueil</strong>, puis touchez <strong>Ajouter</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-3 rounded-2xl bg-slate-50 border border-slate-200 p-4 text-sm text-slate-700">
                <li className="flex items-start gap-2.5">
                  <MoreVertical className="w-4 h-4 text-slate-700 shrink-0 mt-0.5" />
                  <span>
                    1. Ouvrez le menu du navigateur (<strong>⋮</strong> en haut à droite sur Chrome / Edge Android ou ordinateur).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Download className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    2. Sélectionnez <strong>Installer l’application</strong> ou <strong>Ajouter à l’écran d’accueil</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full min-h-[44px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold cursor-pointer"
            >
              Compris
            </button>
          </div>
        </div>
      )}
    </>
  );
};
