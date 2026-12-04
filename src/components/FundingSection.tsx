import React, { useState } from 'react';
import { CheckCircle2, FileText, Upload } from 'lucide-react';
import {
  findRegionById,
  getCountryByCode,
  getLocalizedCountryName,
  getLocalizedRegionName,
  getRegionsForCountry,
  NORTH_AFRICA_COUNTRIES,
  type SupportedLang,
} from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import { fundingAppSchema, type CountryCode, type FundingStatus } from '../shared/validation';
import { api, type ClientFundingApp, type ClientGrant, type ClientUser } from '../client/api';

interface FundingSectionProps {
  lang: SupportedLang;
  grants: ClientGrant[];
  applications: ClientFundingApp[];
  currentUser: ClientUser | null;
  onRequireAuth: () => void;
  onApplicationSubmitted: () => void;
}

const WORKFLOW_STEPS: FundingStatus[] = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW', 'APPROVED'];

export const FundingSection: React.FC<FundingSectionProps> = ({
  lang,
  grants,
  applications,
  currentUser,
  onRequireAuth,
  onApplicationSubmitted,
}) => {
  const t = getTranslations(lang);
  const [selectedGrantId, setSelectedGrantId] = useState<string>(grants[0]?.id ?? 'grn-youth-solar');
  const [projectTitle, setProjectTitle] = useState('');
  const [requestedAmount, setRequestedAmount] = useState('12000');
  const [countryCode, setCountryCode] = useState<CountryCode>(currentUser?.countryCode ?? 'DZ');
  const [regionId, setRegionId] = useState<string>(currentUser?.regionId ?? 'dz-16');
  const [summary, setSummary] = useState('');
  const [uploadedPdf, setUploadedPdf] = useState<{ fileName: string; fileUrl: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const regions = getRegionsForCountry(countryCode);

  const handleCountryChange = (code: CountryCode) => {
    setCountryCode(code);
    const list = getRegionsForCountry(code);
    setRegionId(list[0]?.id ?? '');
  };

  const handlePdfUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setUploading(true);
    try {
      const res = await api.uploadBusinessPlanPdf(file);
      setUploadedPdf(res);
    } catch (err) {
      setErrorMsg(
        (err as Error).message === 'invalid_pdf_file'
          ? (lang === 'ar' ? 'يرجى رفع ملف PDF صالح فقط.' : 'Veuillez sélectionner un fichier PDF valide.')
          : (err as Error).message,
      );
    } finally {
      setUploading(false);
    }
  };

  const handleAttachSamplePdf = () => {
    setUploadedPdf({
      fileName: 'sample-agri-business-plan.pdf',
      fileUrl: '/api/funding/sample-plan.pdf',
    });
    setErrorMsg(null);
  };

  const handleSubmit = async (submitImmediately: boolean) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);

    const payload = {
      grantId: selectedGrantId,
      projectTitle: projectTitle.trim(),
      requestedAmountUsd: Number(requestedAmount) || 0,
      countryCode,
      regionId,
      summary: summary.trim(),
      businessPlanFileName: uploadedPdf?.fileName ?? '',
      businessPlanUrl: uploadedPdf?.fileUrl ?? '',
      submitImmediately,
    };

    const parsed = fundingAppSchema.safeParse(payload);
    if (!parsed.success) {
      const key = parsed.error.issues[0]?.message || 'validation_failed';
      const dict = t.errors as Record<string, string>;
      setErrorMsg(dict[key] || key);
      return;
    }

    setSubmitting(true);
    try {
      await api.submitFundingApp(payload);
      setProjectTitle('');
      setSummary('');
      setUploadedPdf(null);
      setSuccessMsg(
        submitImmediately
          ? (lang === 'ar' ? 'تم تقديم طلب التمويل بنجاح ومتابعته مفعّلة.' : 'Votre demande de financement a été soumise.')
          : (lang === 'ar' ? 'تم حفظ المسودة بنجاح.' : 'Brouillon enregistré.'),
      );
      onApplicationSubmitted();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusLabel = (status: FundingStatus) => {
    const map: Record<FundingStatus, string> = {
      DRAFT: t.status_DRAFT,
      SUBMITTED: t.status_SUBMITTED,
      UNDER_REVIEW: t.status_UNDER_REVIEW,
      APPROVED: t.status_APPROVED,
      REJECTED: t.status_REJECTED,
    };
    return map[status];
  };

  return (
    <section className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">{t.fundingTitle}</h2>
        <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t.fundingSubtitle}</p>
      </div>

      {/* Grants Catalog */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">{t.grantsAvailable}</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {grants.map((grant) => {
            const isSelected = selectedGrantId === grant.id;
            return (
              <div
                key={grant.id}
                className={`rounded-2xl border p-5 flex flex-col justify-between transition-colors ${
                  isSelected ? 'border-[#14532D] bg-emerald-50/35' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="space-y-2">
                  <div className="text-xs text-slate-600">
                    <span>{lang === 'ar' ? grant.providerAr : grant.providerFr}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">{grant.deadline}</span>
                  </div>
                  <h4 className="text-base font-bold text-slate-900 leading-snug">
                    {lang === 'ar' ? grant.titleAr : grant.titleFr}
                  </h4>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'ar' ? grant.eligibilityAr : grant.eligibilityFr}
                  </p>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between gap-2">
                  <div className="text-xs text-slate-600">
                    <span>{t.grantBudget}: </span>
                    <span dir="ltr" className="font-mono-tabular font-bold text-slate-900">
                      ${grant.maxAmountUsd.toLocaleString('en-US')}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedGrantId(grant.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors min-h-[36px] ${
                      isSelected
                        ? 'bg-[#14532D] text-white'
                        : 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    {t.applyNow}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Application Form + Tracker Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900">{t.applyNow}</h3>

          {errorMsg && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-800">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-900">
              {successMsg}
            </div>
          )}

          <div className="min-w-0">
            <label htmlFor="fund-grant" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.grantsAvailable}
            </label>
            <select
              id="fund-grant"
              value={selectedGrantId}
              onChange={(e) => setSelectedGrantId(e.target.value)}
              className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            >
              {grants.map((g) => (
                <option key={g.id} value={g.id}>
                  {lang === 'ar' ? g.titleAr : g.titleFr}
                </option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="fund-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.projectTitle}
            </label>
            <input
              id="fund-title"
              type="text"
              value={projectTitle}
              onChange={(e) => setProjectTitle(e.target.value)}
              className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="min-w-0">
              <label htmlFor="fund-amount" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.requestedAmount}
              </label>
              <input
                id="fund-amount"
                type="number"
                dir="ltr"
                min={500}
                max={250000}
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-mono-tabular text-slate-900 focus:border-[#14532D] focus:outline-none"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="fund-country" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.country}
              </label>
              <select
                id="fund-country"
                value={countryCode}
                onChange={(e) => handleCountryChange(e.target.value as CountryCode)}
                className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
              >
                {NORTH_AFRICA_COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {getLocalizedCountryName(c, lang)}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label htmlFor="fund-region" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {t.region}
              </label>
              <select
                id="fund-region"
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
            <label htmlFor="fund-summary" className="block text-xs font-semibold text-slate-700 mb-1.5">
              {t.projectSummary}
            </label>
            <textarea
              id="fund-summary"
              rows={3}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="fund-pdf-input" className="block text-xs font-semibold text-slate-700">
              {t.businessPlanPdf}
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="fund-pdf-input"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer min-h-[44px]"
              >
                <Upload className="w-4 h-4 shrink-0" />
                <span>{uploading ? t.uploadingPdf : t.uploadPdfBtn}</span>
              </label>
              <input
                id="fund-pdf-input"
                type="file"
                accept=".pdf,application/pdf"
                onChange={handlePdfUpload}
                className="sr-only"
              />
              <button
                type="button"
                onClick={handleAttachSamplePdf}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[44px]"
              >
                {lang === 'ar' ? 'إرفاق نموذج PDF للاختبار' : 'Joindre PDF modèle'}
              </button>
            </div>
            {uploadedPdf && (
              <div className="flex items-center gap-2 text-xs font-semibold text-[#14532D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.pdfAttached}: {uploadedPdf.fileName}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(true)}
              className="flex-1 rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors min-h-[44px] whitespace-nowrap"
            >
              {t.submitApplication}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => handleSubmit(false)}
              className="rounded-lg border border-slate-300 bg-white py-2.5 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px] whitespace-nowrap"
            >
              {t.saveDraft}
            </button>
          </div>
        </div>

        {/* Applications Status Tracker */}
        <div className="lg:col-span-6 space-y-4">
          <h3 className="text-lg font-bold text-slate-900">{t.myApplications}</h3>

          {!currentUser ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3">
              <p className="text-sm text-slate-600">
                {lang === 'ar'
                  ? 'سجّل الدخول لعرض ملفات طلبات التمويل وتتبع مراحل المراجعة.'
                  : 'Connectez-vous pour consulter vos dossiers et suivre leur évaluation.'}
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] min-h-[44px]"
              >
                {t.ctaSignIn}
              </button>
            </div>
          ) : applications.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              {t.noApplications}
            </div>
          ) : (
            <div className="space-y-4">
              {applications.map((app) => {
                const country = getCountryByCode(app.countryCode);
                const region = findRegionById(app.regionId);
                const activeIdx =
                  app.status === 'REJECTED' ? 2 : WORKFLOW_STEPS.indexOf(app.status);

                return (
                  <article key={app.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="text-base font-bold text-slate-900">{app.projectTitle}</h4>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                          <span>{country ? getLocalizedCountryName(country, lang) : app.countryCode}</span>
                          {region && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{getLocalizedRegionName(region, lang)}</span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span dir="ltr" className="font-mono-tabular font-semibold text-slate-900">
                            ${app.requestedAmountUsd.toLocaleString('en-US')}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold ${
                          app.status === 'APPROVED'
                            ? 'text-emerald-800'
                            : app.status === 'REJECTED'
                              ? 'text-red-700'
                              : 'text-amber-800'
                        }`}
                      >
                        {getStatusLabel(app.status)}
                      </span>
                    </div>

                    {/* Stepper */}
                    <div className="grid grid-cols-4 gap-1.5 pt-1">
                      {WORKFLOW_STEPS.map((step, i) => {
                        const reached = i <= activeIdx;
                        const label =
                          i === 3 && app.status === 'REJECTED'
                            ? t.status_REJECTED
                            : getStatusLabel(step);
                        return (
                          <div key={step} className="space-y-1">
                            <div
                              className={`h-1.5 rounded-full ${
                                i === 3 && app.status === 'REJECTED'
                                  ? 'bg-red-600'
                                  : reached
                                    ? 'bg-[#14532D]'
                                    : 'bg-slate-200'
                              }`}
                            />
                            <p className="text-[11px] font-medium text-slate-600 truncate">{label}</p>
                          </div>
                        );
                      })}
                    </div>

                    {app.reviewerNotes && (
                      <p className="text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">
                        <span className="font-semibold">{t.reviewerNotes}: </span>
                        {app.reviewerNotes}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1 text-xs">
                      <a
                        href={app.businessPlanUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{app.businessPlanFileName}</span>
                      </a>
                      <span className="font-mono-tabular text-slate-500">
                        {app.createdAt.slice(0, 10)}
                      </span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
