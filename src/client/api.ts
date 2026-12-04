import type { CountryCode, FundingStatus, UserRole } from '../shared/validation';

export interface ClientUser {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  countryCode: CountryCode | null;
  regionId: string | null;
  phone: string | null;
  phoneVerified: boolean;
  birthDate: string | null;
  farmSpecialty: string | null;
  authProvider: 'LOCAL' | 'GOOGLE';
  profileCompleted: boolean;
  createdAt: string;
}

export interface ClientLesson {
  id: string;
  titleAr: string;
  titleFr: string;
  durationSec: number;
  summaryAr: string;
  summaryFr: string;
  hls360pLabel: string;
  hls720pLabel: string;
}

export interface ClientEnrollment {
  userId: string;
  courseId: string;
  completedLessonIds: string[];
  progress: number;
  certificateId: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface ClientCourse {
  id: string;
  titleAr: string;
  titleFr: string;
  descriptionAr: string;
  descriptionFr: string;
  categoryAr: string;
  categoryFr: string;
  instructorName: string;
  posterUrl: string;
  durationHours: number;
  lessons: ClientLesson[];
  enrollment: ClientEnrollment | null;
}

export interface ClientGrant {
  id: string;
  titleAr: string;
  titleFr: string;
  providerAr: string;
  providerFr: string;
  maxAmountUsd: number;
  deadline: string;
  eligibilityAr: string;
  eligibilityFr: string;
}

export interface ClientFundingApp {
  id: string;
  userId: string;
  applicantName: string;
  grantId: string;
  projectTitle: string;
  requestedAmountUsd: number;
  countryCode: CountryCode;
  regionId: string;
  summary: string;
  businessPlanFileName: string;
  businessPlanUrl: string;
  status: FundingStatus;
  reviewerNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ClientNetworkMember {
  id: string;
  fullName: string;
  roleTitleAr: string;
  roleTitleFr: string;
  organizationAr: string;
  organizationFr: string;
  countryCode: CountryCode;
  regionId: string;
  specialtyAr: string;
  specialtyFr: string;
  connectedByUserIds: string[];
}

export interface ClientNotification {
  id: string;
  userId: string;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  read: boolean;
  createdAt: string;
}

// Keep JWT in JS memory only (never localStorage/sessionStorage), alongside HttpOnly cookie
let memoryToken: string | null = null;

export function setMemoryToken(token: string | null) {
  memoryToken = token;
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers || {});
  headers.set('X-Requested-With', 'AfriGa3App');
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (!(init.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...init,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `HTTP ${res.status}`) as Error & {
      status?: number;
      issues?: Array<{ path: string; message: string }>;
      retryAfterSec?: number;
    };
    err.status = res.status;
    err.issues = data?.issues;
    err.retryAfterSec = data?.retryAfterSec;
    throw err;
  }
  return data as T;
}

export const api = {
  getMe: () => apiFetch<{ user: ClientUser | null }>('/api/auth/me'),
  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    countryCode: CountryCode;
    regionId: string;
    phone: string;
    birthDate: string;
    farmSpecialty: string;
  }) => apiFetch<{ user: ClientUser; token: string }>('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload: { email: string; password: string }) =>
    apiFetch<{ user: ClientUser; token: string }>('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  googleSignIn: (payload: { email?: string; fullName?: string; credential?: string }) =>
    apiFetch<{ user: ClientUser; token: string }>('/api/auth/google', { method: 'POST', body: JSON.stringify(payload) }),
  completeProfile: (payload: {
    fullName: string;
    countryCode: CountryCode;
    regionId: string;
    phone: string;
    birthDate: string;
    farmSpecialty: string;
  }) => apiFetch<{ user: ClientUser }>('/api/auth/complete-profile', { method: 'POST', body: JSON.stringify(payload) }),
  demoLogin: (role: UserRole) =>
    apiFetch<{ user: ClientUser; token: string }>('/api/auth/demo-login', { method: 'POST', body: JSON.stringify({ role }) }),
  logout: () => apiFetch<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  sendOtp: (phone: string) =>
    apiFetch<{ ok: boolean; ttlSeconds: number; remainingAttempts: number; channel: string; previewCode?: string }>(
      '/api/auth/otp/send',
      { method: 'POST', body: JSON.stringify({ phone }) },
    ),
  verifyOtp: (phone: string, code: string) =>
    apiFetch<{ ok: boolean; user: ClientUser }>('/api/auth/otp/verify', { method: 'POST', body: JSON.stringify({ phone, code }) }),
  getCourses: () => apiFetch<{ courses: ClientCourse[] }>('/api/courses'),
  enrollCourse: (courseId: string) =>
    apiFetch<{ enrollment: ClientEnrollment }>(`/api/courses/${courseId}/enroll`, { method: 'POST' }),
  completeLesson: (courseId: string, lessonId: string) =>
    apiFetch<{ enrollment: ClientEnrollment }>(`/api/courses/${courseId}/progress`, {
      method: 'POST',
      body: JSON.stringify({ lessonId }),
    }),
  createCourse: (payload: {
    titleAr: string;
    titleFr: string;
    descriptionAr?: string;
    descriptionFr?: string;
    categoryAr: string;
    categoryFr: string;
    instructorName: string;
  }) => apiFetch<{ course: ClientCourse }>('/api/admin/courses', { method: 'POST', body: JSON.stringify(payload) }),
  getGrants: () => apiFetch<{ grants: ClientGrant[] }>('/api/funding/grants'),
  getApplications: () => apiFetch<{ applications: ClientFundingApp[] }>('/api/funding/applications'),
  uploadBusinessPlanPdf: (file: File) => {
    const fd = new FormData();
    fd.append('businessPlan', file);
    return apiFetch<{ fileName: string; fileUrl: string }>('/api/funding/upload', { method: 'POST', body: fd });
  },
  submitFundingApp: (payload: {
    grantId: string;
    projectTitle: string;
    requestedAmountUsd: number;
    countryCode: CountryCode;
    regionId: string;
    summary: string;
    businessPlanFileName: string;
    businessPlanUrl: string;
    submitImmediately: boolean;
  }) => apiFetch<{ application: ClientFundingApp }>('/api/funding/applications', { method: 'POST', body: JSON.stringify(payload) }),
  transitionFundingStatus: (appId: string, status: FundingStatus, reviewerNotes: string) =>
    apiFetch<{ application: ClientFundingApp }>(`/api/admin/funding/${appId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reviewerNotes }),
    }),
  getNetworkMembers: () => apiFetch<{ members: ClientNetworkMember[] }>('/api/network/members'),
  connectMember: (memberId: string) =>
    apiFetch<{ member: ClientNetworkMember }>(`/api/network/connect/${memberId}`, { method: 'POST' }),
  getNotifications: () => apiFetch<{ notifications: ClientNotification[] }>('/api/notifications'),
  markAllNotificationsRead: () => apiFetch<{ notifications: ClientNotification[] }>('/api/notifications/read-all', { method: 'POST' }),
};
