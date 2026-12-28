import { afterEach, expect, it, vi } from "vitest";
import { keyFingerprint } from "@/lib/sealed";
import { GET } from "./route";

afterEach(() => vi.unstubAllEnvs());

it("answers with the fingerprint and not with the key", async () => {
  const body = await GET().text();
  expect(JSON.parse(body)).toEqual({ fingerprint: keyFingerprint() });
  expect(body).not.toContain(process.env.DATA_ENCRYPTION_KEY);
});

it("fails without a key", () => {
  vi.stubEnv("DATA_ENCRYPTION_KEY", "");
  expect(() => GET()).toThrow("DATA_ENCRYPTION_KEY");
});
