import { TEAMS, type TeamSlug } from "../../shared/teams.ts";

/** Bit 7 is Alpha and bit 0 is Hotel. A team’s own location is not stored in the mask. */
export function visibilityBit(slug: TeamSlug): number {
  const index = TEAMS.findIndex((team) => team.slug === slug);
  return 1 << (TEAMS.length - 1 - index);
}

export function withVisibility(mask: number, slug: TeamSlug): number {
  return mask | visibilityBit(slug);
}

export function withoutVisibility(mask: number, slug: TeamSlug): number {
  return mask & ~visibilityBit(slug);
}

export function hasVisibility(mask: number, slug: TeamSlug): boolean {
  return (mask & visibilityBit(slug)) !== 0;
}
