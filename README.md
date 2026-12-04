# AfriGa3 — منصة تمكين الفلاحات والفلاحين الشباب في أفريقيا

منصة ويب متجاوبة (PWA / Mobile-First) تدعم اللغة العربية (RTL) والفرنسية (LTR) بالكامل لتمكين الفلاحين الشباب عبر ثلاث ركائز:
1. **التكوين الفلاحي (LMS)**: دورات تطبيقية ببث متكيف (HLS 360p / 720p) مع محاكاة الشبكة البطيئة (Slow 3G) وإصدار شهادة إتمام بصيغة PDF تلقائياً عند بلوغ 100%.
2. **الوصول إلى التمويل والمنح**: رفع خطط العمل بصيغة PDF وتتبع حالة الملف (`DRAFT → SUBMITTED → UNDER_REVIEW → APPROVED / REJECTED`).
3. **الشبكات المهنية**: دليل التعاونيات والمرشدين الفلاحيين عبر دول شمال أفريقيا الست (الجزائر، تونس، المغرب، موريتانيا، ليبيا، مصر).

## التشغيل المحلي (Local Development)

```bash
npm install
npm run dev
```

- التطبيق والـ API يعملان معاً على `http://localhost:3000`.
- توثيق نقاط الـ API التفاعلي (Swagger / OpenAPI 3.0): `http://localhost:3000/api/docs`.

## الفحص والاختبار (Tests & Typecheck)

```bash
npm run lint
npx tsx --test src/shared/validation.test.ts
npm run build
```

## التشغيل عبر الحاويات (Staging / Production)

```bash
docker compose -f infra/docker-compose.yml up -d --build
```

- تتوفر ملفات البنية التحتية الكاملة في `infra/` (`Dockerfile.api`, `Dockerfile.web`, `docker-compose.yml`, `nginx/default.conf`) ومخطط قاعدة البيانات في `prisma/schema.prisma` و`prisma/seed.ts`.
