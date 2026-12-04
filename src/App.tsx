import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Coins,
  ExternalLink,
  Globe,
  Home,
  LogOut,
  Shield,
  ShieldAlert,
  Users,
  X,
} from 'lucide-react';
import type { SupportedLang } from './shared/countries';
import { getTranslations } from './shared/i18n';
import {
  api,
  setMemoryToken,
  type ClientCourse,
  type ClientFundingApp,
  type ClientGrant,
  type ClientNetworkMember,
  type ClientNotification,
  type ClientUser,
} from './client/api';
import { AuthModal } from './components/AuthModal';
import { CoursesSection } from './components/CoursesSection';
import { FundingSection } from './components/FundingSection';
import { NetworkSection } from './components/NetworkSection';
import { AdminDashboard } from './components/AdminDashboard';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

type ActiveView = 'home' | 'courses' | 'funding' | 'network' | 'admin';

export default function App() {
  const [lang, setLang] = useState<SupportedLang>('ar');
  const [activeView, setActiveView] = useState<ActiveView>('home');
  const [currentUser, setCurrentUser] = useState<ClientUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'register' | 'login' | 'otp' | 'complete-profile'>('register');
  const [notificationsOpen, setNotificationsOpen] = useState(false);

  const [courses, setCourses] = useState<ClientCourse[]>([]);
  const [grants, setGrants] = useState<ClientGrant[]>([]);
  const [applications, setApplications] = useState<ClientFundingApp[]>([]);
  const [networkMembers, setNetworkMembers] = useState<ClientNetworkMember[]>([]);
  const [notifications, setNotifications] = useState<ClientNotification[]>([]);

  const t = getTranslations(lang);

  // Sync HTML dir and lang attributes for 100% RTL/LTR fidelity
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.title = lang === 'ar'
      ? 'AfriGa3 — منصة تمكين الفلاحات والفلاحين الشباب في أفريقيا'
      : 'AfriGa3 — Plateforme d’autonomisation des jeunes agriculteurs';
  }, [lang]);

  const loadPublicAndUserData = useCallback(async () => {
    try {
      const [meRes, coursesRes, grantsRes, netRes] = await Promise.all([
        api.getMe(),
        api.getCourses(),
        api.getGrants(),
        api.getNetworkMembers(),
      ]);
      setCurrentUser(meRes.user);
      setCourses(coursesRes.courses);
      setGrants(grantsRes.grants);
      setNetworkMembers(netRes.members);

      if (meRes.user) {
        const [appsRes, notifRes] = await Promise.all([
          api.getApplications(),
          api.getNotifications(),
        ]);
        setApplications(appsRes.applications);
        setNotifications(notifRes.notifications);
      } else {
        setApplications([]);
        setNotifications([]);
      }
    } catch {
      // Offline cache fallback handled silently
    }
  }, []);

  useEffect(() => {
    loadPublicAndUserData();
  }, [loadPublicAndUserData]);

  const openAuth = (mode: 'register' | 'login' | 'otp' | 'complete-profile') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleLogout = async () => {
    await api.logout();
    setMemoryToken(null);
    setCurrentUser(null);
    setApplications([]);
    setNotifications([]);
    setActiveView('home');
    loadPublicAndUserData();
  };

  const handleMarkNotificationsRead = async () => {
    const res = await api.markAllNotificationsRead();
    setNotifications(res.notifications);
  };

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems: Array<{ id: ActiveView; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.navHome, icon: <Home className="w-5 h-5" /> },
    { id: 'courses', label: t.navCourses, icon: <BookOpen className="w-5 h-5" /> },
    { id: 'funding', label: t.navFunding, icon: <Coins className="w-5 h-5" /> },
    { id: 'network', label: t.navNetwork, icon: <Users className="w-5 h-5" /> },
    { id: 'admin', label: t.navAdmin, icon: <Shield className="w-5 h-5" /> },
  ];

  return (
    <div className="min-h-dvh flex flex-col bg-[#F8FAF8] text-slate-900 pb-16 sm:pb-0">
      {/* Sticky Top Navigation Bar (Strict 3-Zone Top Bar Contract, 48px-56px height) */}
      <header className="sticky top-0 z-40 h-12 sm:h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('home')}
            className="text-lg font-bold tracking-tight text-[#14532D] whitespace-nowrap shrink-0"
          >
            {t.brand}
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="Primary" className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveView(item.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  activeView === item.id
                    ? 'text-[#14532D] border-[#14532D]'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single session-aware primary CTA */}
          <div className="shrink-0">
            {currentUser ? (
              <button
                type="button"
                data-testid="header-session-cta"
                onClick={() => setActiveView(activeView === 'courses' ? 'admin' : 'courses')}
                className="rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                {activeView === 'courses' ? t.ctaDashboard : t.ctaBrowseCourses}
              </button>
            ) : (
              <button
                type="button"
                data-testid="header-register-cta"
                onClick={() => openAuth('register')}
                className="rounded-lg bg-[#14532D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors whitespace-nowrap shrink-0 min-h-[38px]"
              >
                {t.ctaRegisterFree}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Workspace Utility Strip (Language Switch AR/FR, PWA Install, Account/OTP, Notifications) */}
      <div className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                data-testid="lang-ar"
                onClick={() => setLang('ar')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'ar' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                العربية
              </button>
              <button
                type="button"
                data-testid="lang-fr"
                onClick={() => setLang('fr')}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  lang === 'fr' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Français
              </button>
            </div>
            <PWAInstallButton lang={lang} />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {currentUser ? (
              <>
                {!currentUser.profileCompleted && (
                  <button
                    type="button"
                    onClick={() => openAuth('complete-profile')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[36px]"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{t.authCompleteProfileTitle}</span>
                  </button>
                )}

                {currentUser.profileCompleted && !currentUser.phoneVerified && (
                  <button
                    type="button"
                    onClick={() => openAuth('otp')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[36px]"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{t.otpPending}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setNotificationsOpen((prev) => !prev)}
                  aria-label={t.notificationsTitle}
                  className="relative inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[36px]"
                >
                  <Bell className="w-4 h-4" />
                  <span className="tabular-nums">{unreadCount}</span>
                </button>

                <span className="text-xs font-semibold text-slate-800 px-1 truncate max-w-[140px]">
                  {currentUser.fullName}
                </span>

                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label={t.ctaSignOut}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-red-700 hover:bg-red-50 min-h-[36px]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.ctaSignOut}</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => openAuth('login')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[36px]"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{t.ctaSignIn}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Notifications Drawer */}
      {notificationsOpen && currentUser && (
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 pt-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">{t.notificationsTitle}</h3>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="text-xs font-semibold text-[#14532D] hover:underline"
                >
                  {t.markAllRead}
                </button>
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(false)}
                  aria-label={t.close}
                  className="text-slate-500 hover:text-slate-900"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-slate-600">{t.noNotifications}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {notifications.map((n) => (
                  <div key={n.id} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className={`text-xs font-bold ${n.read ? 'text-slate-700' : 'text-slate-950'}`}>
                        {lang === 'ar' ? n.titleAr : n.titleFr}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{lang === 'ar' ? n.bodyAr : n.bodyFr}</p>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                      {n.createdAt.slice(0, 10)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10">
        {activeView === 'home' && (
          <div className="space-y-10">
            {/* Hero 2-column split */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                <p className="text-xs font-semibold text-[#14532D] tracking-wide">
                  {t.heroBadge}
                </p>
                <h1 className="text-2xl sm:text-4xl font-bold text-slate-950 leading-tight text-balance">
                  {t.heroTitle}
                </h1>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl">
                  {t.heroSubtitle}
                </p>

                {/* Session-aware Hero Actions: NEVER show "التسجيل مجاناً" when user is logged in */}
                <div className="flex flex-wrap items-center gap-3 pt-1">
                  {currentUser ? (
                    <>
                      <button
                        type="button"
                        data-testid="hero-browse-courses-cta"
                        onClick={() => setActiveView('courses')}
                        className="rounded-lg bg-[#14532D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#166534] transition-colors min-h-[44px] whitespace-nowrap"
                      >
                        {t.ctaBrowseCourses}
                      </button>
                      <button
                        type="button"
                        data-testid="hero-dashboard-cta"
                        onClick={() => setActiveView('admin')}
                        className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[44px] whitespace-nowrap"
                      >
                        {t.ctaDashboard}
                      </button>
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        data-testid="hero-register-cta"
                        onClick={() => openAuth('register')}
                        className="rounded-lg bg-[#14532D] px-5 py-3 text-sm font-semibold text-white hover:bg-[#166534] transition-colors min-h-[44px] whitespace-nowrap"
                      >
                        {t.ctaRegisterFree}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveView('courses')}
                        className="rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[44px] whitespace-nowrap"
                      >
                        {t.ctaBrowseCourses}
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="h-64 sm:h-80 lg:h-full min-h-[280px] overflow-hidden rounded-2xl border border-slate-200 bg-emerald-950/10">
                  <img
                    src="/src/assets/images/afriga3_hero_farmers_1796335001860.jpg"
                    alt={t.brandTagline}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>
            </section>

            {/* Full-width 4-column KPI strip */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 rounded-2xl border border-slate-200 bg-white p-5">
              <div className="space-y-1">
                <p className="text-2xl font-bold font-mono-tabular text-[#14532D]">14,800+</p>
                <p className="text-xs text-slate-600">{t.statFarmers}</p>
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold font-mono-tabular text-slate-900">{courses.length || 4}</p>
                <p className="text-xs text-slate-600">{t.statCourses}</p>
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold font-mono-tabular text-slate-900">{grants.length || 3}</p>
                <p className="text-xs text-slate-600">{t.statGrants}</p>
              </div>
              <div className="space-y-1">
                <p className="text-2xl font-bold font-mono-tabular text-slate-900">6</p>
                <p className="text-xs text-slate-600">{t.statCountries}</p>
              </div>
            </section>

            {/* Three Pillars */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <BookOpen className="w-6 h-6 text-[#14532D]" />
                  <h2 className="text-lg font-bold text-slate-900">{t.pillar1Title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{t.pillar1Desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('courses')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px]"
                >
                  {t.navCourses}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <Coins className="w-6 h-6 text-amber-700" />
                  <h2 className="text-lg font-bold text-slate-900">{t.pillar2Title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{t.pillar2Desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('funding')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px]"
                >
                  {t.navFunding}
                </button>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <Users className="w-6 h-6 text-[#14532D]" />
                  <h2 className="text-lg font-bold text-slate-900">{t.pillar3Title}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{t.pillar3Desc}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('network')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px]"
                >
                  {t.navNetwork}
                </button>
              </div>
            </section>
          </div>
        )}

        {activeView === 'courses' && (
          <CoursesSection
            lang={lang}
            courses={courses}
            currentUser={currentUser}
            onRequireAuth={() => openAuth('register')}
            onCourseUpdated={loadPublicAndUserData}
          />
        )}

        {activeView === 'funding' && (
          <FundingSection
            lang={lang}
            grants={grants}
            applications={applications}
            currentUser={currentUser}
            onRequireAuth={() => openAuth('login')}
            onApplicationSubmitted={loadPublicAndUserData}
          />
        )}

        {activeView === 'network' && (
          <NetworkSection
            lang={lang}
            members={networkMembers}
            currentUser={currentUser}
            onRequireAuth={() => openAuth('login')}
            onUpdated={loadPublicAndUserData}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboard
            lang={lang}
            currentUser={currentUser}
            applications={applications}
            onRefreshAll={loadPublicAndUserData}
            onUserChanged={(u) => setCurrentUser(u)}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white py-6 px-4 sm:px-6 text-xs text-slate-600">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <p>{t.brand} · {t.brandTagline}</p>
          <a
            href="/api/docs"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{t.apiDocsLink}</span>
          </a>
        </div>
      </footer>

      {/* Mobile Bottom Tab Bar (56px height, keeps sticky total <= 12.5% of 844px mobile viewport) */}
      <nav
        aria-label="Mobile navigation"
        className="sm:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveView(item.id)}
              className={`h-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-[#14532D]' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-full px-1">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <OfflineIndicator lang={lang} />

      <AuthModal
        open={authModalOpen}
        lang={lang}
        currentUser={currentUser}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(user) => {
          setCurrentUser(user);
          loadPublicAndUserData();
        }}
      />
    </div>
  );
}
