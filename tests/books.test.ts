import { describe, expect, it } from "vitest";
import { distanceMeters, requiresReturn } from "../src/modules/books/books.logic";
import { buildObjectKey, presignPutUrl } from "../src/modules/upload/upload.logic";

describe("books + upload", () => {
  it("Library return লাগে, Onindo লাগে না", () => {
    expect(requiresReturn("LIBRARY")).toBe(true);
    expect(requiresReturn("ONINDO")).toBe(false);
  });
  it("Uttara থেকে Mirpur প্রায় 6-8km", () => {
    const d = distanceMeters(23.8759, 90.3795, 23.8223, 90.3654);
    expect(d).toBeGreaterThan(5000);
    expect(d).toBeLessThan(9000);
  });
  it("object key server-side namespace-এ", () => {
    expect(buildObjectKey("posts", "user1", "image/jpeg")).toMatch(/^posts\/user1\/[0-9a-f-]+\.jpg$/);
  });
  it("presigned URL-এ signature থাকে", () => {
    const url = presignPutUrl({
      bucket: "b", region: "ap-southeast-1", accessKeyId: "AK", secretAccessKey: "SK",
      key: "posts/u/x.jpg", contentType: "image/jpeg", contentLength: 123,
      now: new Date("2026-12-31T00:00:00Z"),
    });
    expect(url).toContain("X-Amz-Signature=");
    expect(url).toContain("b.s3.ap-southeast-1.amazonaws.com/posts/u/x.jpg");
  });
});
