export function isLocalRankingEditingRequest(request: Request, enabled: boolean): boolean {
  if (!enabled) return false;
  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost?.split(",")[0].trim() || new URL(request.url).host;
  const hostname = host.replace(/^\[/, "").replace(/\](?::\d+)?$/, "").split(":")[0];
  return hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
}
