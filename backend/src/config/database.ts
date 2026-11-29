import { PrismaClient } from "@prisma/client";
import { config } from "./index";

// Singleton pattern – reuse the same connection in development
// (Next.js hot-reload friendly pattern for Node services too)

declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

export const prisma: PrismaClient =
  global.__prisma ??
  new PrismaClient({
    log:
      config.nodeEnv === "development"
        ? ["query", "warn", "error"]
        : ["warn", "error"],
  });

if (config.nodeEnv !== "production") {
  global.__prisma = prisma;
}
