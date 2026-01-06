import { PrismaClient } from "../generated/prisma";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding database...");

  await prisma.user.upsert({
    where: { channel_channelUserId: { channel: "test", channelUserId: "1" } },
    create: {
      channel: "test",
      channelUserId: "1",
      email: "test@example.com",
      name: "Test User",
    },
    update: {},
  });

  console.log("Seed completed.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
