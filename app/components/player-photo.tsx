"use client";

import Image from "next/image";
import { useState } from "react";

import {
  getPlayerInitials,
  getSleeperPlayerPhotoUrl,
} from "@/lib/player-photo";

interface PlayerPhotoProps {
  playerId: string | null;
  playerName: string;
}

export function PlayerPhoto({ playerId, playerName }: PlayerPhotoProps) {
  const [hasError, setHasError] = useState(playerId === null);
  const className =
    "h-11 w-11 shrink-0 rounded-full bg-slate-100 ring-1 ring-slate-200";

  if (hasError || !playerId) {
    return (
      <span
        aria-label={`${playerName} photo unavailable`}
        className={`${className} inline-flex items-center justify-center text-xs font-bold text-slate-500`}
        role="img"
      >
        {getPlayerInitials(playerName)}
      </span>
    );
  }

  return (
    <Image
      alt={`${playerName} headshot`}
      className={`${className} object-cover object-top`}
      height={44}
      onError={() => setHasError(true)}
      sizes="44px"
      src={getSleeperPlayerPhotoUrl(playerId)}
      unoptimized
      width={44}
    />
  );
}
