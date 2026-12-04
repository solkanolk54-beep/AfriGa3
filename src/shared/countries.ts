export type SupportedLang = 'ar' | 'fr';

export interface Region {
  id: string;
  countryCode: CountryCode;
  nameAr: string;
  nameFr: string;
  nameEn: string;
}

export type CountryCode = 'DZ' | 'TN' | 'MA' | 'MR' | 'LY' | 'EG';

export interface Country {
  code: CountryCode;
  dialCode: string;
  nameAr: string;
  nameFr: string;
  nameEn: string;
  regions: Region[];
}

export const NORTH_AFRICA_COUNTRIES: Country[] = [
  {
    code: 'DZ',
    dialCode: '+213',
    nameAr: 'الجزائر',
    nameFr: 'Algérie',
    nameEn: 'Algeria',
    regions: [
      { id: 'dz-16', countryCode: 'DZ', nameAr: 'الجزائر العاصمة', nameFr: 'Alger', nameEn: 'Algiers' },
      { id: 'dz-31', countryCode: 'DZ', nameAr: 'وهران', nameFr: 'Oran', nameEn: 'Oran' },
      { id: 'dz-25', countryCode: 'DZ', nameAr: 'قسنطينة', nameFr: 'Constantine', nameEn: 'Constantine' },
      { id: 'dz-19', countryCode: 'DZ', nameAr: 'سطيف', nameFr: 'Sétif', nameEn: 'Setif' },
      { id: 'dz-07', countryCode: 'DZ', nameAr: 'بسكرة', nameFr: 'Biskra', nameEn: 'Biskra' },
      { id: 'dz-13', countryCode: 'DZ', nameAr: 'تلمسان', nameFr: 'Tlemcen', nameEn: 'Tlemcen' },
      { id: 'dz-05', countryCode: 'DZ', nameAr: 'باتنة', nameFr: 'Batna', nameEn: 'Batna' },
      { id: 'dz-06', countryCode: 'DZ', nameAr: 'بجاية', nameFr: 'Béjaïa', nameEn: 'Bejaia' },
      { id: 'dz-47', countryCode: 'DZ', nameAr: 'غرداية', nameFr: 'Ghardaïa', nameEn: 'Ghardaia' },
      { id: 'dz-01', countryCode: 'DZ', nameAr: 'أدرار', nameFr: 'Adrar', nameEn: 'Adrar' },
    ],
  },
  {
    code: 'TN',
    dialCode: '+216',
    nameAr: 'تونس',
    nameFr: 'Tunisie',
    nameEn: 'Tunisia',
    regions: [
      { id: 'tn-11', countryCode: 'TN', nameAr: 'تونس', nameFr: 'Tunis', nameEn: 'Tunis' },
      { id: 'tn-61', countryCode: 'TN', nameAr: 'صفاقس', nameFr: 'Sfax', nameEn: 'Sfax' },
      { id: 'tn-51', countryCode: 'TN', nameAr: 'سوسة', nameFr: 'Sousse', nameEn: 'Sousse' },
      { id: 'tn-41', countryCode: 'TN', nameAr: 'القيروان', nameFr: 'Kairouan', nameEn: 'Kairouan' },
      { id: 'tn-21', countryCode: 'TN', nameAr: 'نابل', nameFr: 'Nabeul', nameEn: 'Nabeul' },
      { id: 'tn-23', countryCode: 'TN', nameAr: 'بنزرت', nameFr: 'Bizerte', nameEn: 'Bizerte' },
      { id: 'tn-81', countryCode: 'TN', nameAr: 'قابس', nameFr: 'Gabès', nameEn: 'Gabes' },
      { id: 'tn-71', countryCode: 'TN', nameAr: 'قفصة', nameFr: 'Gafsa', nameEn: 'Gafsa' },
    ],
  },
  {
    code: 'MA',
    dialCode: '+212',
    nameAr: 'المغرب',
    nameFr: 'Maroc',
    nameEn: 'Morocco',
    regions: [
      { id: 'ma-06', countryCode: 'MA', nameAr: 'الدار البيضاء-سطات', nameFr: 'Casablanca-Settat', nameEn: 'Casablanca-Settat' },
      { id: 'ma-04', countryCode: 'MA', nameAr: 'الرباط-سلا-القنيطرة', nameFr: 'Rabat-Salé-Kénitra', nameEn: 'Rabat-Sale-Kenitra' },
      { id: 'ma-03', countryCode: 'MA', nameAr: 'فاس-مكناس', nameFr: 'Fès-Meknès', nameEn: 'Fes-Meknes' },
      { id: 'ma-07', countryCode: 'MA', nameAr: 'مراكش-آسفي', nameFr: 'Marrakech-Safi', nameEn: 'Marrakech-Safi' },
      { id: 'ma-09', countryCode: 'MA', nameAr: 'سوس-ماسة', nameFr: 'Souss-Massa', nameEn: 'Souss-Massa' },
      { id: 'ma-01', countryCode: 'MA', nameAr: 'طنجة-تطوان-الحسيمة', nameFr: 'Tanger-Tétouan-Al Hoceïma', nameEn: 'Tangier-Tetouan-Al Hoceima' },
      { id: 'ma-02', countryCode: 'MA', nameAr: 'الشرق', nameFr: "L'Oriental", nameEn: 'Oriental' },
    ],
  },
  {
    code: 'MR',
    dialCode: '+222',
    nameAr: 'موريتانيا',
    nameFr: 'Mauritanie',
    nameEn: 'Mauritania',
    regions: [
      { id: 'mr-nkc', countryCode: 'MR', nameAr: 'نواكشوط', nameFr: 'Nouakchott', nameEn: 'Nouakchott' },
      { id: 'mr-ndb', countryCode: 'MR', nameAr: 'نواذيبو', nameFr: 'Nouadhibou', nameEn: 'Nouadhibou' },
      { id: 'mr-ros', countryCode: 'MR', nameAr: 'روصو', nameFr: 'Rosso', nameEn: 'Rosso' },
      { id: 'mr-kae', countryCode: 'MR', nameAr: 'كيهيدي', nameFr: 'Kaédi', nameEn: 'Kaedi' },
      { id: 'mr-atr', countryCode: 'MR', nameAr: 'أطار', nameFr: 'Atar', nameEn: 'Atar' },
    ],
  },
  {
    code: 'LY',
    dialCode: '+218',
    nameAr: 'ليبيا',
    nameFr: 'Libye',
    nameEn: 'Libya',
    regions: [
      { id: 'ly-tip', countryCode: 'LY', nameAr: 'طرابلس', nameFr: 'Tripoli', nameEn: 'Tripoli' },
      { id: 'ly-ben', countryCode: 'LY', nameAr: 'بنغازي', nameFr: 'Benghazi', nameEn: 'Benghazi' },
      { id: 'ly-mis', countryCode: 'LY', nameAr: 'مصراتة', nameFr: 'Misrata', nameEn: 'Misrata' },
      { id: 'ly-seb', countryCode: 'LY', nameAr: 'سبها', nameFr: 'Sabha', nameEn: 'Sabha' },
      { id: 'ly-akh', countryCode: 'LY', nameAr: 'الجبل الأخضر', nameFr: 'Al Jabal al Akhdar', nameEn: 'Al Jabal al Akhdar' },
    ],
  },
  {
    code: 'EG',
    dialCode: '+20',
    nameAr: 'مصر',
    nameFr: 'Égypte',
    nameEn: 'Egypt',
    regions: [
      { id: 'eg-cai', countryCode: 'EG', nameAr: 'القاهرة', nameFr: 'Le Caire', nameEn: 'Cairo' },
      { id: 'eg-alx', countryCode: 'EG', nameAr: 'الإسكندرية', nameFr: 'Alexandrie', nameEn: 'Alexandria' },
      { id: 'eg-giz', countryCode: 'EG', nameAr: 'الجيزة', nameFr: 'Gizeh', nameEn: 'Giza' },
      { id: 'eg-dkh', countryCode: 'EG', nameAr: 'الدقهلية', nameFr: 'Dakahlia', nameEn: 'Dakahlia' },
      { id: 'eg-bhr', countryCode: 'EG', nameAr: 'البحيرة', nameFr: 'Beheira', nameEn: 'Beheira' },
      { id: 'eg-mny', countryCode: 'EG', nameAr: 'المنيا', nameFr: 'Minya', nameEn: 'Minya' },
      { id: 'eg-asw', countryCode: 'EG', nameAr: 'أسوان', nameFr: 'Assouan', nameEn: 'Aswan' },
    ],
  },
];

export function getCountryByCode(code: string): Country | undefined {
  return NORTH_AFRICA_COUNTRIES.find((c) => c.code === code);
}

export function getLocalizedCountryName(country: Country, lang: SupportedLang): string {
  return lang === 'ar' ? country.nameAr : country.nameFr;
}

export function getLocalizedRegionName(region: Region, lang: SupportedLang): string {
  return lang === 'ar' ? region.nameAr : region.nameFr;
}

export function getRegionsForCountry(code: string): Region[] {
  return getCountryByCode(code)?.regions ?? [];
}

export function findRegionById(regionId: string): Region | undefined {
  for (const country of NORTH_AFRICA_COUNTRIES) {
    const match = country.regions.find((r) => r.id === regionId);
    if (match) return match;
  }
  return undefined;
}
