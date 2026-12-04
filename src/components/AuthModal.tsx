import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, PhoneCall, ShieldCheck, X } from 'lucide-react';
import {
  getCountryByCode,
  getLocalizedCountryName,
  getLocalizedRegionName,
  getRegionsForCountry,
  NORTH_AFRICA_COUNTRIES,
  type SupportedLang,
} from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import {
  completeProfileSchema,
  getMaxBirthDate,
  MIN_BIRTH_YEAR,
  normalizePhoneInput,
  registerSchema,
  type CountryCode,
  type UserRole,
} from '../shared/validation';
import { api, setMemoryToken, type ClientUser } from '../client/api';

interface AuthModalProps {
  open: boolean;
  lang: SupportedLang;
  currentUser: ClientUser | null;
  initialMode?: 'register' | 'login' | 'otp' | 'complete-profile';
  onClose: () => void;
  onAuthenticated: (user: ClientUser) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  lang,
  currentUser,
  initialMode = 'register',
  onClose,
  onAuthenticated,
}) => {
  const t = getTranslations(lang);
  const [mode, setMode] = useState<'register' | 'login' | 'otp' | 'complete-profile' | 'google-signin'>(initialMode);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Registration & profile state
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [countryCode, setCountryCode] = useState<CountryCode>('DZ');
  const [regionId, setRegionId] = useState<string>('dz-16');
  const [localPhone, setLocalPhone] = useState('');
  const [birthDate, setBirthDate] = useState('2000-05-15');
  const [farmSpecialty, setFarmSpecialty] = useState('');

  // Login state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Google Sign-In state
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleName, setGoogleName] = useState('');
  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

  // OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpPreview, setOtpPreview] = useState<string | null>(null);
  const [otpRemaining, setOtpRemaining] = useState<number | null>(null);
  const [otpSuccess, setOtpSuccess] = useState(false);

  const maxBirthDate = getMaxBirthDate();
  const minBirthDate = `${MIN_BIRTH_YEAR}-01-01`;
  const selectedCountry = getCountryByCode(countryCode) ?? NORTH_AFRICA_COUNTRIES[0];
  const regions = getRegionsForCountry(countryCode);

  const prevOpenRef = useRef(false);

  useEffect(() => {
    const justOpened = open && !prevOpenRef.current;
    prevOpenRef.current = open;
    if (justOpened) {
      setErrorMsg(null);
      if (currentUser && !currentUser.profileCompleted) {
        setMode('complete-profile');
        setFullName(currentUser.fullName);
      } else if (currentUser && !currentUser.phoneVerified && initialMode === 'otp') {
        setMode('otp');
        setOtpPhone(currentUser.phone || '');
      } else {
        setMode(initialMode);
      }
    }
  }, [open, initialMode, currentUser]);

  useEffect(() => {
    if (!open || mode !== 'google-signin' || !googleClientId || !googleBtnRef.current) return;
    const renderGoogleButton = () => {
      const gsi = (window as unknown as {
        google?: {
          accounts?: {
            id?: {
              initialize: (opts: { client_id: string; callback: (resp: { credential: string }) => void }) => void;
              renderButton: (el: HTMLElement, opts: Record<string, string>) => void;
            };
          };
        };
      }).google?.accounts?.id;
      if (!gsi || !googleBtnRef.current) return;
      gsi.initialize({
        client_id: googleClientId,
        callback: async (resp: { credential: string }) => {
          setErrorMsg(null);
          setLoading(true);
          try {
            const res = await api.googleSignIn({ credential: resp.credential });
            setMemoryToken(res.token);
            onAuthenticated(res.user);
            if (!res.user.profileCompleted) {
              setFullName(res.user.fullName);
              setMode('complete-profile');
            } else {
              onClose();
            }
          } catch (err) {
            setErrorMsg((err as Error).message);
          } finally {
            setLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = '';
      gsi.renderButton(googleBtnRef.current, { theme: 'outline', size: 'large', width: '320' });
    };

    if ((window as unknown as { google?: unknown }).google) {
      renderGoogleButton();
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    document.head.appendChild(script);
  }, [open, mode, googleClientId, onAuthenticated, onClose]);

  if (!open) return null;

  const handleCountryChange = (nextCode: CountryCode) => {
    setCountryCode(nextCode);
    const nextRegions = getRegionsForCountry(nextCode);
    setRegionId(nextRegions[0]?.id ?? '');
  };

  const translateError = (key: string) => {
    const dict = t.errors as Record<string, string>;
    return dict[key] || key;
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const fullPhone = normalizePhoneInput(selectedCountry.dialCode, localPhone);
    const payload = {
      fullName: fullName.trim(),
      email: email.trim(),
      password,
      countryCode,
      regionId,
      phone: fullPhone,
      birthDate,
      farmSpecialty: farmSpecialty.trim(),
    };

    const parsed = registerSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(translateError(parsed.error.issues[0]?.message || 'validation_failed'));
      return;
    }

    setLoading(true);
    try {
      const res = await api.register(payload);
      setMemoryToken(res.token);
      onAuthenticated(res.user);
      setOtpPhone(res.user.phone || fullPhone);
      setOtpSuccess(false);
      setOtpPreview(null);
      setMode('otp');
    } catch (err) {
      const e2 = err as Error & { issues?: Array<{ message: string }> };
      if (e2.message === 'email_exists') {
        setErrorMsg(lang === 'ar' ? 'هذا البريد الإلكتروني مسجل مسبقاً.' : 'Cet e-mail est déjà enregistré.');
      } else if (e2.issues?.[0]?.message) {
        setErrorMsg(translateError(e2.issues[0].message));
      } else {
        setErrorMsg(e2.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await api.login({ email: loginEmail.trim(), password: loginPassword });
      setMemoryToken(res.token);
      onAuthenticated(res.user);
      if (!res.user.profileCompleted) {
        setFullName(res.user.fullName);
        setMode('complete-profile');
      } else {
        onClose();
      }
    } catch {
      setErrorMsg(lang === 'ar' ? 'البريد الإلكتروني أو كلمة المرور غير صحيحة.' : 'E-mail ou mot de passe incorrect.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenGoogleFlow = () => {
    setErrorMsg(null);
    setMode('google-signin');
  };

  const handleGoogleFallbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await api.googleSignIn({
        email: googleEmail.trim(),
        fullName: googleName.trim() || undefined,
      });
      setMemoryToken(res.token);
      onAuthenticated(res.user);
      if (!res.user.profileCompleted) {
        setFullName(res.user.fullName);
        setMode('complete-profile');
      } else {
        onClose();
      }
    } catch (err) {
      setErrorMsg(translateError((err as Error).message));
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const fullPhone = normalizePhoneInput(selectedCountry.dialCode, localPhone);
    const payload = {
      fullName: fullName.trim(),
      countryCode,
      regionId,
      phone: fullPhone,
      birthDate,
      farmSpecialty: farmSpecialty.trim(),
    };
    const parsed = completeProfileSchema.safeParse(payload);
    if (!parsed.success) {
      setErrorMsg(translateError(parsed.error.issues[0]?.message || 'validation_failed'));
      return;
    }
    setLoading(true);
    try {
      const res = await api.completeProfile(payload);
      onAuthenticated(res.user);
      setOtpPhone(res.user.phone || fullPhone);
      setMode('otp');
    } catch (err) {
      const e2 = err as Error & { issues?: Array<{ message: string }> };
      setErrorMsg(e2.issues?.[0]?.message ? translateError(e2.issues[0].message) : e2.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role: UserRole) => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await api.demoLogin(role);
      setMemoryToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg(null);
    setLoading(true);
    try {
      const targetPhone = otpPhone || currentUser?.phone || normalizePhoneInput(selectedCountry.dialCode, localPhone);
      const res = await api.sendOtp(targetPhone);
      setOtpRemaining(res.remainingAttempts);
      if (res.previewCode) {
        setOtpPreview(res.previewCode);
      }
    } catch (err) {
      const e2 = err as Error & { status?: number };
      if (e2.status === 429 || e2.message === 'otp_rate_limit') {
        setErrorMsg(t.otpRateLimitHit);
      } else {
        setErrorMsg(translateError(e2.message));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setLoading(true);
    try {
      const targetPhone = otpPhone || currentUser?.phone || '';
      const res = await api.verifyOtp(targetPhone, otpCode.trim());
      if (res.user) {
        onAuthenticated(res.user);
      }
      setOtpSuccess(true);
    } catch (err) {
      const msg = (err as Error).message;
      setErrorMsg(
        msg === 'otp_expired'
          ? (lang === 'ar' ? 'انتهت صلاحية الرمز (5 دقائق). أعد الإرسال.' : 'Code expiré (5 min). Veuillez renvoyer.')
          : msg === 'otp_mismatch'
            ? (lang === 'ar' ? 'رمز التحقق غير صحيح.' : 'Code de vérification incorrect.')
            : translateError(msg),
      );
    } finally {
      setLoading(false);
    }
  };

  const renderCountryRegionPhoneDob = () => (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="min-w-0">
          <label htmlFor="auth-country" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.country}
          </label>
          <select
            id="auth-country"
            value={countryCode}
            onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
            className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
          >
            {NORTH_AFRICA_COUNTRIES.map((c) => (
              <option key={c.code} value={c.code}>
                {getLocalizedCountryName(c, lang)} ({`\u2066${c.dialCode}\u2069`})
              </option>
            ))}
          </select>
        </div>

        <div className="min-w-0">
          <label htmlFor="auth-region" className="block text-xs font-semibold text-slate-700 mb-1.5">
            {t.region}
          </label>
          <select
            id="auth-region"
            value={regionId}
            onChange={(e) => setRegionId(e.target.value)}
            className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
          >
            {regions.map((r) => (
              <option key={r.id} value={r.id}>
                {getLocalizedRegionName(r, lang)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="min-w-0">
        <label htmlFor="auth-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.phoneLabel}
        </label>
        <div
          dir="ltr"
          className="flex items-stretch w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white overflow-hidden focus-within:border-[#14532D]"
        >
          <span
            data-testid="dial-code-badge"
            className="inline-flex items-center px-3 bg-slate-100 border-e border-slate-300 text-sm font-mono-tabular font-semibold text-slate-800 shrink-0"
          >
            {selectedCountry.dialCode}
          </span>
          <input
            id="auth-phone"
            type="tel"
            dir="ltr"
            inputMode="numeric"
            required
            value={localPhone}
            onChange={(e) => setLocalPhone(e.target.value)}
            placeholder={t.phonePlaceholder}
            className="w-full max-w-full min-w-0 px-3 py-2.5 text-sm font-mono-tabular text-slate-900 bg-white focus:outline-none"
          />
        </div>
      </div>

      <div className="min-w-0">
        <label htmlFor="auth-dob" className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.birthDate}
        </label>
        <input
          id="auth-dob"
          type="date"
          dir="ltr"
          required
          min={minBirthDate}
          max={maxBirthDate}
          value={birthDate}
          onChange={(e) => setBirthDate(e.target.value)}
          className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-[#14532D] focus:outline-none"
        />
        <p className="mt-1 text-xs text-slate-600">{t.birthDateHint}</p>
      </div>

      <div className="min-w-0">
        <label htmlFor="auth-specialty" className="block text-xs font-semibold text-slate-700 mb-1.5">
          {t.specialty}
        </label>
        <input
          id="auth-specialty"
          type="text"
          required
          value={farmSpecialty}
          onChange={(e) => setFarmSpecialty(e.target.value)}
          placeholder={t.specialtyPlaceholder}
          className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
        />
      </div>
    </>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === 'register' ? t.authRegisterTab : mode === 'login' ? t.authLoginTab : t.otpTitle}
        className="w-full max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white border border-slate-200 shadow-2xl p-5 sm:p-6"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="min-w-0">
            <h2 className="text-lg font-bold text-slate-900 truncate">
              {mode === 'otp'
                ? t.otpTitle
                : mode === 'complete-profile'
                  ? t.authCompleteProfileTitle
                  : mode === 'login'
                    ? t.authLoginTab
                    : t.authRegisterTab}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {(mode === 'register' || mode === 'login') && (
          <div className="mt-4 grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMode('register');
              }}
              className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.authRegisterTab}
            </button>
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setMode('login');
              }}
              className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {t.authLoginTab}
            </button>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
            {errorMsg}
          </div>
        )}

        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="mt-4 space-y-3.5">
            <div className="min-w-0">
              <label htmlFor="reg-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.fullName}
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.email}
                </label>
                <input
                  id="reg-email"
                  type="email"
                  dir="ltr"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="reg-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.password}
                </label>
                <input
                  id="reg-password"
                  type="password"
                  dir="ltr"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>
            </div>

            {renderCountryRegionPhoneDob()}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#14532D] py-3 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors disabled:opacity-60 min-h-[44px]"
            >
              {t.submitRegister}
            </button>

            <button
              type="button"
              onClick={handleOpenGoogleFlow}
              disabled={loading}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[44px]"
            >
              {t.authGoogleBtn}
            </button>
          </form>
        )}

        {mode === 'login' && (
          <div className="mt-4 space-y-4">
            <form onSubmit={handleLoginSubmit} className="space-y-3.5">
              <div className="min-w-0">
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.email}
                </label>
                <input
                  id="login-email"
                  type="email"
                  dir="ltr"
                  required
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {t.password}
                </label>
                <input
                  id="login-password"
                  type="password"
                  dir="ltr"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-lg bg-[#14532D] py-3 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors disabled:opacity-60 min-h-[44px]"
              >
                {t.submitLogin}
              </button>
            </form>

            <button
              type="button"
              onClick={handleOpenGoogleFlow}
              disabled={loading}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 transition-colors min-h-[44px]"
            >
              {t.authGoogleBtn}
            </button>

            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs font-semibold text-slate-600 mb-2.5">{t.quickDemoTitle}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(
                  [
                    ['FARMER', t.demoFarmer],
                    ['TRAINER', t.demoTrainer],
                    ['PARTNER', t.demoPartner],
                    ['ADMIN', t.demoAdmin],
                  ] as const
                ).map(([role, label]) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => handleDemoLogin(role)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 text-start transition-colors min-h-[40px]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {mode === 'google-signin' && (
          <div className="mt-4 space-y-4">
            {googleClientId ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'ar'
                    ? 'اختر حساب Google الخاص بك للمتابعة وإكمال ملفك الفلاحي.'
                    : 'Choisissez votre compte Google pour continuer.'}
                </p>
                <div ref={googleBtnRef} className="flex justify-center py-2" />
              </div>
            ) : (
              <form onSubmit={handleGoogleFallbackSubmit} className="space-y-3.5">
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'ar'
                    ? 'أدخل بريدك الإلكتروني على Google واسمك للمتابعة (أو أضف VITE_GOOGLE_CLIENT_ID في إعدادات Vercel لتفعيل نافذة Google الرسمية).'
                    : 'Saisissez votre adresse Google et votre nom pour continuer (ou configurez VITE_GOOGLE_CLIENT_ID sur Vercel pour Google OAuth officiel).'}
                </p>
                <div className="min-w-0">
                  <label htmlFor="google-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.email}
                  </label>
                  <input
                    id="google-email"
                    type="email"
                    dir="ltr"
                    required
                    placeholder="name@gmail.com"
                    value={googleEmail}
                    onChange={(e) => setGoogleEmail(e.target.value)}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="google-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.fullName}
                  </label>
                  <input
                    id="google-name"
                    type="text"
                    required
                    value={googleName}
                    onChange={(e) => setGoogleName(e.target.value)}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[#14532D] py-3 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors disabled:opacity-60 min-h-[44px]"
                >
                  {t.authGoogleBtn}
                </button>
              </form>
            )}
            <button
              type="button"
              onClick={() => setMode('register')}
              className="w-full rounded-lg border border-slate-300 bg-white py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 min-h-[40px]"
            >
              {lang === 'ar' ? 'العودة إلى التسجيل' : 'Retour à l’inscription'}
            </button>
          </div>
        )}

        {mode === 'complete-profile' && (
          <form onSubmit={handleCompleteProfile} className="mt-4 space-y-3.5">
            <p className="text-xs text-slate-600 leading-relaxed">{t.authCompleteProfileDesc}</p>
            <div className="min-w-0">
              <label htmlFor="cp-fullname" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.fullName}
              </label>
              <input
                id="cp-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            {renderCountryRegionPhoneDob()}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#14532D] py-3 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors disabled:opacity-60 min-h-[44px]"
            >
              {t.submitCompleteProfile}
            </button>
          </form>
        )}

        {mode === 'otp' && (
          <div className="mt-4 space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">{t.otpSubtitle}</p>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <PhoneCall className="w-4 h-4 text-[#14532D] shrink-0" />
                <span dir="ltr" className="text-sm font-mono-tabular font-semibold text-slate-900 truncate">
                  {otpPhone || currentUser?.phone || '+213...'}
                </span>
              </div>
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={loading}
                className="rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0 min-h-[40px]"
              >
                {otpPreview ? t.otpResendBtn : t.otpSendBtn}
              </button>
            </div>

            {otpPreview && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                <span className="font-semibold">
                  {lang === 'ar' ? 'رمز الاختبار المرسل (Sandbox SMS): ' : 'Code SMS (Sandbox) : '}
                </span>
                <span dir="ltr" data-testid="otp-preview-code" className="font-mono-tabular font-bold">
                  {otpPreview}
                </span>
                {otpRemaining !== null && (
                  <span className="ms-2 text-amber-800">
                    ({lang === 'ar' ? `المحاولات المتبقية: ${otpRemaining}` : `Restant : ${otpRemaining}`})
                  </span>
                )}
              </div>
            )}

            {otpSuccess ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
                <p className="text-sm font-bold text-emerald-950">{t.otpVerified}</p>
                <button
                  type="button"
                  onClick={onClose}
                  className="w-full rounded-lg bg-[#14532D] py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
                >
                  {t.close}
                </button>
              </div>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <div className="min-w-0">
                  <label htmlFor="otp-code-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.otpCodeLabel}
                  </label>
                  <input
                    id="otp-code-input"
                    type="text"
                    dir="ltr"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    placeholder="123456"
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-center text-base font-mono-tabular tracking-widest text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={loading}
                    className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#166534] min-h-[44px]"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{t.otpVerifyBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 min-h-[44px]"
                  >
                    {t.close}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
