import { describe, expect, it } from "vitest";

import { isLocalRankingEditingRequest } from "./local-ranking-access";

describe("local ranking write gate", () => {
  it("requires the explicit server flag and a loopback host", () => {
    expect(isLocalRankingEditingRequest(new Request("http://localhost/api/rankings"), true)).toBe(true);
    expect(isLocalRankingEditingRequest(new Request("http://127.0.0.1:3000/api/rankings"), true)).toBe(true);
    expect(isLocalRankingEditingRequest(new Request("https://fantasy-market.example/api/rankings"), true)).toBe(false);
    expect(isLocalRankingEditingRequest(new Request("http://localhost/api/rankings"), false)).toBe(false);
  });

  it("does not trust a forwarded public hostname", () => {
    const request = new Request("http://localhost/api/rankings", {
      headers: { "x-forwarded-host": "fantasy-market.example" },
    });
    expect(isLocalRankingEditingRequest(request, true)).toBe(false);
  });
});
