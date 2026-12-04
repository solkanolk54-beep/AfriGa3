import { z } from 'zod';
import { getCountryByCode, findRegionById, type CountryCode } from './countries';

export type { CountryCode };

export const MIN_BIRTH_YEAR = 1935;
export const MIN_AGE_YEARS = 16;

export function getMaxBirthDate(referenceDate: Date = new Date()): string {
  const d = new Date(Date.UTC(referenceDate.getUTCFullYear() - MIN_AGE_YEARS, referenceDate.getUTCMonth(), referenceDate.getUTCDate()));
  return d.toISOString().slice(0, 10);
}

export function isValidBirthDate(dateStr: string, referenceDate: Date = new Date()): { ok: boolean; reason?: 'format' | 'too_young' | 'too_old' } {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { ok: false, reason: 'format' };
  }
  const [y, m, d] = dateStr.split('-').map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return { ok: false, reason: 'format' };
  }
  if (y < MIN_BIRTH_YEAR) {
    return { ok: false, reason: 'too_old' };
  }
  const maxAllowedStr = getMaxBirthDate(referenceDate);
  if (dateStr > maxAllowedStr) {
    return { ok: false, reason: 'too_young' };
  }
  return { ok: true };
}

export const E164_PHONE_REGEX = /^\+[1-9]\d{7,14}$/;

export function normalizePhoneInput(dialCode: string, localNumber: string): string {
  const cleanDial = dialCode.startsWith('+') ? dialCode.replace(/[^\d+]/g, '') : `+${dialCode.replace(/\D/g, '')}`;
  let cleanLocal = localNumber.replace(/\D/g, '');
  if (cleanLocal.startsWith('0')) {
    cleanLocal = cleanLocal.slice(1);
  }
  return `${cleanDial}${cleanLocal}`;
}

export function validatePhoneWithCountry(phone: string, countryCode: string): boolean {
  if (!E164_PHONE_REGEX.test(phone)) return false;
  const country = getCountryByCode(countryCode);
  if (!country) return false;
  return phone.startsWith(country.dialCode);
}

export const UserRoleSchema = z.enum(['FARMER', 'TRAINER', 'PARTNER', 'ADMIN']);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const CountryCodeSchema = z.enum(['DZ', 'TN', 'MA', 'MR', 'LY', 'EG']);

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(3, 'full_name_min').max(100),
    email: z.string().trim().email('email_invalid'),
    password: z.string().min(8, 'password_min').max(128),
    countryCode: CountryCodeSchema,
    regionId: z.string().trim().min(1, 'region_required'),
    phone: z.string().trim().regex(E164_PHONE_REGEX, 'phone_invalid_e164'),
    birthDate: z.string().trim(),
    farmSpecialty: z.string().trim().min(2, 'specialty_required').max(80),
  })
  .superRefine((data, ctx) => {
    const dobCheck = isValidBirthDate(data.birthDate);
    if (!dobCheck.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['birthDate'],
        message: dobCheck.reason === 'too_young' ? 'age_under_16' : dobCheck.reason === 'too_old' ? 'birth_year_min_1935' : 'birth_date_invalid',
      });
    }
    if (!validatePhoneWithCountry(data.phone, data.countryCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'phone_country_mismatch',
      });
    }
    const region = findRegionById(data.regionId);
    if (!region || region.countryCode !== data.countryCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['regionId'],
        message: 'region_country_mismatch',
      });
    }
  });

export const completeProfileSchema = z
  .object({
    fullName: z.string().trim().min(3, 'full_name_min').max(100),
    countryCode: CountryCodeSchema,
    regionId: z.string().trim().min(1, 'region_required'),
    phone: z.string().trim().regex(E164_PHONE_REGEX, 'phone_invalid_e164'),
    birthDate: z.string().trim(),
    farmSpecialty: z.string().trim().min(2, 'specialty_required').max(80),
  })
  .superRefine((data, ctx) => {
    const dobCheck = isValidBirthDate(data.birthDate);
    if (!dobCheck.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['birthDate'],
        message: dobCheck.reason === 'too_young' ? 'age_under_16' : dobCheck.reason === 'too_old' ? 'birth_year_min_1935' : 'birth_date_invalid',
      });
    }
    if (!validatePhoneWithCountry(data.phone, data.countryCode)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'phone_country_mismatch',
      });
    }
    const region = findRegionById(data.regionId);
    if (!region || region.countryCode !== data.countryCode) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['regionId'],
        message: 'region_country_mismatch',
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email('email_invalid'),
  password: z.string().min(1, 'password_required'),
});

export const otpSendSchema = z.object({
  phone: z.string().trim().regex(E164_PHONE_REGEX, 'phone_invalid_e164'),
});

export const otpVerifySchema = z.object({
  phone: z.string().trim().regex(E164_PHONE_REGEX, 'phone_invalid_e164'),
  code: z.string().trim().regex(/^\d{6}$/, 'otp_6_digits'),
});

export const FundingStatusSchema = z.enum([
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
]);
export type FundingStatus = z.infer<typeof FundingStatusSchema>;

export const fundingAppSchema = z.object({
  grantId: z.string().trim().min(1),
  projectTitle: z.string().trim().min(4, 'project_title_min').max(140),
  requestedAmountUsd: z.number().min(500).max(250000),
  countryCode: CountryCodeSchema,
  regionId: z.string().trim().min(1),
  summary: z.string().trim().min(20, 'summary_min').max(2000),
  businessPlanFileName: z.string().trim().min(1, 'pdf_required'),
  businessPlanUrl: z.string().trim().min(1, 'pdf_required'),
  submitImmediately: z.boolean().default(true),
});

export const ALLOWED_FUNDING_TRANSITIONS: Record<FundingStatus, FundingStatus[]> = {
  DRAFT: ['SUBMITTED'],
  SUBMITTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED'],
  APPROVED: [],
  REJECTED: [],
};

export function canTransitionFundingStatus(from: FundingStatus, to: FundingStatus): boolean {
  return ALLOWED_FUNDING_TRANSITIONS[from]?.includes(to) ?? false;
}

export function calculateCourseProgress(completedLessonIds: string[], totalLessons: number): number {
  if (totalLessons <= 0) return 0;
  const uniqueCompleted = new Set(completedLessonIds);
  const pct = Math.round((uniqueCompleted.size / totalLessons) * 100);
  return Math.max(0, Math.min(100, pct));
}

export function isCertificateEligible(progress: number): boolean {
  return progress >= 100;
}
