import { describe, expect, it } from "vitest";
import request from "supertest";
import { createApp } from "../src/app";

describe("GET /api/v2/health", () => {
  it("DB + Redis ঠিক থাকলে 200 ok", async () => {
    const app = createApp({
      healthCheckers: {
        database: async () => true,
        redis: async () => true,
      },
    });
    const response = await request(app).get("/api/v2/health");
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe("ok");
    expect(response.body.data.checks).toEqual({ database: "ok", redis: "ok" });
  });

  it("Redis down থাকলে 503 degraded", async () => {
    const app = createApp({
      healthCheckers: {
        database: async () => true,
        redis: async () => {
          throw new Error("connection refused");
        },
      },
    });
    const response = await request(app).get("/api/v2/health");
    expect(response.status).toBe(503);
    expect(response.body.data.status).toBe("degraded");
    expect(response.body.data.checks.redis).toBe("error");
  });
});

describe("unknown route", () => {
  it("404 with consistent error shape", async () => {
    const app = createApp({
      healthCheckers: { database: async () => true, redis: async () => true },
    });
    const response = await request(app).get("/does-not-exist");
    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: {
        code: "NOT_FOUND",
        message: "Route not found: GET /does-not-exist",
      },
    });
  });
});
