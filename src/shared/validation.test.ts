import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCountryByCode,
  getLocalizedRegionName,
  getRegionsForCountry,
} from './countries';
import {
  calculateCourseProgress,
  canTransitionFundingStatus,
  getMaxBirthDate,
  isCertificateEligible,
  isValidBirthDate,
  normalizePhoneInput,
  registerSchema,
  validatePhoneWithCountry,
} from './validation';

test('country code automatically resolves correct international dial code', () => {
  assert.equal(getCountryByCode('DZ')?.dialCode, '+213');
  assert.equal(getCountryByCode('TN')?.dialCode, '+216');
  assert.equal(getCountryByCode('MA')?.dialCode, '+212');
  assert.equal(getCountryByCode('MR')?.dialCode, '+222');
  assert.equal(getCountryByCode('LY')?.dialCode, '+218');
  assert.equal(getCountryByCode('EG')?.dialCode, '+20');
});

test('regions are strictly localized without language mixing', () => {
  const dzRegions = getRegionsForCountry('DZ');
  const algiers = dzRegions.find((r) => r.id === 'dz-16');
  assert.ok(algiers);
  assert.equal(getLocalizedRegionName(algiers, 'ar'), 'الجزائر العاصمة');
  assert.equal(getLocalizedRegionName(algiers, 'fr'), 'Alger');
});

test('age validation enforces >= 16 years old and >= 1935 birth year', () => {
  const ref = new Date('2026-12-03T12:00:00Z');
  assert.equal(getMaxBirthDate(ref), '2010-12-03');

  assert.equal(isValidBirthDate('2010-12-03', ref).ok, true);
  assert.equal(isValidBirthDate('2010-12-04', ref).ok, false);
  assert.equal(isValidBirthDate('2010-12-04', ref).reason, 'too_young');
  assert.equal(isValidBirthDate('1934-12-31', ref).ok, false);
  assert.equal(isValidBirthDate('1934-12-31', ref).reason, 'too_old');
  assert.equal(isValidBirthDate('1935-01-01', ref).ok, true);
});

test('phone normalization and country matching enforce international E.164 format', () => {
  const normalized = normalizePhoneInput('+213', '0555 12 34 56');
  assert.equal(normalized, '+213555123456');
  assert.equal(validatePhoneWithCountry(normalized, 'DZ'), true);
  assert.equal(validatePhoneWithCountry(normalized, 'TN'), false);
  assert.equal(validatePhoneWithCountry('0555123456', 'DZ'), false);
});

test('registerSchema rejects under-16 farmer and accepts valid North African farmer', () => {
  const invalid = registerSchema.safeParse({
    fullName: 'أمين بن علي',
    email: 'amine@afriga3.org',
    password: 'StrongPassword123',
    countryCode: 'DZ',
    regionId: 'dz-16',
    phone: '+213555123456',
    birthDate: '2015-05-01',
    farmSpecialty: 'الري الذكي',
  });
  assert.equal(invalid.success, false);

  const valid = registerSchema.safeParse({
    fullName: 'أمين بن علي',
    email: 'amine@afriga3.org',
    password: 'StrongPassword123',
    countryCode: 'DZ',
    regionId: 'dz-16',
    phone: '+213555123456',
    birthDate: '2001-05-01',
    farmSpecialty: 'الري الذكي',
  });
  assert.equal(valid.success, true);
});

test('course progress reaches 100% and triggers certificate eligibility', () => {
  assert.equal(calculateCourseProgress(['l1', 'l2'], 4), 50);
  assert.equal(isCertificateEligible(50), false);
  assert.equal(calculateCourseProgress(['l1', 'l2', 'l3', 'l4', 'l4'], 4), 100);
  assert.equal(isCertificateEligible(100), true);
});

test('funding status workflow permits valid state transitions only', () => {
  assert.equal(canTransitionFundingStatus('DRAFT', 'SUBMITTED'), true);
  assert.equal(canTransitionFundingStatus('SUBMITTED', 'UNDER_REVIEW'), true);
  assert.equal(canTransitionFundingStatus('UNDER_REVIEW', 'APPROVED'), true);
  assert.equal(canTransitionFundingStatus('APPROVED', 'DRAFT'), false);
  assert.equal(canTransitionFundingStatus('REJECTED', 'APPROVED'), false);
});
