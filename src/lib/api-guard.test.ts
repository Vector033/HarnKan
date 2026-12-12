import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "./api-guard";

function req(headers: Record<string, string>) {
  return new Request("https://harnkan-ten.vercel.app/api/slips/record", { method: "POST", headers });
}

describe("isSameOriginRequest", () => {
  it("allows same-origin and none Sec-Fetch-Site with matching origin", () => {
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-origin", origin: "https://harnkan-ten.vercel.app" }))).toBe(true);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "none" }))).toBe(true);
  });

  it("blocks cross-site, same-site, and foreign origins", () => {
    expect(isSameOriginRequest(req({ "sec-fetch-site": "cross-site", origin: "https://harnkan-ten.vercel.app" }))).toBe(false);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-site", origin: "https://harnkan-ten.vercel.app" }))).toBe(false);
    expect(isSameOriginRequest(req({ "sec-fetch-site": "same-origin", origin: "https://evil.example" }))).toBe(false);
  });
});
