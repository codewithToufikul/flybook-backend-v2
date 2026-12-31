import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env";

describe("loadEnv", () => {
  it("valid env parse করে, CORS_ORIGINS list বানায়", () => {
    const env = loadEnv({
      NODE_ENV: "development",
      PORT: "4000",
      DATABASE_URL: "postgresql://u:p@localhost:5432/db",
      REDIS_URL: "redis://localhost:6379",
      JWT_ACCESS_SECRET: "test-secret-at-least-32-characters-long",
      CORS_ORIGINS: "http://localhost:5173, https://flybook.com.bd",
    });
    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toEqual([
      "http://localhost:5173",
      "https://flybook.com.bd",
    ]);
  });

  it("DATABASE_URL না থাকলে fail করে", () => {
    expect(() =>
      loadEnv({ REDIS_URL: "redis://localhost:6379" }),
    ).toThrow(/DATABASE_URL/);
  });
});
