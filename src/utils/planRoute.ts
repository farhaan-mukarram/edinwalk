export interface Candidate {
  id: string;
  visitMin: number;
  /** How much the stop is worth. Higher is better. */
  value: number;
  /** Minutes since midnight. Null when closed all day. */
  open: { from: number; to: number } | null;
  /** True if visitors have to walk here from somewhere else first */
  cantBeFirst?: boolean;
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
  /** Where the walk sets off from. Left out, it begins at the best first stop. */
  origin?: string;
}

const visit = (input: RouteInput, from: string | undefined, now: number, stop: Candidate): Visit | null => {
  if (!stop.open || (from === undefined && stop.cantBeFirst)) return null;
  const walkMin = from === undefined || from === stop.id ? 0 : input.walkMin(from, stop.id);
  const arrive = Math.max(now + walkMin, stop.open.from);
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
 * Exact: for each set of stops and last stop, only the earliest finish can matter.
 */
// shortcut: work doubles with each extra candidate, switch to a heuristic above about 16 per theme
export const planRoute = (input: RouteInput): Visit[] => {
  const stops = input.candidates.filter((c) => c.open && c.value > 0);
  const n = stops.length;
  interface State {
    visit: Visit;
    last: number;
    /** When we get there, before any wait */
    ready: number;
    before?: State;
  }
  const states: (State | undefined)[] = new Array(2 ** n * n);
  let best: State | undefined;
  let bestValue = 0;
  let bestFinish = Infinity;
  /** True if a and its tie-breaker come before b */
  const sooner = (a: number, aReady: number, b: number, bReady: number) =>
    a < b || (a === b && aReady < bReady);

  const consider = (set: number, last: number, value: number, found: Visit | null, before?: State) => {
    if (!found) return;
    const slot = set * n + last;
    const ready = (before?.visit.leave ?? input.start) + found.walkMin;
    const old = states[slot];
    if (old && !sooner(found.leave, ready, old.visit.leave, old.ready)) return;
    const state = { visit: found, last, ready, before };
    states[slot] = state;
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
    const value = stops.reduce((sum, stop, i) => (set & (1 << i) ? sum + stop.value : sum), 0);
    for (let last = 0; last < n; last++) {
      const state = states[set * n + last];
      if (!state) continue;
      for (let i = 0; i < n; i++) {
        if (set & (1 << i)) continue;
        const next = visit(input, stops[last].id, state.visit.leave, stops[i]);
        consider(set | (1 << i), i, value + stops[i].value, next, state);
      }
    }
  }

  const route: Visit[] = [];
  for (let state = best; state; state = state.before) route.unshift(state.visit);
  return route;
};
