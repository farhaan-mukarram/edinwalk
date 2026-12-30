import type { Highs } from "highs";

/** Solves a model, and returns the yes or no choices that came out as yes. */
export const chosenBy = (highs: Pick<Highs, "solve">, model: string): string[] => {
  // Every model's values are whole numbers, so an answer within 0.9 of the best is the best.
  // After 5 seconds it takes the best walk found so far, so a slow phone still gets one.
  const { Columns, Status } = highs.solve(model, { time_limit: 5, mip_rel_gap: 0, mip_abs_gap: 0.9, output_flag: false });
  const columns = Object.values(Columns);
  if (!columns.some((c) => "Primal" in c && c.Primal !== undefined)) throw new Error(`HiGHS found no answer: ${Status}`);
  return columns.filter((c) => "Primal" in c && c.Primal > 0.5).map((c) => c.Name);
};
