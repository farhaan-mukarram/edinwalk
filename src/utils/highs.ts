import type { Highs } from "highs";

/** Solves a model, and returns the yes or no choices that came out as yes. */
export const chosenBy = (
  highs: Pick<Highs, "solve">,
  model: string,
): string[] => {
  // Every model's values are whole numbers, so an answer within 0.9 of the best is the best
  const options = { mip_rel_gap: 0, mip_abs_gap: 0.9, output_flag: false };
  const yes = ({ Columns }: ReturnType<Highs["solve"]>) =>
    Object.values(Columns)
      .filter((c) => "Primal" in c && c.Primal > 0.5)
      .map((c) => c.Name);
  // After 5 seconds it takes the best walk found so far, so a slow phone still gets one.
  // If it has none by then, that doesn't mean nothing fits, so let it finish.
  let answer = highs.solve(model, { ...options, time_limit: 5 });
  if (answer.Status === "Time limit reached" && !yes(answer).length)
    answer = highs.solve(model, options);
  const { Columns, Status } = answer;
  if (
    !Object.values(Columns).some((c) => "Primal" in c && c.Primal !== undefined)
  )
    throw new Error(`HiGHS found no answer: ${Status}`);
  return yes(answer);
};
