import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
try {
  await db.user.upsert({
    where: { email: "demo@fictional.invalid" },
    update: {},
    create: {
      email: "demo@fictional.invalid",
      companies: {
        create: [
          {
            name: "Fictional Marigold Works",
            industry: "Construction",
            turnover: 30000000,
          },
          {
            name: "Fictional Delta Circuits",
            industry: "Electronics",
            turnover: 8500000,
          },
        ],
      },
    },
  });
} finally {
  await db.$disconnect();
}
