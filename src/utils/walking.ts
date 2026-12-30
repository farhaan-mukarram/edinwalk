import climbs from "../data/climbs.json";
import metres from "../data/walks.json";

/** An easy walking speed, so nobody has to rush. Shown to visitors. */
export const WALKING_KMH = 4;

export const metresBetween = (a: string, b: string) => {
  const walks: Record<string, number> = metres;
  return walks[`${a}|${b}`] ?? walks[`${b}|${a}`];
};

/** Metres of climb on the way from a to b */
export const climbBetween = (a: string, b: string) => {
  const all = climbs as unknown as Record<string, [up: number, down: number]>;
  return all[`${a}|${b}`]?.[0] ?? all[`${b}|${a}`][1];
};

/** Scarf's rule: a metre up takes as long as about 8 on the flat. */
export const walkMin = (a: string, b: string) =>
  Math.ceil(
    (metresBetween(a, b) + 8 * climbBetween(a, b)) /
      ((WALKING_KMH * 1000) / 60),
  );
