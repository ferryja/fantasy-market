import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "../app/api/rankings/route";

afterEach(() => vi.unstubAllEnvs());

describe("local rankings API", () => {
  it("refuses writes in production even if the local flag is set", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("RANKINGS_LOCAL_EDITING", "true");
    const response = await POST(new Request("http://localhost/api/rankings", { method: "POST" }));
    expect(response.status).toBe(403);
  });

  it("refuses non-loopback writes in development", async () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("RANKINGS_LOCAL_EDITING", "true");
    const response = await POST(new Request("https://fantasy-market.example/api/rankings", { method: "POST" }));
    expect(response.status).toBe(403);
  });
});
