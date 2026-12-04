import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { CountryCode, FundingStatus, UserRole } from '../shared/validation';
import { calculateCourseProgress, canTransitionFundingStatus, isCertificateEligible } from '../shared/validation';

export interface UserRecord {
  id: string;
  fullName: string;
  email: string;
  passwordHash: string;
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

export interface SafeUser {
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

export interface LessonRecord {
  id: string;
  titleAr: string;
  titleFr: string;
  durationSec: number;
  summaryAr: string;
  summaryFr: string;
  hls360pLabel: string;
  hls720pLabel: string;
}

export interface CourseRecord {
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
  lessons: LessonRecord[];
  createdAt: string;
}

export interface EnrollmentRecord {
  userId: string;
  courseId: string;
  completedLessonIds: string[];
  progress: number;
  certificateId: string | null;
  completedAt: string | null;
  updatedAt: string;
}

export interface FundingGrant {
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

export interface FundingApplication {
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

export interface NetworkMember {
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

export interface NotificationRecord {
  id: string;
  userId: string;
  titleAr: string;
  titleFr: string;
  bodyAr: string;
  bodyFr: string;
  read: boolean;
  createdAt: string;
}

interface OtpEntry {
  code: string;
  phone: string;
  userId: string;
  expiresAt: number;
}

interface DatabaseState {
  users: UserRecord[];
  courses: CourseRecord[];
  enrollments: EnrollmentRecord[];
  grants: FundingGrant[];
  fundingApps: FundingApplication[];
  networkMembers: NetworkMember[];
  notifications: NotificationRecord[];
}

function resolveDataDir(): string {
  if (process.env.VERCEL || process.env.VERCEL_ENV) {
    return path.join(os.tmpdir(), 'afriga3-data');
  }
  const localDir = path.resolve(process.cwd(), 'data');
  try {
    fs.mkdirSync(localDir, { recursive: true });
    fs.accessSync(localDir, fs.constants.W_OK);
    return localDir;
  } catch {
    return path.join(os.tmpdir(), 'afriga3-data');
  }
}

const DATA_DIR = resolveDataDir();
const DB_FILE = path.join(DATA_DIR, 'afriga3-db.json');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');

const JWT_SECRET = process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16
  ? process.env.JWT_SECRET
  : crypto.randomBytes(32).toString('hex');

const otpStore = new Map<string, OtpEntry>();
const userOtpTimestamps = new Map<string, number[]>();
const ipOtpTimestamps = new Map<string, number[]>();

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_WINDOW_MS = 60 * 60 * 1000;
const OTP_MAX_PER_HOUR = 3;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, key] = stored.split(':');
  if (!salt || !key) return false;
  const keyBuffer = Buffer.from(key, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (keyBuffer.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuffer, derived);
}

export interface AuthTokenPayload {
  userId: string;
  role: UserRole;
  email?: string;
  fullName?: string;
}

export function signToken(payload: AuthTokenPayload, expiresInSec = 7 * 24 * 3600): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(
    JSON.stringify({
      ...payload,
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + expiresInSec,
    }),
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', JWT_SECRET).update(`${header}.${body}`).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as {
      userId: string;
      role: UserRole;
      email?: string;
      fullName?: string;
      exp: number;
    };
    if (parsed.exp * 1000 < Date.now()) return null;
    return {
      userId: parsed.userId,
      role: parsed.role,
      email: parsed.email,
      fullName: parsed.fullName,
    };
  } catch {
    return null;
  }
}

export function toSafeUser(user: UserRecord): SafeUser {
  const { passwordHash: _, ...safe } = user;
  return safe;
}

function createInitialState(): DatabaseState {
  const now = new Date().toISOString();
  const demoPasswordHash = hashPassword('AfriGa3#Demo2026');

  const users: UserRecord[] = [
    {
      id: 'usr-farmer-1',
      fullName: 'ياسين بن عمار',
      email: 'farmer@afriga3.org',
      passwordHash: demoPasswordHash,
      role: 'FARMER',
      countryCode: 'DZ',
      regionId: 'dz-07',
      phone: '+213555482910',
      phoneVerified: true,
      birthDate: '1999-04-12',
      farmSpecialty: 'الري الذكي وزراعة النخيل',
      authProvider: 'LOCAL',
      profileCompleted: true,
      createdAt: now,
    },
    {
      id: 'usr-trainer-1',
      fullName: 'د. سلمى القاسمي',
      email: 'trainer@afriga3.org',
      passwordHash: demoPasswordHash,
      role: 'TRAINER',
      countryCode: 'TN',
      regionId: 'tn-11',
      phone: '+21622410890',
      phoneVerified: true,
      birthDate: '1988-09-20',
      farmSpecialty: 'الهندسة الزراعية والبيولوجية',
      authProvider: 'LOCAL',
      profileCompleted: true,
      createdAt: now,
    },
    {
      id: 'usr-partner-1',
      fullName: 'صندوق التمويل الأخضر المغاربي',
      email: 'partner@afriga3.org',
      passwordHash: demoPasswordHash,
      role: 'PARTNER',
      countryCode: 'MA',
      regionId: 'ma-04',
      phone: '+212661209340',
      phoneVerified: true,
      birthDate: '1985-03-11',
      farmSpecialty: 'التمويل الفلاحي والمنح',
      authProvider: 'LOCAL',
      profileCompleted: true,
      createdAt: now,
    },
    {
      id: 'usr-admin-1',
      fullName: 'نادية منصوري',
      email: 'admin@afriga3.org',
      passwordHash: demoPasswordHash,
      role: 'ADMIN',
      countryCode: 'DZ',
      regionId: 'dz-16',
      phone: '+213550112233',
      phoneVerified: true,
      birthDate: '1990-01-15',
      farmSpecialty: 'إدارة المنصة والتنسيق الإقليمي',
      authProvider: 'LOCAL',
      profileCompleted: true,
      createdAt: now,
    },
  ];

  const courses: CourseRecord[] = [
    {
      id: 'crs-irrigation',
      titleAr: 'تصميم أنظمة الري بالتنقيط بالطاقة الشمسية',
      titleFr: 'Conception des systèmes d’irrigation goutte-à-goutte solaire',
      descriptionAr: 'دورة تطبيقية لتقليص استهلاك المياه بنسبة 45% في الواحات والمناطق شبه الجافة باستخدام الألواح الشمسية.',
      descriptionFr: 'Formation pratique pour réduire la consommation d’eau de 45% dans les zones arides grâce au pompage solaire.',
      categoryAr: 'الري الذكي',
      categoryFr: 'Irrigation intelligente',
      instructorName: 'م. كريم بوزيد',
      posterUrl: '/src/assets/images/course_smart_irrigation_1796335004978.jpg',
      durationHours: 4,
      createdAt: now,
      lessons: [
        {
          id: 'les-irr-1',
          titleAr: 'حساب الاحتياجات المائية للمحاصيل الفصلية',
          titleFr: 'Calcul des besoins hydriques des cultures',
          durationSec: 420,
          summaryAr: 'منهجية قياس رطوبة التربة وتحديد ساعات السقي المثلى.',
          summaryFr: 'Méthode de mesure d’humidité du sol et planification horaire.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: 'les-irr-2',
          titleAr: 'تحجيم مضخة الطاقة الشمسية والفلاتر',
          titleFr: 'Dimensionnement de la pompe solaire et filtration',
          durationSec: 540,
          summaryAr: 'اختيار المضخة المناسبة للضغط وتفادي انسداد المنقطات.',
          summaryFr: 'Choix de la pompe selon le débit et prévention du colmatage.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: 'les-irr-3',
          titleAr: 'الصيانة الوقائية والتسميد عبر شبكة التنقيط',
          titleFr: 'Maintenance préventive et fertigation',
          durationSec: 480,
          summaryAr: 'دمج الأسمدة العضوية السائلة ومراقبة الضغط.',
          summaryFr: 'Intégration des bio-fertilisants et suivi de pression.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
      ],
    },
    {
      id: 'crs-beekeeping',
      titleAr: 'تربية النحل الحديثة وإنتاج العسل الجبلي',
      titleFr: 'Apiculture moderne et valorisation du miel de montagne',
      descriptionAr: 'دليل شامل لإدارة المناحل الصديقة للمناخ وزيادة مردودية الخلية عبر التغذية الطبيعية والتتبع الصحي.',
      descriptionFr: 'Guide complet de gestion des ruchers résilients au climat et contrôle sanitaire des colonies.',
      categoryAr: 'تربية النحل',
      categoryFr: 'Apiculture',
      instructorName: 'أ. خديجة بن سالم',
      posterUrl: '/src/assets/images/course_beekeeping_1796335003119.jpg',
      durationHours: 3,
      createdAt: now,
      lessons: [
        {
          id: 'les-bee-1',
          titleAr: 'اختيار موقع المنحل والنباتات الرحيقية',
          titleFr: 'Choix de l’emplacement et flore mellifère',
          durationSec: 390,
          summaryAr: 'تقييم التنوع النباتي وحماية الخلايا من الرياح الحارة.',
          summaryFr: 'Évaluation botanique et protection contre les vents chauds.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: 'les-bee-2',
          titleAr: 'الوقاية البيولوجية من الفاروا وتقنيات الفرز',
          titleFr: 'Prévention biologique contre le Varroa et extraction',
          durationSec: 510,
          summaryAr: 'معالجة طبيعية للخلايا ومعايير تعبئة العسل للتصدير.',
          summaryFr: 'Traitements naturels et normes de conditionnement export.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
      ],
    },
    {
      id: 'crs-greenhouse',
      titleAr: 'الزراعات المحمية وتكثيف الإنتاج في البيوت البلاستيكية',
      titleFr: 'Cultures sous serre et intensification climatique',
      descriptionAr: 'تقنيات التهوية الذكية، التسميد الموجه، ومكافحة الآفات المتكاملة لرفع إنتاج الطماطم والفلفل.',
      descriptionFr: 'Ventilation raisonnée, fertigation et lutte intégrée pour maximiser les rendements maraîchers.',
      categoryAr: 'الزراعات المحمية',
      categoryFr: 'Serres & Maraîchage',
      instructorName: 'د. سلمى القاسمي',
      posterUrl: '/src/assets/images/course_greenhouse_1796335002908.jpg',
      durationHours: 5,
      createdAt: now,
      lessons: [
        {
          id: 'les-grn-1',
          titleAr: 'تهيئة التربة والتعقيم الشمسي للبيوت المحمية',
          titleFr: 'Préparation du sol et solarisation sous serre',
          durationSec: 450,
          summaryAr: 'تحضير المصاطب وتقليل الملوحة قبل الغرس.',
          summaryFr: 'Préparation des planches et gestion de la salinité.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: 'les-grn-2',
          titleAr: 'المراقبة المناخية ومكافحة الذبابة البيضاء',
          titleFr: 'Contrôle climatique et lutte contre l’aleurode',
          durationSec: 460,
          summaryAr: 'ضبط الرطوبة النسبية واستعمال المصائد اللونية.',
          summaryFr: 'Régulation hygrométrique et piégeage chromatique.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
      ],
    },
    {
      id: 'crs-finance',
      titleAr: 'إعداد خطة العمل الفلاحية ودراسة الجدوى للتمويل',
      titleFr: 'Élaboration du business plan agricole et bancabilité',
      descriptionAr: 'كيف تكتب خطة عمل مقنعة للمانحين والبنوك الفلاحية مع حساب التكاليف والتدفقات النقدية الموسمية.',
      descriptionFr: 'Rédiger un plan d’affaires convaincant avec prévisions de trésorerie saisonnière pour obtenir une subvention.',
      categoryAr: 'التمويل والتعاونيات',
      categoryFr: 'Finance & Coopératives',
      instructorName: 'أ. طارق التهامي',
      posterUrl: '/src/assets/images/course_agri_finance_1796335004300.jpg',
      durationHours: 3,
      createdAt: now,
      lessons: [
        {
          id: 'les-fin-1',
          titleAr: 'هيكلة التكاليف التشغيلية والموسمية',
          titleFr: 'Structuration des coûts saisonniers et CAPEX',
          durationSec: 410,
          summaryAr: 'فصل الاستثمار الأولي عن مصاريف البذور والري.',
          summaryFr: 'Distinction entre investissement initial et charges de campagne.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: 'les-fin-2',
          titleAr: 'صياغة ملف التمويل وتقديمه بصيغة PDF احترافية',
          titleFr: 'Finalisation du dossier PDF pour les bailleurs',
          durationSec: 430,
          summaryAr: 'إبراز مؤشرات الأثر البيئي وفرص التشغيل الشبابي.',
          summaryFr: 'Mise en avant de l’impact écologique et de l’emploi rural.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
      ],
    },
  ];

  const grants: FundingGrant[] = [
    {
      id: 'grn-youth-solar',
      titleAr: 'صندوق AfriGa3 لتمويل مشاريع الري الشمسي للشباب',
      titleFr: 'Fonds AfriGa3 Jeunes — Irrigation Solaire',
      providerAr: 'تحالف التنمية الفلاحية الأفريقية',
      providerFr: 'Alliance Africaine pour le Développement Agricole',
      maxAmountUsd: 15000,
      deadline: '2027-03-31',
      eligibilityAr: 'الشباب الفلاحون (18-35 سنة) في شمال أفريقيا الحاصلون على تكوين تقني.',
      eligibilityFr: 'Jeunes agriculteurs (18-35 ans) d’Afrique du Nord ayant suivi une formation technique.',
    },
    {
      id: 'grn-women-coop',
      titleAr: 'منحة التعاونيات النسوية للصناعات الغذائية الريفية',
      titleFr: 'Subvention Coopératives Féminines Agroalimentaires',
      providerAr: 'برنامج التمكين الريفي المتوسطي',
      providerFr: 'Programme d’Autonomisation Rurale Méditerranéenne',
      maxAmountUsd: 25000,
      deadline: '2027-05-15',
      eligibilityAr: 'التعاونيات التي تقودها شابات في تربية النحل، عصر الزيوت، أو تجفيف التمور.',
      eligibilityFr: 'Coopératives dirigées par de jeunes femmes en apiculture, oléiculture ou transformation.',
    },
    {
      id: 'grn-climate-seed',
      titleAr: 'دعم البذور المقاومة للجفاف والزراعات المحمية',
      titleFr: 'Appui aux Semences Résilientes & Serres',
      providerAr: 'الشراكة الإقليمية للأمن الغذائي',
      providerFr: 'Partenariat Régional pour la Sécurité Alimentaire',
      maxAmountUsd: 10000,
      deadline: '2027-02-28',
      eligibilityAr: 'المستثمرات الصغيرة أقل من 10 هكتارات في المناطق شبه الجافة.',
      eligibilityFr: 'Petites exploitations de moins de 10 hectares en zones semi-arides.',
    },
  ];

  const fundingApps: FundingApplication[] = [
    {
      id: 'app-seed-1',
      userId: 'usr-farmer-1',
      applicantName: 'ياسين بن عمار',
      grantId: 'grn-youth-solar',
      projectTitle: 'تحديث شبكة سقي 4 هكتارات نخيل بالطاقة الشمسية في بسكرة',
      requestedAmountUsd: 11500,
      countryCode: 'DZ',
      regionId: 'dz-07',
      summary: 'تحويل نظام السقي التقليدي بالغمر إلى التنقيط الموضعي باستخدام مضخة شمسية بقدرة 5.5 كيلوواط لخفض هدر المياه الجوفية.',
      businessPlanFileName: 'biskra-solar-irrigation-plan.pdf',
      businessPlanUrl: '/api/funding/sample-plan.pdf',
      status: 'UNDER_REVIEW',
      reviewerNotes: 'الملف التقني مكتمل، في انتظار التحقق النهائي من دراسة الجدوى المائية.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const enrollments: EnrollmentRecord[] = [
    {
      userId: 'usr-farmer-1',
      courseId: 'crs-irrigation',
      completedLessonIds: ['les-irr-1', 'les-irr-2'],
      progress: 67,
      certificateId: null,
      completedAt: null,
      updatedAt: now,
    },
  ];

  const networkMembers: NetworkMember[] = [
    {
      id: 'net-1',
      fullName: 'ياسين بن عمار',
      roleTitleAr: 'فلاح ومبتكر في الري الشمسي',
      roleTitleFr: 'Agriculteur & innovateur irrigation solaire',
      organizationAr: 'مزرعة واحة الزيبان النموذجية',
      organizationFr: 'Ferme Modèle Oasis des Ziban',
      countryCode: 'DZ',
      regionId: 'dz-07',
      specialtyAr: 'الري الذكي وزراعة النخيل',
      specialtyFr: 'Irrigation solaire & phœniciculture',
      connectedByUserIds: [],
    },
    {
      id: 'net-2',
      fullName: 'أمينة الحاجي',
      roleTitleAr: 'رئيسة تعاونية تربية النحل',
      roleTitleFr: 'Présidente de coopérative apicole',
      organizationAr: 'تعاونية رحيق جندوبة',
      organizationFr: 'Coopérative Nectar de Jendouba',
      countryCode: 'TN',
      regionId: 'tn-21',
      specialtyAr: 'إنتاج العسل الجبلي والتصدير',
      specialtyFr: 'Miel de montagne & export',
      connectedByUserIds: ['usr-farmer-1'],
    },
    {
      id: 'net-3',
      fullName: 'يوسف المرابط',
      roleTitleAr: 'مهندس زراعي ومستشار تمويل',
      roleTitleFr: 'Ingénieur agronome & conseiller financement',
      organizationAr: 'تعاونية سوس الخضراء',
      organizationFr: 'Coopérative Souss Verte',
      countryCode: 'MA',
      regionId: 'ma-09',
      specialtyAr: 'الزراعات المحمية والتسميد الحيوي',
      specialtyFr: 'Serres maraîchères & bio-fertilisation',
      connectedByUserIds: [],
    },
    {
      id: 'net-4',
      fullName: 'مريم منت المختار',
      roleTitleAr: 'منتجة خضروات بيولوجية',
      roleTitleFr: 'Productrice maraîchère biologique',
      organizationAr: 'تجمع واحات روصو النسوي',
      organizationFr: 'Groupement Féminin des Oasis de Rosso',
      countryCode: 'MR',
      regionId: 'mr-ros',
      specialtyAr: 'الزراعة الأسرية المقاومة للجفاف',
      specialtyFr: 'Maraîchage résilient à la sécheresse',
      connectedByUserIds: [],
    },
    {
      id: 'net-5',
      fullName: 'طارق الفيتوري',
      roleTitleAr: 'متخصص في بساتين الزيتون',
      roleTitleFr: 'Spécialiste oléiculture durable',
      organizationAr: 'تعاونية الجبل الأخضر',
      organizationFr: 'Coopérative Al Jabal Al Akhdar',
      countryCode: 'LY',
      regionId: 'ly-akh',
      specialtyAr: 'عصر الزيتون البكر الممتاز',
      specialtyFr: 'Huile d’olive vierge extra',
      connectedByUserIds: [],
    },
    {
      id: 'net-6',
      fullName: 'سارة عبد الرحمن',
      roleTitleAr: 'باحثة في البذور المحسنة',
      roleTitleFr: 'Chercheuse en semences adaptées',
      organizationAr: 'شبكة شباب الدلتا الزراعية',
      organizationFr: 'Réseau Jeunes Agri du Delta',
      countryCode: 'EG',
      regionId: 'eg-dkh',
      specialtyAr: 'استنباط البذور وتحسين التربة',
      specialtyFr: 'Semences résilientes & sols',
      connectedByUserIds: [],
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: 'ntf-1',
      userId: 'usr-farmer-1',
      titleAr: 'تم تحديث حالة طلب التمويل',
      titleFr: 'Mise à jour de votre dossier de financement',
      bodyAr: 'ملفك "تحديث شبكة سقي 4 هكتارات نخيل" انتقل إلى مرحلة قيد المراجعة.',
      bodyFr: 'Votre dossier d’irrigation solaire est passé au statut En cours d’examen.',
      read: false,
      createdAt: now,
    },
  ];

  return {
    users,
    courses,
    enrollments,
    grants,
    fundingApps,
    networkMembers,
    notifications,
  };
}

class Store {
  private state: DatabaseState;

  constructor() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    } catch {
      // Fallback to in-memory store if filesystem is read-only
    }
    if (fs.existsSync(DB_FILE)) {
      try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        this.state = JSON.parse(raw) as DatabaseState;
      } catch {
        this.state = createInitialState();
        this.save();
      }
    } else {
      this.state = createInitialState();
      this.save();
    }
  }

  private save() {
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(DB_FILE, JSON.stringify(this.state, null, 2), 'utf8');
    } catch {
      // Keep in-memory state if disk write is unavailable
    }
  }

  findUserByEmail(email: string): UserRecord | undefined {
    const target = email.trim().toLowerCase();
    return this.state.users.find((u) => u.email.toLowerCase() === target);
  }

  findUserById(id: string): UserRecord | undefined {
    return this.state.users.find((u) => u.id === id);
  }

  createUser(input: Omit<UserRecord, 'id' | 'createdAt'>): UserRecord {
    const user: UserRecord = {
      ...input,
      id: `usr-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    this.state.users.push(user);
    this.save();
    return user;
  }

  updateUser(userId: string, patch: Partial<UserRecord>): UserRecord | undefined {
    const idx = this.state.users.findIndex((u) => u.id === userId);
    if (idx === -1) return undefined;
    this.state.users[idx] = { ...this.state.users[idx], ...patch };
    this.save();
    return this.state.users[idx];
  }

  ensureUserFromAuth(auth: AuthTokenPayload): UserRecord | undefined {
    const existing = this.findUserById(auth.userId);
    if (existing) return existing;
    if (!auth.email) return undefined;
    const byEmail = this.findUserByEmail(auth.email);
    if (byEmail) return byEmail;
    const hydrated: UserRecord = {
      id: auth.userId,
      fullName: auth.fullName || auth.email.split('@')[0],
      email: auth.email.toLowerCase(),
      passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
      role: auth.role,
      countryCode: null,
      regionId: null,
      phone: null,
      phoneVerified: false,
      birthDate: null,
      farmSpecialty: null,
      authProvider: 'GOOGLE',
      profileCompleted: false,
      createdAt: new Date().toISOString(),
    };
    this.state.users.push(hydrated);
    this.save();
    return hydrated;
  }

  issueOtp(userId: string, phone: string, ip: string): { ok: true; code: string; remainingAttempts: number } | { ok: false; retryAfterSec: number } {
    const now = Date.now();
    const cleanUserHits = (userOtpTimestamps.get(userId) ?? []).filter((ts) => now - ts < OTP_WINDOW_MS);
    const cleanIpHits = (ipOtpTimestamps.get(ip) ?? []).filter((ts) => now - ts < OTP_WINDOW_MS);

    if (cleanUserHits.length >= OTP_MAX_PER_HOUR || cleanIpHits.length >= OTP_MAX_PER_HOUR) {
      const oldest = Math.min(...(cleanUserHits.length >= OTP_MAX_PER_HOUR ? cleanUserHits : cleanIpHits));
      const retryAfterSec = Math.max(60, Math.ceil((oldest + OTP_WINDOW_MS - now) / 1000));
      return { ok: false, retryAfterSec };
    }

    const code = String(crypto.randomInt(100000, 999999));
    otpStore.set(userId, {
      code,
      phone,
      userId,
      expiresAt: now + OTP_TTL_MS,
    });
    cleanUserHits.push(now);
    cleanIpHits.push(now);
    userOtpTimestamps.set(userId, cleanUserHits);
    ipOtpTimestamps.set(ip, cleanIpHits);

    return {
      ok: true,
      code,
      remainingAttempts: OTP_MAX_PER_HOUR - Math.max(cleanUserHits.length, cleanIpHits.length),
    };
  }

  verifyOtp(userId: string, phone: string, code: string): { ok: boolean; reason?: 'expired' | 'mismatch' } {
    const entry = otpStore.get(userId);
    if (!entry || entry.expiresAt < Date.now()) {
      otpStore.delete(userId);
      return { ok: false, reason: 'expired' };
    }
    if (entry.phone !== phone || entry.code !== code) {
      return { ok: false, reason: 'mismatch' };
    }
    otpStore.delete(userId);
    this.updateUser(userId, { phoneVerified: true });
    this.addNotification({
      userId,
      titleAr: 'تم توثيق رقم هاتفك',
      titleFr: 'Numéro de téléphone vérifié',
      bodyAr: `تم التحقق بنجاح من الرقم ${phone} عبر رسالة SMS.`,
      bodyFr: `Votre numéro ${phone} a été vérifié avec succès par SMS.`,
    });
    return { ok: true };
  }

  getCourses() {
    return this.state.courses;
  }

  getEnrollmentsForUser(userId: string): EnrollmentRecord[] {
    return this.state.enrollments.filter((e) => e.userId === userId);
  }

  enrollUser(userId: string, courseId: string): EnrollmentRecord | null {
    const course = this.state.courses.find((c) => c.id === courseId);
    if (!course) return null;
    const existing = this.state.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
    if (existing) return existing;

    const record: EnrollmentRecord = {
      userId,
      courseId,
      completedLessonIds: [],
      progress: 0,
      certificateId: null,
      completedAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.state.enrollments.push(record);
    this.save();
    return record;
  }

  completeLesson(userId: string, courseId: string, lessonId: string): EnrollmentRecord | null {
    const course = this.state.courses.find((c) => c.id === courseId);
    if (!course || !course.lessons.some((l) => l.id === lessonId)) return null;

    let enrollment = this.state.enrollments.find((e) => e.userId === userId && e.courseId === courseId);
    if (!enrollment) {
      enrollment = this.enrollUser(userId, courseId)!;
    }

    if (!enrollment.completedLessonIds.includes(lessonId)) {
      enrollment.completedLessonIds.push(lessonId);
    }

    const prevProgress = enrollment.progress;
    enrollment.progress = calculateCourseProgress(enrollment.completedLessonIds, course.lessons.length);
    enrollment.updatedAt = new Date().toISOString();

    if (isCertificateEligible(enrollment.progress) && !enrollment.certificateId) {
      enrollment.certificateId = `CERT-${courseId.toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      enrollment.completedAt = new Date().toISOString();
      if (prevProgress < 100) {
        this.addNotification({
          userId,
          titleAr: 'شهادة إتمام الدورة جاهزة',
          titleFr: 'Certificat de réussite disponible',
          bodyAr: `أتممت دورة "${course.titleAr}" بنسبة 100%. يمكنك تحميل شهادتك بصيغة PDF الآن.`,
          bodyFr: `Vous avez terminé « ${course.titleFr} » à 100%. Votre certificat PDF est prêt.`,
        });
      }
    }
    this.save();
    return enrollment;
  }

  createCourse(input: {
    titleAr: string;
    titleFr: string;
    descriptionAr: string;
    descriptionFr: string;
    categoryAr: string;
    categoryFr: string;
    instructorName: string;
  }): CourseRecord {
    const id = `crs-${crypto.randomBytes(3).toString('hex')}`;
    const course: CourseRecord = {
      id,
      titleAr: input.titleAr,
      titleFr: input.titleFr,
      descriptionAr: input.descriptionAr,
      descriptionFr: input.descriptionFr,
      categoryAr: input.categoryAr,
      categoryFr: input.categoryFr,
      instructorName: input.instructorName,
      posterUrl: '/src/assets/images/course_greenhouse_1796335002908.jpg',
      durationHours: 2,
      createdAt: new Date().toISOString(),
      lessons: [
        {
          id: `les-${crypto.randomBytes(3).toString('hex')}`,
          titleAr: 'المدخل التطبيقي الأول',
          titleFr: 'Module pratique introductif',
          durationSec: 360,
          summaryAr: 'نظرة ميدانية شاملة على أساسيات المسار التكويني.',
          summaryFr: 'Vue d’ensemble pratique sur le terrain.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
        {
          id: `les-${crypto.randomBytes(3).toString('hex')}`,
          titleAr: 'التطبيق الميداني وخطة التنفيذ',
          titleFr: 'Mise en œuvre sur exploitation',
          durationSec: 420,
          summaryAr: 'خطوات التنفيذ الفعلي وقياس العائد.',
          summaryFr: 'Étapes de déploiement et mesure du rendement.',
          hls360pLabel: '360p · 420 kbps',
          hls720pLabel: '720p · 1400 kbps',
        },
      ],
    };
    this.state.courses.unshift(course);
    this.save();
    return course;
  }

  getGrants() {
    return this.state.grants;
  }

  getFundingApplications(userId?: string): FundingApplication[] {
    if (!userId) return this.state.fundingApps;
    return this.state.fundingApps.filter((a) => a.userId === userId);
  }

  createFundingApplication(input: Omit<FundingApplication, 'id' | 'reviewerNotes' | 'createdAt' | 'updatedAt'>): FundingApplication {
    const now = new Date().toISOString();
    const app: FundingApplication = {
      ...input,
      id: `app-${crypto.randomBytes(4).toString('hex')}`,
      reviewerNotes: null,
      createdAt: now,
      updatedAt: now,
    };
    this.state.fundingApps.unshift(app);
    this.addNotification({
      userId: input.userId,
      titleAr: 'تم استلام ملف التمويل',
      titleFr: 'Dossier de financement enregistré',
      bodyAr: `تم تسجيل طلبك "${input.projectTitle}" بحالة ${input.status === 'SUBMITTED' ? 'تم التقديم' : 'مسودة'}.`,
      bodyFr: `Votre dossier « ${input.projectTitle} » a été enregistré (${input.status}).`,
    });
    this.save();
    return app;
  }

  transitionFundingApplication(
    appId: string,
    newStatus: FundingStatus,
    reviewerNotes: string | null,
  ): { ok: true; app: FundingApplication } | { ok: false; error: string } {
    const app = this.state.fundingApps.find((a) => a.id === appId);
    if (!app) return { ok: false, error: 'not_found' };
    if (!canTransitionFundingStatus(app.status, newStatus)) {
      return { ok: false, error: 'invalid_transition' };
    }
    app.status = newStatus;
    if (reviewerNotes !== null) {
      app.reviewerNotes = reviewerNotes;
    }
    app.updatedAt = new Date().toISOString();

    const statusLabelAr: Record<FundingStatus, string> = {
      DRAFT: 'مسودة',
      SUBMITTED: 'تم التقديم',
      UNDER_REVIEW: 'قيد المراجعة',
      APPROVED: 'تمت الموافقة',
      REJECTED: 'مرفوض',
    };

    this.addNotification({
      userId: app.userId,
      titleAr: `تحديث حالة التمويل: ${statusLabelAr[newStatus]}`,
      titleFr: `Statut financement : ${newStatus}`,
      bodyAr: `تم تحديث طلب "${app.projectTitle}" إلى ${statusLabelAr[newStatus]}.`,
      bodyFr: `Votre demande « ${app.projectTitle} » est passée au statut ${newStatus}.`,
    });
    this.save();
    return { ok: true, app };
  }

  getNetworkMembers() {
    return this.state.networkMembers;
  }

  toggleNetworkConnection(memberId: string, userId: string): NetworkMember | null {
    const member = this.state.networkMembers.find((m) => m.id === memberId);
    if (!member) return null;
    if (!member.connectedByUserIds.includes(userId)) {
      member.connectedByUserIds.push(userId);
      this.addNotification({
        userId,
        titleAr: 'تم إرسال طلب تواصل مهني',
        titleFr: 'Connexion professionnelle établie',
        bodyAr: `أصبحت متصلاً الآن مع ${member.fullName}.`,
        bodyFr: `Vous êtes désormais connecté avec ${member.fullName}.`,
      });
      this.save();
    }
    return member;
  }

  getNotificationsForUser(userId: string): NotificationRecord[] {
    return this.state.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  markNotificationsRead(userId: string): NotificationRecord[] {
    for (const n of this.state.notifications) {
      if (n.userId === userId) n.read = true;
    }
    this.save();
    return this.getNotificationsForUser(userId);
  }

  addNotification(input: Omit<NotificationRecord, 'id' | 'read' | 'createdAt'>) {
    this.state.notifications.unshift({
      ...input,
      id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
      read: false,
      createdAt: new Date().toISOString(),
    });
    this.save();
  }
}

export const db = new Store();
