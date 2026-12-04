import React, { useState } from 'react';
import { Check, UserPlus } from 'lucide-react';
import {
  findRegionById,
  getCountryByCode,
  getLocalizedCountryName,
  getLocalizedRegionName,
  NORTH_AFRICA_COUNTRIES,
  type SupportedLang,
} from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import { api, type ClientNetworkMember, type ClientUser } from '../client/api';

interface NetworkSectionProps {
  lang: SupportedLang;
  members: ClientNetworkMember[];
  currentUser: ClientUser | null;
  onRequireAuth: () => void;
  onUpdated: () => void;
}

export const NetworkSection: React.FC<NetworkSectionProps> = ({
  lang,
  members,
  currentUser,
  onRequireAuth,
  onUpdated,
}) => {
  const t = getTranslations(lang);
  const [countryFilter, setCountryFilter] = useState<string>('ALL');
  const [connectingId, setConnectingId] = useState<string | null>(null);

  const filtered =
    countryFilter === 'ALL' ? members : members.filter((m) => m.countryCode === countryFilter);

  const handleConnect = async (memberId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setConnectingId(memberId);
    try {
      await api.connectMember(memberId);
      onUpdated();
    } finally {
      setConnectingId(null);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t.networkTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t.networkSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setCountryFilter('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              countryFilter === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.filterAll}
          </button>
          {NORTH_AFRICA_COUNTRIES.map((c) => (
            <button
              key={c.code}
              type="button"
              onClick={() => setCountryFilter(c.code)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                countryFilter === c.code ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {getLocalizedCountryName(c, lang)}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filtered.map((member) => {
          const country = getCountryByCode(member.countryCode);
          const region = findRegionById(member.regionId);
          const isConnected = currentUser ? member.connectedByUserIds.includes(currentUser.id) : false;

          return (
            <article key={member.id} className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2">
                <div className="text-xs text-slate-600">
                  <span>{country ? getLocalizedCountryName(country, lang) : member.countryCode}</span>
                  {region && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{getLocalizedRegionName(region, lang)}</span>
                    </>
                  )}
                </div>
                <h3 className="text-base font-bold text-slate-900">{member.fullName}</h3>
                <p className="text-xs font-semibold text-[#14532D]">
                  {lang === 'ar' ? member.roleTitleAr : member.roleTitleFr}
                </p>
                <p className="text-xs text-slate-600">
                  {lang === 'ar' ? member.organizationAr : member.organizationFr}
                </p>
                <p className="text-xs text-slate-700 pt-1">
                  <span className="font-semibold">{t.specialtyLabel}: </span>
                  {lang === 'ar' ? member.specialtyAr : member.specialtyFr}
                </p>
              </div>

              <button
                type="button"
                disabled={isConnected || connectingId === member.id}
                onClick={() => handleConnect(member.id)}
                className={`w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 px-4 text-xs font-semibold transition-colors min-h-[44px] ${
                  isConnected
                    ? 'bg-emerald-50 text-[#14532D] border border-emerald-200'
                    : 'bg-[#14532D] text-white hover:bg-[#166534]'
                }`}
              >
                {isConnected ? <Check className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                <span>{isConnected ? t.connectedBtn : t.connectBtn}</span>
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
};
