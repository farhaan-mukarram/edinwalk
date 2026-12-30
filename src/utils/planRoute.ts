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
  /** Longest anyone should wait outside a stop */
  maxWait: number;
  /** Where the walk sets off from. Left out, it begins at the best first stop. */
  origin?: string;
}

const walkTo = (input: RouteInput, from: string | undefined, stop: Candidate) =>
  from === undefined || from === stop.id ? 0 : input.walkMin(from, stop.id);

const visit = (input: RouteInput, from: string | undefined, now: number, stop: Candidate, walkMin = walkTo(input, from, stop)): Visit | null => {
  if (!stop.open || (from === undefined && stop.cantBeFirst)) return null;
  if (from !== stop.id && now < (stop.setOffFrom ?? -Infinity)) return null;
  const arrive = Math.max(now + walkMin, stop.open.from);
  if (arrive - walkMin - now > input.maxWait) return null;
  const leave = arrive + stop.visitMin;
  return leave <= Math.min(stop.open.to, input.end) ? { id: stop.id, walkMin, arrive, leave } : null;
};

const finish = (stop: Candidate, { leave }: Visit) => leave + (stop.walkBackMin ?? 0);

/** Times a fixed list of stops, or returns null if any of them no longer fits. */
export const timeRoute = (input: RouteInput, ids: string[]): Visit[] | null => {
  const route: Visit[] = [];
  let stop: Candidate | undefined;
  for (const id of ids) {
    stop = input.candidates.find((c) => c.id === id);
    const last = route.at(-1);
    const next = stop && visit(input, last?.id ?? input.origin, last?.leave ?? input.start, stop);
    if (!next) return null;
    route.push(next);
  }
  return stop && finish(stop, route.at(-1)!) > input.end ? null : route;
};

/**
 * Finds the most valuable route that fits, and the quickest of those that tie. If they finish
 * together because the last stop has to wait, it takes the one that gets there first.
 * Exact: for each set of stops and last stop, only the earliest finish can matter, unless a stop
 * still to come opens, or can be set off for, so late that finishing later helps. Then it keeps them all.
 */
// shortcut: work doubles with each extra candidate, switch to a heuristic above about 16 per theme
export const planRoute = (input: RouteInput): Visit[] => {
  const stops = input.candidates.filter((c) => c.open && c.value > 0);
  const n = stops.length;
  const walks = stops.map((from) => stops.map((to) => walkTo(input, from.id, to)));
  const values = new Array<number>(2 ** n).fill(0);
  interface State {
    visit: Visit;
    last: number;
    /** When we get there, before any wait */
    ready: number;
    before?: State;
  }
  const states: (State[] | undefined)[] = new Array(2 ** n * n);
  // From when leaving earlier is never worse, for all the stops not in each set
  const settled = new Array<number>(2 ** n).fill(-Infinity);
  for (let set = 2 ** n - 2; set >= 0; set--) {
    const missing = 31 - Math.clz32(~set & (set + 1));
    const { open, setOffFrom = -Infinity } = stops[missing];
    settled[set] = Math.max(settled[set | (1 << missing)], open!.from - input.maxWait, setOffFrom);
  }
  let best: State | undefined;
  let bestValue = 0;
  let bestFinish = Infinity;
  /** True if a and its tie-breaker come before b */
  const sooner = (a: number, aReady: number, b: number, bReady: number) =>
    a < b || (a === b && aReady < bReady);

  /** True if one arrival is no later than another, and can't be too early for a stop further on */
  const beats = (set: number, leave: number, ready: number, other: number, otherReady: number) =>
    leave === other ? ready <= otherReady : leave < other && leave >= settled[set];

  const consider = (set: number, last: number, value: number, found: Visit | null, before?: State) => {
    if (!found) return;
    const slot = set * n + last;
    const ready = (before?.visit.leave ?? input.start) + found.walkMin;
    const old = states[slot];
    if (old) for (const o of old) if (beats(set, o.visit.leave, o.ready, found.leave, ready)) return;
    const state = { visit: found, last, ready, before };
    if (!old) states[slot] = [state];
    else if (old.length === 1 && beats(set, found.leave, ready, old[0].visit.leave, old[0].ready)) old[0] = state;
    else states[slot] = [...old.filter((o) => !beats(set, found.leave, ready, o.visit.leave, o.ready)), state];
    const finished = finish(stops[last], found);
    if (finished > input.end) return; // can't end here, but can still lead to another stop
    if (value > bestValue || (value === bestValue && best && sooner(finished, ready, bestFinish, best.ready))) {
      best = state;
      bestValue = value;
      bestFinish = finished;
    }
  };

  stops.forEach((stop, i) => consider(1 << i, i, stop.value, visit(input, input.origin, input.start, stop)));
  for (let set = 1; set < 2 ** n; set++) {
    const first = 31 - Math.clz32(set & -set);
    const value = (values[set] = values[set & (set - 1)] + stops[first].value);
    for (let last = 0; last < n; last++) {
      for (const state of states[set * n + last] ?? [])
        for (let i = 0; i < n; i++) {
          if (set & (1 << i)) continue;
          // Most routes lose to one we already have, so check that before building them
          const seen = states[(set | (1 << i)) * n + i]?.[0];
          const ready = state.visit.leave + walks[last][i];
          const leave = Math.max(ready, stops[i].open!.from) + stops[i].visitMin;
          if (seen && beats(set | (1 << i), seen.visit.leave, seen.ready, leave, ready)) continue;
          const next = visit(input, stops[last].id, state.visit.leave, stops[i], walks[last][i]);
          consider(set | (1 << i), i, value + stops[i].value, next, state);
        }
    }
  }

  const route: Visit[] = [];
  for (let state = best; state; state = state.before) route.unshift(state.visit);
  return route;
};
