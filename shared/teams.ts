/** Fixed roster. V1 has no team signup and these names do not change. */
export const TEAMS = [
  { slug: "alpha", name: "Alpha" },
  { slug: "bravo", name: "Bravo" },
  { slug: "charlie", name: "Charlie" },
  { slug: "delta", name: "Delta" },
  { slug: "echo", name: "Echo" },
  { slug: "foxtrot", name: "Foxtrot" },
  { slug: "golf", name: "Golf" },
  { slug: "hotel", name: "Hotel" },
] as const;

export type Team = (typeof TEAMS)[number];
export type TeamSlug = Team["slug"];

export function teamBySlug(slug: string): Team | undefined {
  return TEAMS.find((team) => team.slug === slug);
}

export function teamByName(name: string): Team | undefined {
  const needle = name.toLowerCase();
  return TEAMS.find((team) => team.name.toLowerCase() === needle || team.slug === needle);
}
