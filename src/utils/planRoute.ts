import { solve } from "./solver";

export interface Candidate {
  id: string;
  visitMin: number;
  /** How much the stop is worth. Higher is better. */
  value: number;
  /** Minutes since midnight. Null when closed all day. */
  open: { from: number; to: number } | null;
  /** True if visitors have to walk here from somewhere else first */
  cantBeFirst?: boolean;
  /** Earliest time to start walking here from somewhere else */
  setOffFrom?: number;
  /** Time to get back to the city if the walk finishes here */
  walkBackMin?: number;
}

export interface Visit {
  id: string;
  walkMin: number;
  arrive: number;
  leave: number;
}

export interface RouteInput {
  candidates: Candidate[];
  walkMin: (from: string, to: string) => number;
  start: number;
  end: number;
  /** Set off as late as possible, and treat start as only the earliest time to */
  late?: boolean;
  /** Longest anyone should wait outside a stop */
  maxWait: number;
  /** Where the walk sets off from. Left out, it begins at the best first stop. */
  origin?: string;
}

const walkTo = (input: RouteInput, from: string | undefined, to: string) =>
  from === undefined || from === to ? 0 : input.walkMin(from, to);

const visit = (
  input: RouteInput,
  from: string | undefined,
  now: number,
  stop: Candidate,
): Visit | null => {
  if (!stop.open || (from === undefined && stop.cantBeFirst)) return null;
  if (from !== stop.id && now < (stop.setOffFrom ?? -Infinity)) return null;
  const walkMin = walkTo(input, from, stop.id);
  const arrive = Math.max(now + walkMin, stop.open.from);
  if (arrive - walkMin - now > input.maxWait) return null;
  const leave = arrive + stop.visitMin;
  return leave <= Math.min(stop.open.to, input.end)
    ? { id: stop.id, walkMin, arrive, leave }
    : null;
};

const timeFrom = (
  input: RouteInput,
  start: number,
  ids: string[],
): Visit[] | null => {
  const route: Visit[] = [];
  let stop: Candidate | undefined;
  for (const id of ids) {
    stop = input.candidates.find((c) => c.id === id);
    const last = route.at(-1);
    const next =
      stop &&
      visit(input, last?.id ?? input.origin, last?.leave ?? start, stop);
    if (!next) return null;
    route.push(next);
  }
  return route.length &&
    route.at(-1)!.leave + (stop?.walkBackMin ?? 0) > input.end
    ? null
    : route;
};

/** Times a fixed list of stops, or returns null if any of them no longer fits. */
export const timeRoute = (input: RouteInput, ids: string[]): Visit[] | null => {
  for (
    let start = input.late ? input.end : input.start;
    start >= input.start;
    start--
  ) {
    const route = timeFrom(input, start, ids);
    if (route) return route;
  }
  return null;
};

/**
 * Writes the walk as a model for HiGHS, in the CPLEX LP format.
 * All times are in minutes after input.start.
 *
 * Yes or no choices:   visit_i, first_i, last_i, go_i_j (walk from i to j), wait_i (for i to open)
 * Times:               at_i (arrival), setOff, finish
 */
const writeModel = (input: RouteInput, stops: Candidate[]) => {
  const length = input.end - input.start;
  const latestStart = input.late ? length : 0;
  const maxWait = Math.min(input.maxWait, length);
  const after = (time: number) => time - input.start;
  const rules: string[] = [];
  const choices: string[] = [];
  const times = [`0 <= setOff <= ${latestStart}`, `0 <= finish <= ${length}`];
  const choice = (name: string) => {
    choices.push(name);
    return name;
  };
  // Rules that only count when a choice is made. `min` and `max` are the furthest the times can be
  // from the limit otherwise: the tighter they are, the faster HiGHS is.
  const atLeast = (time: string, limit: number, when: string, min: number) => {
    if (min < limit) rules.push(`${time} - ${limit - min} ${when} >= ${min}`);
  };
  const atMost = (time: string, limit: number, when: string, max: number) => {
    if (max > limit) rules.push(`${time} + ${max - limit} ${when} <= ${max}`);
  };

  const earliest = stops.map((s) => Math.max(0, after(s.open!.from)));
  const latest = stops.map(
    (s) => Math.min(length, after(s.open!.to)) - s.visitMin,
  );
  const into = stops.map((): string[] => []);
  const outOf = stops.map((): string[] => []);
  const firsts: string[] = [];
  const minutes: string[] = []; // everything that takes time

  stops.forEach((stop, i) => {
    choice(`visit_${i}`);
    times.push(`${earliest[i]} <= at_${i} <= ${latest[i]}`);
    minutes.push(`${stop.visitMin} visit_${i}`);
    // Waiting means arriving before it opens, so the visit starts as it does
    const wait = `${maxWait} ${choice(`wait_${i}`)}`;
    atMost(`at_${i}`, earliest[i], `wait_${i}`, latest[i]);

    /** The time from leaving one place to the start of this visit: the walk, and any wait */
    const arrive = (
      since: string,
      gap: number,
      when: string,
      sinceMin: number,
      sinceMax: number,
    ) => {
      atLeast(`at_${i} - ${since}`, gap, when, earliest[i] - sinceMax);
      atMost(`at_${i} - ${since} - ${wait}`, gap, when, latest[i] - sinceMin);
    };

    if (input.origin || !stop.cantBeFirst) {
      const first = choice(`first_${i}`);
      const walk = walkTo(input, input.origin, stop.id);
      firsts.push(first);
      into[i].push(first);
      minutes.push(`${walk} ${first}`);
      arrive("setOff", walk, first, 0, latestStart);
      if (input.origin !== stop.id)
        atLeast("setOff", after(stop.setOffFrom ?? input.start), first, 0);
    }

    const last = choice(`last_${i}`);
    const back = stop.walkBackMin ?? 0;
    outOf[i].push(last);
    minutes.push(`${back} ${last}`);
    atLeast(`finish - at_${i}`, stop.visitMin + back, last, -latest[i]);

    stops.forEach((from, j) => {
      const walk = walkTo(input, from.id, stop.id);
      if (i === j || earliest[j] + from.visitMin + walk > latest[i]) return;
      const go = choice(`go_${j}_${i}`);
      into[i].push(go);
      outOf[j].push(go);
      minutes.push(`${walk} ${go}`);
      arrive(`at_${j}`, from.visitMin + walk, go, earliest[j], latest[j]);
      atLeast(
        `at_${j}`,
        after(stop.setOffFrom ?? input.start) - from.visitMin,
        go,
        earliest[j],
      );
    });
  });

  const oneWay = (names: string[], i: number) =>
    rules.push(
      `${[...names, `- visit_${i}`].join(" + ").replace("+ -", "-")} = 0`,
    );
  stops.forEach((_, i) => {
    oneWay(into[i], i);
    oneWay(outOf[i], i);
  });
  if (firsts.length) rules.push(`${firsts.join(" + ")} <= 1`);
  // These two follow from the rules above, but saying them outright makes HiGHS many times faster
  rules.push(`finish - setOff - ${minutes.join(" - ")} >= 0`);
  const goes = new Set(choices);
  stops.forEach((_, i) =>
    stops.forEach((_, j) => {
      if (goes.has(`go_${i}_${j}`) && goes.has(`go_${j}_${i}`))
        rules.push(`go_${i}_${j} + go_${j}_${i} - visit_${i} <= 0`);
    }),
  );

  // The most valuable stops, then the shortest day: a day is under 1,440 minutes long
  const value = stops.map((s, i) => `${s.value * 1440} visit_${i}`).join(" + ");
  return `Maximize
 ${value} - finish + setOff
Subject To
 ${rules.join("\n ")}
Bounds
 ${times.join("\n ")}
Binary
 ${choices.join("\n ")}
End`;
};

/** Finds the most valuable route that fits, and the quickest of those that tie. HiGHS picks the stops and their order. */
export const planRoute = async (input: RouteInput): Promise<Visit[]> => {
  const stops = input.candidates.filter(
    ({ open, value, visitMin }) =>
      open &&
      value > 0 &&
      Math.max(open.from, input.start) + visitMin <=
        Math.min(open.to, input.end),
  );
  if (!stops.length) return [];
  const chosen = await solve(writeModel(input, stops));
  const next = new Map(
    chosen
      .filter((name) => name.startsWith("go_"))
      .map((name) => name.split("_").slice(1) as [string, string]),
  );
  const ids: string[] = [];
  let at = chosen.find((name) => name.startsWith("first_"))?.split("_")[1];
  while (at !== undefined) {
    ids.push(stops[Number(at)].id);
    at = next.get(at);
  }
  const route = timeRoute(input, ids);
  if (!route)
    throw new Error(`HiGHS planned a walk that breaks the rules: ${ids}`);
  return route;
};
