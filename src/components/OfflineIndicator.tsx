import React from 'react';
import { WifiOff } from 'lucide-react';
import type { SupportedLang } from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import { useOnlineStatus } from '../client/useOnlineStatus';

export const OfflineIndicator: React.FC<{ lang: SupportedLang }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  const t = getTranslations(lang);

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 sm:bottom-4 start-4 z-50 flex items-center gap-2 rounded-lg bg-amber-700 px-3.5 py-2 text-xs font-semibold text-white shadow-lg"
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span>{t.offlineBanner}</span>
    </div>
  );
};
