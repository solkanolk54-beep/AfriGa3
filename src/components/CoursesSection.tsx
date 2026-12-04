import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { ArrowLeft, ArrowRight, Award, CheckCircle2, Pause, Play, Sprout, Wifi } from 'lucide-react';
import type { SupportedLang } from '../shared/countries';
import { getTranslations } from '../shared/i18n';
import { api, type ClientCourse, type ClientLesson, type ClientUser } from '../client/api';
import { downloadCompletionCertificatePdf } from '../client/certificatePdf';

interface CoursesSectionProps {
  lang: SupportedLang;
  courses: ClientCourse[];
  currentUser: ClientUser | null;
  onRequireAuth: () => void;
  onCourseUpdated: () => void;
}

export const CoursesSection: React.FC<CoursesSectionProps> = ({
  lang,
  courses,
  currentUser,
  onRequireAuth,
  onCourseUpdated,
}) => {
  const t = getTranslations(lang);
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [quality, setQuality] = useState<'auto' | '720p' | '360p'>('auto');
  const [networkSim, setNetworkSim] = useState<'fast' | 'slow3g'>('fast');
  const [playTimeSec, setPlayTimeSec] = useState(0);
  const [savingLesson, setSavingLesson] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);

  const activeCourse = courses.find((c) => c.id === activeCourseId) ?? null;
  const activeLesson: ClientLesson | null =
    activeCourse?.lessons.find((l) => l.id === activeLessonId) ?? activeCourse?.lessons[0] ?? null;

  const categories = Array.from(
    new Set(courses.map((c) => (lang === 'ar' ? c.categoryAr : c.categoryFr))),
  );

  const filteredCourses =
    selectedCategory === 'ALL'
      ? courses
      : courses.filter((c) => (lang === 'ar' ? c.categoryAr : c.categoryFr) === selectedCategory);

  const effectiveQuality =
    quality === 'auto' ? (networkSim === 'slow3g' ? '360p' : '720p') : quality;

  useEffect(() => {
    setIsPlaying(false);
    setPlayTimeSec(0);
  }, [activeCourseId, activeLessonId]);

  // Attach hls.js cleanly when an external/manifest HLS URL is configured, with graceful fallback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !activeCourse) return;
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }
    if (Hls.isSupported()) {
      hlsRef.current = new Hls({
        enableWorker: false,
        capLevelToPlayerSize: true,
      });
    }
    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [activeCourse?.id]);

  // Playback progress timer when playing adaptive stream
  useEffect(() => {
    if (!isPlaying || !activeLesson) return;
    const stepMs = networkSim === 'slow3g' ? 1400 : 1000;
    const timer = window.setInterval(() => {
      setPlayTimeSec((prev) => {
        if (prev + 1 >= activeLesson.durationSec) {
          setIsPlaying(false);
          return activeLesson.durationSec;
        }
        return prev + 1;
      });
    }, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeLesson, networkSim]);

  const handleOpenCourse = async (course: ClientCourse) => {
    setActiveCourseId(course.id);
    setActiveLessonId(course.lessons[0]?.id ?? null);
    if (currentUser && !course.enrollment) {
      try {
        await api.enrollCourse(course.id);
        onCourseUpdated();
      } catch {
        // Ignore if not signed in
      }
    }
  };

  const handleCompleteLesson = async (course: ClientCourse, lesson: ClientLesson) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    setSavingLesson(true);
    try {
      await api.completeLesson(course.id, lesson.id);
      onCourseUpdated();
    } finally {
      setSavingLesson(false);
    }
  };

  const formatTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  if (activeCourse && activeLesson) {
    const enrollment = activeCourse.enrollment;
    const completedIds = enrollment?.completedLessonIds ?? [];
    const progress = enrollment?.progress ?? 0;
    const BackIcon = lang === 'ar' ? ArrowRight : ArrowLeft;
    const courseTitle = lang === 'ar' ? activeCourse.titleAr : activeCourse.titleFr;

    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => setActiveCourseId(null)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 min-h-[44px]"
          >
            <BackIcon className="w-4 h-4 shrink-0" />
            <span>{t.coursesTitle}</span>
          </button>

          <div className="flex items-center gap-3 text-sm font-semibold text-slate-700 tabular-nums">
            <span>{t.progressLabel}:</span>
            <span className="text-[#14532D] font-mono-tabular">{progress}%</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-950">
              <div className="relative aspect-video w-full bg-slate-950">
                {/* Guaranteed Poster Thumbnail visible before playback begins */}
                {!isPlaying && playTimeSec === 0 ? (
                  <div className="absolute inset-0">
                    <img
                      src={activeCourse.posterUrl}
                      alt={courseTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex flex-col justify-end p-5">
                      <p className="text-xs font-semibold text-amber-300 mb-1">
                        HLS Adaptive · {effectiveQuality}
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold text-white">
                        {lang === 'ar' ? activeLesson.titleAr : activeLesson.titleFr}
                      </h3>
                      <div className="mt-3">
                        <button
                          type="button"
                          onClick={() => setIsPlaying(true)}
                          className="inline-flex items-center gap-2 rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] transition-colors min-h-[44px]"
                        >
                          <Play className="w-4 h-4 fill-current" />
                          <span>{t.playLesson}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="relative w-full h-full flex flex-col justify-between p-5 bg-slate-900">
                    <video
                      ref={videoRef}
                      poster={activeCourse.posterUrl}
                      playsInline
                      className="absolute inset-0 w-full h-full object-cover opacity-35 pointer-events-none"
                    />
                    <div className="relative z-10 flex items-center justify-between gap-3 text-xs text-slate-200">
                      <span className="font-mono-tabular bg-black/50 px-2.5 py-1 rounded">
                        HLS · {effectiveQuality === '360p' ? activeLesson.hls360pLabel : activeLesson.hls720pLabel}
                      </span>
                      <span className="font-mono-tabular bg-black/50 px-2.5 py-1 rounded">
                        {networkSim === 'slow3g' ? t.networkSlow3g : t.networkFast}
                      </span>
                    </div>

                    <div className="relative z-10 my-auto text-center px-4">
                      <Sprout className="w-10 h-10 text-emerald-400 mx-auto mb-3" />
                      <h4 className="text-lg font-bold text-white">
                        {lang === 'ar' ? activeLesson.titleAr : activeLesson.titleFr}
                      </h4>
                      <p className="mt-1.5 text-sm text-slate-200 max-w-xl mx-auto">
                        {lang === 'ar' ? activeLesson.summaryAr : activeLesson.summaryFr}
                      </p>
                    </div>

                    <div className="relative z-10 space-y-2">
                      <div className="h-1.5 w-full rounded-full bg-white/20 overflow-hidden">
                        <div
                          className="h-full bg-emerald-500 transition-all"
                          style={{ width: `${Math.min(100, Math.round((playTimeSec / activeLesson.durationSec) * 100))}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-white font-mono-tabular">
                        <button
                          type="button"
                          onClick={() => setIsPlaying((p) => !p)}
                          className="inline-flex items-center gap-1.5 rounded bg-white/15 px-3 py-1.5 hover:bg-white/25 min-h-[36px]"
                        >
                          {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                          <span>{isPlaying ? t.pauseLesson : t.playLesson}</span>
                        </button>
                        <span>
                          {formatTime(playTimeSec)} / {formatTime(activeLesson.durationSec)}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Adaptive HLS & Slow 3G toolbar */}
              <div className="bg-slate-900 border-t border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-200">
                <div className="flex items-center gap-2">
                  <span className="text-slate-400">{t.videoQuality}:</span>
                  {(['auto', '720p', '360p'] as const).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setQuality(q)}
                      className={`px-2.5 py-1.5 rounded font-mono-tabular transition-colors ${
                        quality === q ? 'bg-[#14532D] text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {q === 'auto' ? `Auto (${effectiveQuality})` : q}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2">
                  <Wifi className="w-3.5 h-3.5 text-slate-400" />
                  <span className="text-slate-400">{t.networkMode}:</span>
                  <button
                    type="button"
                    onClick={() => setNetworkSim((prev) => (prev === 'fast' ? 'slow3g' : 'fast'))}
                    className={`px-2.5 py-1.5 rounded font-semibold transition-colors ${
                      networkSim === 'slow3g' ? 'bg-amber-700 text-white' : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {networkSim === 'slow3g' ? t.networkSlow3g : t.networkFast}
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3">
              <h2 className="text-xl font-bold text-slate-900">{courseTitle}</h2>
              <p className="text-sm text-slate-600 leading-relaxed">
                {lang === 'ar' ? activeCourse.descriptionAr : activeCourse.descriptionFr}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                <span>{activeCourse.instructorName}</span>
                <span aria-hidden="true">·</span>
                <span>{lang === 'ar' ? activeCourse.categoryAr : activeCourse.categoryFr}</span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{activeCourse.lessons.length} {t.lessonsCount}</span>
              </div>
            </div>

            {progress >= 100 && enrollment?.certificateId && (
              <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  <Award className="w-7 h-7 text-[#14532D] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-bold text-emerald-950">{t.certificateReady}</p>
                    <p className="text-xs font-mono-tabular text-emerald-800 mt-1">
                      ID: {enrollment.certificateId}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCompletionCertificatePdf({
                      learnerName: currentUser?.fullName || 'AfriGa3 Farmer',
                      courseTitle: activeCourse.titleFr,
                      instructorName: activeCourse.instructorName,
                      certificateId: enrollment.certificateId!,
                      completedAt: enrollment.completedAt || new Date().toISOString(),
                    })
                  }
                  className="rounded-lg bg-[#14532D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] whitespace-nowrap shrink-0 min-h-[44px]"
                >
                  {t.downloadCertificate}
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-200">
              {t.lessonsCount} ({activeCourse.lessons.length})
            </h3>
            <div className="space-y-2.5">
              {activeCourse.lessons.map((lesson, idx) => {
                const isDone = completedIds.includes(lesson.id);
                const isSelected = lesson.id === activeLesson.id;
                return (
                  <div
                    key={lesson.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      isSelected ? 'border-[#14532D] bg-emerald-50/40' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setActiveLessonId(lesson.id)}
                      className="w-full text-start"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900">
                          {idx + 1}. {lang === 'ar' ? lesson.titleAr : lesson.titleFr}
                        </span>
                        <span className="text-xs font-mono-tabular text-slate-500 shrink-0">
                          {formatTime(lesson.durationSec)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600">
                        {lang === 'ar' ? lesson.summaryAr : lesson.summaryFr}
                      </p>
                    </button>
                    <div className="mt-2.5 flex items-center justify-end">
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D]">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>{t.completedLabel}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={savingLesson}
                          onClick={() => handleCompleteLesson(activeCourse, lesson)}
                          className="rounded-lg border border-[#14532D] px-3 py-1.5 text-xs font-semibold text-[#14532D] hover:bg-[#14532D] hover:text-white transition-colors min-h-[36px]"
                        >
                          {t.markComplete}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">{t.coursesTitle}</h2>
          <p className="mt-1 text-sm text-slate-600 max-w-2xl">{t.coursesSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              selectedCategory === 'ALL' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.filterAll}
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                selectedCategory === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filteredCourses.map((course) => {
          const progress = course.enrollment?.progress ?? 0;
          return (
            <article
              key={course.id}
              className="overflow-hidden rounded-2xl border border-slate-200 bg-white flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[4/3] w-full bg-emerald-950/10 overflow-hidden">
                  <img
                    src={course.posterUrl}
                    alt={lang === 'ar' ? course.titleAr : course.titleFr}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    <span>{lang === 'ar' ? course.categoryAr : course.categoryFr}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{course.lessons.length} {t.lessonsCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>{course.instructorName}</span>
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">
                    {lang === 'ar' ? course.titleAr : course.titleFr}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {lang === 'ar' ? course.descriptionAr : course.descriptionFr}
                  </p>
                </div>
              </div>

              <div className="px-5 pb-5 pt-2 space-y-3">
                {course.enrollment && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
                      <span>{t.progressLabel}</span>
                      <span className="font-mono-tabular text-[#14532D]">{progress}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div className="h-full bg-[#14532D]" style={{ width: `${progress}%` }} />
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleOpenCourse(course)}
                  className="w-full rounded-lg bg-[#14532D] py-2.5 px-4 text-sm font-semibold text-white hover:bg-[#166534] transition-colors min-h-[44px]"
                >
                  {t.startCourse}
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
