import React, { useState } from 'react';
import { BookOpen, ExternalLink, FileText, Shield } from 'lucide-react';
import { getCountryByCode, getLocalizedCountryName, type SupportedLang } from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import type { FundingStatus } from '../shared/validation';
import { api, setMemoryToken, type ClientFundingApp, type ClientUser } from '../client/api';

interface AdminDashboardProps {
  lang: SupportedLang;
  currentUser: ClientUser | null;
  applications: ClientFundingApp[];
  onRefreshAll: () => void;
  onUserChanged: (user: ClientUser) => void;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  lang,
  currentUser,
  applications,
  onRefreshAll,
  onUserChanged,
}) => {
  const t = getTranslations(lang);
  const [tab, setTab] = useState<'funding' | 'courses'>('funding');
  const [titleAr, setTitleAr] = useState('');
  const [titleFr, setTitleFr] = useState('');
  const [categoryAr, setCategoryAr] = useState('الفلاحة البيولوجية');
  const [categoryFr, setCategoryFr] = useState('Agriculture biologique');
  const [instructorName, setInstructorName] = useState('');
  const [notesByApp, setNotesByApp] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<string | null>(null);

  const canManageCourses = currentUser?.role === 'TRAINER' || currentUser?.role === 'ADMIN';
  const canReviewFunding = currentUser?.role === 'PARTNER' || currentUser?.role === 'ADMIN';

  const handleQuickRole = async (role: 'TRAINER' | 'PARTNER' | 'ADMIN') => {
    const res = await api.demoLogin(role);
    setMemoryToken(res.token);
    onUserChanged(res.user);
    onRefreshAll();
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.createCourse({
        titleAr,
        titleFr,
        categoryAr,
        categoryFr,
        instructorName: instructorName || currentUser?.fullName || 'AfriGa3 Trainer',
      });
      setTitleAr('');
      setTitleFr('');
      setInstructorName('');
      setFeedback(lang === 'ar' ? 'تم نشر الدورة الجديدة بنجاح.' : 'Nouveau cours publié avec succès.');
      onRefreshAll();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  const handleStatusChange = async (appId: string, status: FundingStatus) => {
    setFeedback(null);
    try {
      await api.transitionFundingStatus(appId, status, notesByApp[appId] || '');
      setFeedback(lang === 'ar' ? 'تم تحديث حالة الطلب وإشعار صاحب المشروع.' : 'Statut mis à jour et candidat notifié.');
      onRefreshAll();
    } catch (err) {
      setFeedback((err as Error).message);
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t.adminTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t.adminSubtitle}</p>
        </div>

        <a
          href="/api/docs"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <ExternalLink className="w-4 h-4" />
          <span>{t.apiDocsLink}</span>
        </a>
      </div>

      {/* RBAC Role Banner & Quick Switcher */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Shield className="w-5 h-5 text-[#14532D] shrink-0" />
          <div className="text-sm">
            <span className="text-slate-600">
              {lang === 'ar' ? 'الدور الحالي (RBAC): ' : 'Rôle actif (RBAC) : '}
            </span>
            <span className="font-mono-tabular font-bold text-slate-900">
              {currentUser?.role || 'GUEST'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleQuickRole('TRAINER')}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 min-h-[38px]"
          >
            {t.demoTrainer}
          </button>
          <button
            type="button"
            onClick={() => handleQuickRole('PARTNER')}
            className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 min-h-[38px]"
          >
            {t.demoPartner}
          </button>
          <button
            type="button"
            onClick={() => handleQuickRole('ADMIN')}
            className="rounded-lg border border-[#14532D] bg-[#14532D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] min-h-[38px]"
          >
            {t.demoAdmin}
          </button>
        </div>
      </div>

      {feedback && (
        <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900">
          {feedback}
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('funding')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'funding' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {t.adminFundingTab}
        </button>
        <button
          type="button"
          onClick={() => setTab('courses')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
            tab === 'courses' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {t.adminCoursesTab}
        </button>
      </div>

      {tab === 'funding' && (
        <div className="space-y-4">
          {!canReviewFunding ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              {lang === 'ar'
                ? 'مراجعة ملفات التمويل مخصصة لحسابات الشركاء الممولين (PARTNER) أو الإدارة (ADMIN).'
                : 'La revue des financements est réservée aux rôles PARTNER ou ADMIN.'}
            </div>
          ) : applications.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
              {t.noApplications}
            </div>
          ) : (
            applications.map((app) => {
              const country = getCountryByCode(app.countryCode);
              return (
                <article key={app.id} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">{app.projectTitle}</h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>{app.applicantName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{country ? getLocalizedCountryName(country, lang) : app.countryCode}</span>
                        <span aria-hidden="true">·</span>
                        <span dir="ltr" className="font-mono-tabular font-semibold text-slate-900">
                          ${app.requestedAmountUsd.toLocaleString('en-US')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular font-bold text-[#14532D]">{app.status}</span>
                      </div>
                    </div>

                    <a
                      href={app.businessPlanUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline shrink-0"
                    >
                      <FileText className="w-4 h-4" />
                      <span>{t.viewPdf}</span>
                    </a>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{app.summary}</p>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                    <div className="sm:col-span-6 min-w-0">
                      <input
                        type="text"
                        placeholder={t.reviewerNotes}
                        value={notesByApp[app.id] ?? app.reviewerNotes ?? ''}
                        onChange={(e) => setNotesByApp((prev) => ({ ...prev, [app.id]: e.target.value }))}
                        className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#14532D] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-6 flex flex-wrap items-center gap-2">
                      {app.status === 'SUBMITTED' && (
                        <button
                          type="button"
                          onClick={() => handleStatusChange(app.id, 'UNDER_REVIEW')}
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 min-h-[38px]"
                        >
                          {t.moveToReview}
                        </button>
                      )}
                      {(app.status === 'SUBMITTED' || app.status === 'UNDER_REVIEW') && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, 'APPROVED')}
                            className="rounded-lg bg-[#14532D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534] min-h-[38px]"
                          >
                            {t.approveBtn}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(app.id, 'REJECTED')}
                            className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-semibold text-red-800 hover:bg-red-100 min-h-[38px]"
                          >
                            {t.rejectBtn}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      )}

      {tab === 'courses' && (
        <div>
          {!canManageCourses ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
              {lang === 'ar'
                ? 'إدارة ونشر الدورات مخصصة للمكونين (TRAINER) أو الإدارة (ADMIN).'
                : 'La création de cours est réservée aux rôles TRAINER ou ADMIN.'}
            </div>
          ) : (
            <form onSubmit={handleCreateCourse} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-4 max-w-2xl">
              <div className="flex items-center gap-2 text-base font-bold text-slate-900">
                <BookOpen className="w-5 h-5 text-[#14532D]" />
                <h3>{t.adminCreateCourse}</h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label htmlFor="adm-title-ar" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.courseTitleAr}
                  </label>
                  <input
                    id="adm-title-ar"
                    type="text"
                    required
                    value={titleAr}
                    onChange={(e) => setTitleAr(e.target.value)}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="adm-title-fr" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.courseTitleFr}
                  </label>
                  <input
                    id="adm-title-fr"
                    type="text"
                    dir="ltr"
                    required
                    value={titleFr}
                    onChange={(e) => setTitleFr(e.target.value)}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label htmlFor="adm-cat" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.courseCategory}
                  </label>
                  <input
                    id="adm-cat"
                    type="text"
                    value={lang === 'ar' ? categoryAr : categoryFr}
                    onChange={(e) => (lang === 'ar' ? setCategoryAr(e.target.value) : setCategoryFr(e.target.value))}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="adm-inst" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    {t.courseInstructor}
                  </label>
                  <input
                    id="adm-inst"
                    type="text"
                    value={instructorName}
                    onChange={(e) => setInstructorName(e.target.value)}
                    placeholder={currentUser?.fullName}
                    className="w-full max-w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#14532D] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="rounded-lg bg-[#14532D] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] min-h-[44px]"
              >
                {t.createCourseBtn}
              </button>
            </form>
          )}
        </div>
      )}
    </section>
  );
};
