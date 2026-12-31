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

/** A walk so far. Where it can go next depends only on the places used, the last one and the time. */
interface Walk {
  visits: Visit[];
  /** The places visited, as one bit each */
  used: number;
  last?: Candidate;
  setOff: number;
  leave: number;
  value: number;
}

/**
 * Finds the most valuable route that fits, and the quickest of those that tie, with the Held-Karp algorithm.
 * It grows every walk by one stop at a time. Of the walks that used the same places and ended at the same one,
 * it keeps only the best, as the others can't lead to anything better. See docs/route-planner.md.
 *
 * shortcut: the work can double with each extra place, so time it again before a theme has more than 20.
 */
export const planRoute = (input: RouteInput): Visit[] => {
  // From here on, being earlier is always better. Before it, a walk could be too early for a stop.
  const allOpen = Math.max(
    ...input.candidates.map((c) =>
      Math.max(c.open?.from ?? 0, c.setOffFrom ?? 0),
    ),
  );
  let walks: Walk[] = [];
  for (
    let setOff = input.late ? input.end : input.start;
    setOff >= input.start;
    setOff--
  )
    walks.push({ visits: [], used: 0, setOff, leave: setOff, value: 0 });

  let best = { visits: [] as Visit[], value: 0, length: 0 };
  while (walks.length) {
    const longer = new Map<string, Walk>();
    for (const walk of walks)
      input.candidates.forEach((stop, i) => {
        if (walk.used & (1 << i)) return;
        const next = visit(
          input,
          walk.last?.id ?? input.origin,
          walk.leave,
          stop,
        );
        if (!next) return;
        const { leave } = next;
        const used = walk.used | (1 << i);
        const time = !input.late && leave >= allOpen ? "any" : leave;
        const key = `${used} ${i} ${time}`;
        const rival = longer.get(key);
        if (
          rival &&
          (rival.leave < leave ||
            (rival.leave === leave && rival.setOff >= walk.setOff))
        )
          return;
        longer.set(key, {
          visits: [...walk.visits, next],
          used,
          last: stop,
          setOff: walk.setOff,
          leave,
          value: walk.value + stop.value,
        });
      });
    walks = [...longer.values()];

    for (const { visits, last, leave, setOff, value } of walks) {
      const finish = leave + (last?.walkBackMin ?? 0);
      const length = finish - setOff;
      if (
        finish <= input.end &&
        (value > best.value || (value === best.value && length < best.length))
      )
        best = { visits, value, length };
    }
  }
  return best.visits;
};
