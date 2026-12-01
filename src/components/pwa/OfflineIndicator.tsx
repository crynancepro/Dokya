import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[82px] sm:bottom-5 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 rounded-2xl bg-amber-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>Mode hors ligne — Données en cache affichées</span>
    </div>
  );
};
