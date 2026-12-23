import "dotenv/config";
import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";

const databaseUrl =
  process.env.DATABASE_URL ||
  "postgresql://postgres:postgres@localhost:5432/mbbs_foundation";

const pool = new Pool({
  connectionString: databaseUrl,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

function createPrismaClient(): PrismaClient {
  const cachedClient = globalForPrisma.prisma as
    | (PrismaClient & Record<string, unknown>)
    | undefined;
  // If cached global client exists and has the latest models, reuse it
  if (
    cachedClient &&
    "college" in cachedClient &&
    "mBBSLearnerCertificate" in cachedClient &&
    "iAPAlsBlsNomination" in cachedClient &&
    "iAPAlsBlsRateLimitEvent" in cachedClient &&
    "iAPAlsBlsInstructorRegistry" in cachedClient &&
    "iAPAlsBlsRegistryAuditLog" in cachedClient &&
    "iAPAlsBlsInstructorVerificationToken" in cachedClient &&
    "iAPAlsBlsInstructorChangeRequest" in cachedClient &&
    "iAPAlsBlsInstructorCourseLog" in cachedClient
  ) {
    return globalForPrisma.prisma!;
  }
  const client = new PrismaClient({ adapter });
  if (process.env.NODE_ENV !== "production") {
    globalForPrisma.prisma = client;
  }
  return client;
}

export const prisma = createPrismaClient();
