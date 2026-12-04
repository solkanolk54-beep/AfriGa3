import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'node:fs';
import multer from 'multer';
import path from 'node:path';
import { z } from 'zod';
import { NORTH_AFRICA_COUNTRIES } from '../shared/countries';
import {
  completeProfileSchema,
  FundingStatusSchema,
  fundingAppSchema,
  loginSchema,
  otpSendSchema,
  otpVerifySchema,
  registerSchema,
  UserRoleSchema,
  type UserRole,
} from '../shared/validation';
import {
  db,
  hashPassword,
  signToken,
  toSafeUser,
  UPLOADS_DIR,
  verifyPassword,
  verifyToken,
  type AuthTokenPayload,
} from './store';
import { OPENAPI_SPEC, renderSwaggerHtml } from './openapi';

const COOKIE_NAME = 'afriga3_session';

interface AuthenticatedRequest extends Request {
  auth?: AuthTokenPayload;
}

function extractToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  const cookieToken = req.cookies?.[COOKIE_NAME];
  return typeof cookieToken === 'string' && cookieToken.length > 0 ? cookieToken : null;
}

function setSessionCookie(res: Response, token: string) {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: true,
    sameSite: 'none',
    partitioned: true,
    maxAge: 7 * 24 * 3600 * 1000,
    path: '/',
  });
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'invalid_token' });
    return;
  }

  const usingCookieOnly = !req.headers.authorization && Boolean(req.cookies?.[COOKIE_NAME]);
  if (usingCookieOnly && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host;
    const hasCustomHeader = req.headers['x-requested-with'] === 'AfriGa3App';
    if (origin && host) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== host && !hasCustomHeader) {
          res.status(403).json({ error: 'csrf_origin_mismatch' });
          return;
        }
      } catch {
        if (!hasCustomHeader) {
          res.status(403).json({ error: 'csrf_invalid_origin' });
          return;
        }
      }
    }
  }

  req.auth = payload;
  next();
}

function requireRole(roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      res.status(403).json({ error: 'forbidden_role' });
      return;
    }
    next();
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

async function sendTwilioSmsIfConfigured(toPhone: string, code: string): Promise<boolean> {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_PHONE_NUMBER;
  if (!sid || !sid.startsWith('AC') || !authToken || !from) return false;
  try {
    const body = new URLSearchParams({
      To: toPhone,
      From: from,
      Body: `AfriGa3 verification code: ${code} (valid for 5 minutes).`,
    });
    const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${authToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });
    return resp.ok;
  } catch {
    return false;
  }
}

async function verifyGoogleIdToken(idToken: string): Promise<{ email: string; fullName: string } | null> {
  try {
    const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      email?: string;
      email_verified?: string;
      name?: string;
      aud?: string;
    };
    if (!data.email || data.email_verified !== 'true') return null;
    const expectedClientId = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;
    if (expectedClientId && data.aud !== expectedClientId) return null;
    return {
      email: data.email.trim().toLowerCase(),
      fullName: (data.name || data.email.split('@')[0]).trim(),
    };
  } catch {
    return null;
  }
}

const googleFallbackSchema = z.object({
  email: z.string().trim().email('email_invalid'),
  fullName: z.string().trim().min(2).max(100).optional(),
});

export function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));

  // Swagger / OpenAPI docs
  app.get('/api/openapi.json', (_req, res) => {
    res.json(OPENAPI_SPEC);
  });
  app.get('/api/docs', (_req, res) => {
    res.type('html').send(renderSwaggerHtml());
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'afriga3-api', timestamp: new Date().toISOString() });
  });

  // Countries & localized regions
  app.get('/api/countries', (_req, res) => {
    res.json({ countries: NORTH_AFRICA_COUNTRIES });
  });

  // Auth: Register
  app.post('/api/auth/register', (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'validation_failed',
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    const existing = db.findUserByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({ error: 'email_exists' });
      return;
    }

    const user = db.createUser({
      fullName: parsed.data.fullName,
      email: parsed.data.email.toLowerCase(),
      passwordHash: hashPassword(parsed.data.password),
      role: 'FARMER',
      countryCode: parsed.data.countryCode,
      regionId: parsed.data.regionId,
      phone: parsed.data.phone,
      phoneVerified: false,
      birthDate: parsed.data.birthDate,
      farmSpecialty: parsed.data.farmSpecialty,
      authProvider: 'LOCAL',
      profileCompleted: true,
    });

    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
    });
    setSessionCookie(res, token);
    res.status(201).json({ user: toSafeUser(user), token });
  });

  // Auth: Login
  app.post('/api/auth/login', (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'validation_failed' });
      return;
    }
    const user = db.findUserByEmail(parsed.data.email);
    if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'invalid_credentials' });
      return;
    }
    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
    });
    setSessionCookie(res, token);
    res.json({ user: toSafeUser(user), token });
  });

  // Auth: Google OAuth flow (verifies Google ID token when provided, or validates fallback email/name)
  app.post('/api/auth/google', async (req, res) => {
    let email: string;
    let fullName: string;

    if (typeof req.body?.credential === 'string' && req.body.credential.length > 20) {
      const verified = await verifyGoogleIdToken(req.body.credential);
      if (!verified) {
        res.status(401).json({ error: 'invalid_google_token' });
        return;
      }
      email = verified.email;
      fullName = verified.fullName;
    } else {
      const parsed = googleFallbackSchema.safeParse({
        email: req.body?.email || 'amina.google@afriga3.org',
        fullName: req.body?.fullName,
      });
      if (!parsed.success) {
        res.status(400).json({ error: 'email_invalid' });
        return;
      }
      email = parsed.data.email.toLowerCase();
      fullName = (parsed.data.fullName || email.split('@')[0]).trim();
    }

    let user = db.findUserByEmail(email);
    if (!user) {
      user = db.createUser({
        fullName,
        email,
        passwordHash: hashPassword(crypto.randomBytes(16).toString('hex')),
        role: 'FARMER',
        countryCode: null,
        regionId: null,
        phone: null,
        phoneVerified: false,
        birthDate: null,
        farmSpecialty: null,
        authProvider: 'GOOGLE',
        profileCompleted: false,
      });
    }
    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
    });
    setSessionCookie(res, token);
    res.json({ user: toSafeUser(user), token });
  });

  // Auth: Complete Profile (for Google OAuth users)
  app.post('/api/auth/complete-profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = completeProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'validation_failed',
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    const ensured = db.ensureUserFromAuth(req.auth!);
    if (!ensured) {
      res.status(404).json({ error: 'user_not_found' });
      return;
    }
    const updated = db.updateUser(ensured.id, {
      fullName: parsed.data.fullName,
      countryCode: parsed.data.countryCode,
      regionId: parsed.data.regionId,
      phone: parsed.data.phone,
      birthDate: parsed.data.birthDate,
      farmSpecialty: parsed.data.farmSpecialty,
      profileCompleted: true,
    });
    if (!updated) {
      res.status(404).json({ error: 'user_not_found' });
      return;
    }
    res.json({ user: toSafeUser(updated) });
  });

  // Auth: Quick Demo Role Switch / QA Login
  app.post('/api/auth/demo-login', (req, res) => {
    const roleParsed = UserRoleSchema.safeParse(req.body?.role);
    const role: UserRole = roleParsed.success ? roleParsed.data : 'FARMER';
    const emailByRole: Record<UserRole, string> = {
      FARMER: 'farmer@afriga3.org',
      TRAINER: 'trainer@afriga3.org',
      PARTNER: 'partner@afriga3.org',
      ADMIN: 'admin@afriga3.org',
    };
    const user = db.findUserByEmail(emailByRole[role]);
    if (!user) {
      res.status(404).json({ error: 'demo_user_not_found' });
      return;
    }
    const token = signToken({
      userId: user.id,
      role: user.role,
      email: user.email,
      fullName: user.fullName,
    });
    setSessionCookie(res, token);
    res.json({ user: toSafeUser(user), token });
  });

  app.post('/api/auth/logout', (_req, res) => {
    res.clearCookie(COOKIE_NAME, { path: '/', sameSite: 'none', secure: true });
    res.json({ ok: true });
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractToken(req);
    if (!token) {
      res.json({ user: null });
      return;
    }
    const payload = verifyToken(token);
    if (!payload) {
      res.json({ user: null });
      return;
    }
    const user = db.ensureUserFromAuth(payload);
    res.json({ user: user ? toSafeUser(user) : null });
  });

  // SMS OTP with 5-min TTL & 3 attempts/hr rate limit per user and IP
  app.post('/api/auth/otp/send', requireAuth, async (req: AuthenticatedRequest, res) => {
    const parsed = otpSendSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'phone_invalid_e164' });
      return;
    }
    const clientIp = req.ip || '127.0.0.1';
    const result = db.issueOtp(req.auth!.userId, parsed.data.phone, clientIp);
    if (!result.ok) {
      res.status(429).json({
        error: 'otp_rate_limit',
        retryAfterSec: result.retryAfterSec,
      });
      return;
    }

    const twilioSent = await sendTwilioSmsIfConfigured(parsed.data.phone, result.code);
    res.json({
      ok: true,
      ttlSeconds: 300,
      remainingAttempts: result.remainingAttempts,
      channel: twilioSent ? 'twilio_sms' : 'sandbox_preview',
      previewCode: twilioSent ? undefined : result.code,
    });
  });

  app.post('/api/auth/otp/verify', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = otpVerifySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'otp_6_digits' });
      return;
    }
    const verifyRes = db.verifyOtp(req.auth!.userId, parsed.data.phone, parsed.data.code);
    if (!verifyRes.ok) {
      res.status(400).json({ error: verifyRes.reason === 'expired' ? 'otp_expired' : 'otp_mismatch' });
      return;
    }
    const user = db.findUserById(req.auth!.userId);
    res.json({ ok: true, user: user ? toSafeUser(user) : null });
  });

  // Courses & LMS
  app.get('/api/courses', (req, res) => {
    const token = extractToken(req);
    const payload = token ? verifyToken(token) : null;
    const enrollments = payload ? db.getEnrollmentsForUser(payload.userId) : [];
    const courses = db.getCourses().map((c) => {
      const enr = enrollments.find((e) => e.courseId === c.id) ?? null;
      return {
        ...c,
        enrollment: enr,
      };
    });
    res.json({ courses });
  });

  app.post('/api/courses/:id/enroll', requireAuth, (req: AuthenticatedRequest, res) => {
    const enrollment = db.enrollUser(req.auth!.userId, String(req.params.id));
    if (!enrollment) {
      res.status(404).json({ error: 'course_not_found' });
      return;
    }
    res.json({ enrollment });
  });

  app.post('/api/courses/:id/progress', requireAuth, (req: AuthenticatedRequest, res) => {
    const lessonId = typeof req.body?.lessonId === 'string' ? req.body.lessonId : '';
    const enrollment = db.completeLesson(req.auth!.userId, String(req.params.id), lessonId);
    if (!enrollment) {
      res.status(404).json({ error: 'course_or_lesson_not_found' });
      return;
    }
    res.json({ enrollment });
  });

  app.post('/api/admin/courses', requireAuth, requireRole(['TRAINER', 'ADMIN']), (req, res) => {
    const titleAr = String(req.body?.titleAr ?? '').trim();
    const titleFr = String(req.body?.titleFr ?? '').trim();
    const categoryAr = String(req.body?.categoryAr ?? 'الزراعة المستدامة').trim();
    const categoryFr = String(req.body?.categoryFr ?? 'Agriculture durable').trim();
    const instructorName = String(req.body?.instructorName ?? 'فريق التكوين AfriGa3').trim();
    if (titleAr.length < 4 || titleFr.length < 4) {
      res.status(400).json({ error: 'course_titles_required' });
      return;
    }
    const created = db.createCourse({
      titleAr,
      titleFr,
      descriptionAr: String(req.body?.descriptionAr ?? 'دورة تطبيقية متكاملة للفلاحين الشباب في شمال أفريقيا.').trim(),
      descriptionFr: String(req.body?.descriptionFr ?? 'Parcours pratique dédié aux jeunes agriculteurs en Afrique du Nord.').trim(),
      categoryAr,
      categoryFr,
      instructorName,
    });
    res.status(201).json({ course: created });
  });

  // Funding & Grants
  app.get('/api/funding/grants', (_req, res) => {
    res.json({ grants: db.getGrants() });
  });

  app.get('/api/funding/applications', requireAuth, (req: AuthenticatedRequest, res) => {
    const isReviewer = req.auth!.role === 'PARTNER' || req.auth!.role === 'ADMIN';
    const applications = db.getFundingApplications(isReviewer ? undefined : req.auth!.userId);
    res.json({ applications });
  });

  app.post('/api/funding/upload', requireAuth, upload.single('businessPlan'), (req: AuthenticatedRequest, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'file_missing' });
      return;
    }
    const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
    const hasPdfMagic = file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    if (!isPdfExt || !hasPdfMagic) {
      res.status(400).json({ error: 'invalid_pdf_file' });
      return;
    }
    const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const targetPath = path.resolve(UPLOADS_DIR, safeName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'invalid_path' });
      return;
    }
    fs.writeFileSync(targetPath, file.buffer);
    res.status(201).json({
      fileName: file.originalname,
      fileUrl: `/api/funding/files/${safeName}`,
    });
  });

  app.get('/api/funding/sample-plan.pdf', (_req, res) => {
    const minimalPdf = `%PDF-1.4
1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj
2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj
3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj
4 0 obj << /Length 96 >> stream
BT /F1 16 Tf 72 700 Td (AfriGa3 Sample Agricultural Business Plan - Solar Irrigation) Tj ET
endstream endobj
5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000241 00000 n 
0000000387 00000 n 
trailer << /Size 6 /Root 1 0 R >>
startxref
455
%%EOF`;
    res.type('application/pdf').send(Buffer.from(minimalPdf, 'utf8'));
  });

  app.get('/api/funding/files/:fileName', requireAuth, (req, res) => {
    const safeBase = path.basename(String(req.params.fileName));
    const resolved = path.resolve(UPLOADS_DIR, safeBase);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ error: 'file_not_found' });
      return;
    }
    res.type('application/pdf').sendFile(resolved);
  });

  app.post('/api/funding/applications', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = fundingAppSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'validation_failed',
        issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    const user = db.ensureUserFromAuth(req.auth!);
    if (!user) {
      res.status(404).json({ error: 'user_not_found' });
      return;
    }
    const created = db.createFundingApplication({
      userId: user.id,
      applicantName: user.fullName,
      grantId: parsed.data.grantId,
      projectTitle: parsed.data.projectTitle,
      requestedAmountUsd: parsed.data.requestedAmountUsd,
      countryCode: parsed.data.countryCode,
      regionId: parsed.data.regionId,
      summary: parsed.data.summary,
      businessPlanFileName: parsed.data.businessPlanFileName,
      businessPlanUrl: parsed.data.businessPlanUrl,
      status: parsed.data.submitImmediately ? 'SUBMITTED' : 'DRAFT',
    });
    res.status(201).json({ application: created });
  });

  app.patch('/api/admin/funding/:id/status', requireAuth, requireRole(['PARTNER', 'ADMIN']), (req, res) => {
    const statusParsed = FundingStatusSchema.safeParse(req.body?.status);
    if (!statusParsed.success) {
      res.status(400).json({ error: 'invalid_status' });
      return;
    }
    const notes = typeof req.body?.reviewerNotes === 'string' ? req.body.reviewerNotes.trim() : null;
    const result = db.transitionFundingApplication(String(req.params.id), statusParsed.data, notes);
    if (!result.ok) {
      res.status(result.error === 'not_found' ? 404 : 400).json({ error: result.error });
      return;
    }
    res.json({ application: result.app });
  });

  // Network
  app.get('/api/network/members', (_req, res) => {
    res.json({ members: db.getNetworkMembers() });
  });

  app.post('/api/network/connect/:memberId', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = db.toggleNetworkConnection(String(req.params.memberId), req.auth!.userId);
    if (!updated) {
      res.status(404).json({ error: 'member_not_found' });
      return;
    }
    res.json({ member: updated });
  });

  // Notifications
  app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ notifications: db.getNotificationsForUser(req.auth!.userId) });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ notifications: db.markNotificationsRead(req.auth!.userId) });
  });

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const message = err instanceof Error ? err.message : 'internal_server_error';
    if (!res.headersSent) {
      res.status(500).json({ error: message });
    }
  });

  return app;
}
