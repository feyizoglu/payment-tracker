import { afterEach, describe, expect, it, vi } from "vitest";
import { openedJson } from "./opened-json";
import { seal } from "./sealed";

afterEach(() => vi.unstubAllEnvs());

describe("openedJson", () => {
  it("answers with the decrypted list", async () => {
    const res = openedJson("GET /x", [{ id: "a", ...seal("payments", { name: "Rent" }) }]);
    expect([res.status, await res.json()]).toEqual([200, [{ id: "a", name: "Rent" }]]);
  });

  it("answers with the status it is given", () => {
    expect(openedJson("POST /x", {}, 201).status).toBe(201);
  });

  it("refuses a list with an unreadable value, and logs which row it is", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const res = openedJson("GET /x", [{ id: "a", name: "Rent" }, { id: "b", name_enc: "v1.bad.bad" }]);
    expect([res.status, await res.json()]).toEqual([500, { error: "Some records could not be read" }]);
    expect(log).toHaveBeenCalledWith("GET /x: name of row b cannot be decrypted");
  });

  it("does not pass a missing key off as a damaged row", () => {
    const data = [{ id: "a", ...seal("payments", { name: "Rent" }) }];
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    expect(() => openedJson("GET /x", data)).toThrow("DATA_ENCRYPTION_KEY");
  });
});
