/**
 * Database Seed Script
 * Creates an initial ADMIN user so the system can bootstrap.
 *
 * Usage:  npm run db:seed
 *
 * The admin password is read from the SEED_ADMIN_PASSWORD environment
 * variable.  If not set it defaults to "Admin@123" (development only –
 * change immediately in any real environment).
 */

import { PrismaClient, Role, Language } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? "admin@evaluator.local";
  const adminPassword =
    process.env.SEED_ADMIN_PASSWORD ?? "Admin@123";

  const existing = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (existing) {
    console.log(`Admin user already exists: ${adminEmail}`);
    return;
  }

  const passwordHash = await bcrypt.hash(adminPassword, 12);

  await prisma.user.create({
    data: {
      fullName: "System Administrator",
      email: adminEmail,
      passwordHash,
      role: Role.ADMIN,
      preferredLanguage: Language.ENGLISH,
      isActive: true,
    },
  });

  console.log(`✅  Admin user created: ${adminEmail}`);
  console.log(`    Default password:   ${adminPassword}`);
  console.log(`    ⚠️   Change this password immediately.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
