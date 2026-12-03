import type { Config } from "jest";

// Set test environment before anything else
process.env["NODE_ENV"] = "test";

const config: Config = {
  preset: "ts-jest",
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.ts"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { tsconfig: "tsconfig.json" }],
  },
  clearMocks: true,
  verbose: true,
};

export default config;
