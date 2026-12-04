export const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'AfriGa3 Platform API',
    version: '1.0.0',
    description:
      'Pan-African Youth Agricultural Empowerment API covering Auth (JWT + SMS OTP + Google OAuth), Localized North Africa Regions, LMS Video Courses & Certificates, Funding Grants & PDF Applications, Professional Network, and RBAC Admin Controls.',
  },
  servers: [{ url: '/api', description: 'AfriGa3 API Gateway' }],
  paths: {
    '/countries': {
      get: {
        summary: 'List North African countries with international dial codes and localized regions (AR/FR/EN)',
        responses: { '200': { description: 'Array of countries and regions' } },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a new farmer account with Zod age (>=16) and E.164 phone validation',
        responses: { '201': { description: 'User created with HttpOnly JWT cookie' }, '400': { description: 'Validation error' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate via email and password',
        responses: { '200': { description: 'Authenticated session' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/google': {
      post: {
        summary: 'Authenticate via Google OAuth 2.0 and flag profile completion if missing fields',
        responses: { '200': { description: 'Session active' } },
      },
    },
    '/auth/complete-profile': {
      post: {
        summary: 'Complete country, region, international phone, and DOB (>=16) for OAuth users',
        responses: { '200': { description: 'Profile updated' } },
      },
    },
    '/auth/otp/send': {
      post: {
        summary: 'Send 6-digit SMS OTP (5-min TTL, rate-limited to 3 attempts/hour per user and IP)',
        responses: { '200': { description: 'OTP sent' }, '429': { description: 'Rate limit exceeded (3/hr)' } },
      },
    },
    '/auth/otp/verify': {
      post: {
        summary: 'Verify 6-digit SMS OTP code',
        responses: { '200': { description: 'Phone verified' }, '400': { description: 'Invalid or expired OTP' } },
      },
    },
    '/courses': {
      get: {
        summary: 'List agricultural LMS courses with lessons, HLS profiles, and current user progress',
        responses: { '200': { description: 'Courses catalog' } },
      },
    },
    '/courses/{id}/progress': {
      post: {
        summary: 'Record lesson completion and issue PDF certificate ID at 100% progress',
        responses: { '200': { description: 'Updated enrollment progress' } },
      },
    },
    '/funding/grants': {
      get: {
        summary: 'List active pan-African agricultural grants',
        responses: { '200': { description: 'Grants list' } },
      },
    },
    '/funding/upload': {
      post: {
        summary: 'Upload business plan PDF (validated %PDF- header, max 5MB)',
        responses: { '201': { description: 'Uploaded PDF metadata' } },
      },
    },
    '/funding/applications': {
      get: { summary: 'List funding applications for current user or all for PARTNER/ADMIN' },
      post: { summary: 'Submit or save draft funding application' },
    },
    '/admin/funding/{id}/status': {
      patch: {
        summary: 'RBAC (PARTNER/ADMIN): Transition application status DRAFT -> SUBMITTED -> UNDER_REVIEW -> APPROVED/REJECTED',
        responses: { '200': { description: 'Updated status & applicant notified' } },
      },
    },
    '/admin/courses': {
      post: {
        summary: 'RBAC (TRAINER/ADMIN): Publish a new agricultural training course',
        responses: { '201': { description: 'Created course' } },
      },
    },
    '/network/members': {
      get: { summary: 'List verified farmers, agronomists, and cooperatives across North Africa' },
    },
    '/notifications': {
      get: { summary: 'List user notifications' },
    },
  },
};

export function renderSwaggerHtml(): string {
  const specJson = JSON.stringify(OPENAPI_SPEC, null, 2);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AfriGa3 API Documentation — OpenAPI 3.0</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 0; background: #f8faf8; color: #0f172a; }
    header { background: #14532d; color: #fff; padding: 24px 32px; }
    header h1 { margin: 0 0 6px; font-size: 22px; }
    header p { margin: 0; opacity: 0.9; font-size: 14px; }
    main { max-width: 980px; margin: 28px auto; padding: 0 20px; }
    .endpoint { background: #fff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 16px 20px; margin-bottom: 12px; }
    .method { display: inline-block; font-family: monospace; font-weight: 700; font-size: 12px; padding: 3px 8px; border-radius: 6px; margin-right: 10px; }
    .get { background: #dbeafe; color: #1e40af; }
    .post { background: #dcfce7; color: #166534; }
    .patch { background: #fef3c7; color: #92400e; }
    .path { font-family: monospace; font-weight: 600; font-size: 14px; }
    .summary { margin: 8px 0 0; font-size: 14px; color: #475569; }
    pre { background: #0f172a; color: #e2e8f0; padding: 16px; border-radius: 10px; overflow-x: auto; font-size: 12px; }
  </style>
</head>
<body>
  <header>
    <h1>AfriGa3 Platform — Swagger / OpenAPI 3.0.3</h1>
    <p>REST API Reference · <a href="/api/openapi.json" style="color:#fde68a;">Download openapi.json</a> · <a href="/" style="color:#fff;">Return to App</a></p>
  </header>
  <main>
    ${Object.entries(OPENAPI_SPEC.paths)
      .flatMap(([path, methods]) =>
        Object.entries(methods).map(
          ([method, meta]) => `
        <div class="endpoint">
          <div><span class="method ${method}">${method.toUpperCase()}</span><span class="path">/api${path}</span></div>
          <p class="summary">${(meta as { summary: string }).summary}</p>
        </div>`,
        ),
      )
      .join('')}
    <h2>Raw OpenAPI Specification</h2>
    <pre>${specJson.replace(/</g, '&lt;')}</pre>
  </main>
</body>
</html>`;
}
