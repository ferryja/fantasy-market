const SLEEPER_PLAYER_PHOTO_BASE_URL =
  "https://sleepercdn.com/content/nfl/players";

export function getSleeperPlayerPhotoUrl(playerId: string): string {
  const normalizedPlayerId = playerId.trim();
  if (!normalizedPlayerId) {
    throw new Error("Sleeper player id is required");
  }

  return `${SLEEPER_PLAYER_PHOTO_BASE_URL}/${encodeURIComponent(normalizedPlayerId)}.jpg`;
}

export function getPlayerInitials(fullName: string): string {
  const names = fullName.trim().split(/\s+/).filter(Boolean);
  if (names.length === 0) {
    return "?";
  }

  const firstInitial = names[0][0];
  const lastInitial = names.length > 1 ? names.at(-1)![0] : "";
  return `${firstInitial}${lastInitial}`.toUpperCase();
}
