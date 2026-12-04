import { NORTH_AFRICA_COUNTRIES } from '../src/shared/countries';

/**
 * Prisma Seed Entrypoint for AfriGa3 PostgreSQL 16 Database.
 * Seeds North African countries (DZ, TN, MA, MR, LY, EG) with international dial codes
 * and fully translated regions in nameAr, nameFr, and nameEn.
 */
export async function seedDatabase(prisma: {
  country: { upsert: (args: unknown) => Promise<unknown> };
  region: { upsert: (args: unknown) => Promise<unknown> };
}) {
  for (const country of NORTH_AFRICA_COUNTRIES) {
    await prisma.country.upsert({
      where: { code: country.code },
      update: {
        dialCode: country.dialCode,
        nameAr: country.nameAr,
        nameFr: country.nameFr,
        nameEn: country.nameEn,
      },
      create: {
        code: country.code,
        dialCode: country.dialCode,
        nameAr: country.nameAr,
        nameFr: country.nameFr,
        nameEn: country.nameEn,
      },
    });

    for (const region of country.regions) {
      await prisma.region.upsert({
        where: { id: region.id },
        update: {
          countryCode: country.code,
          nameAr: region.nameAr,
          nameFr: region.nameFr,
          nameEn: region.nameEn,
        },
        create: {
          id: region.id,
          countryCode: country.code,
          nameAr: region.nameAr,
          nameFr: region.nameFr,
          nameEn: region.nameEn,
        },
      });
    }
  }
}
