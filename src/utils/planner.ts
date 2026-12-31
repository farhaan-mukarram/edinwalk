import type { RouteInput, Visit } from "./planRoute";
// Built into the page's own code, so changing a walk outdoors doesn't need a signal to download it
import PlannerWorker from "./planner.worker?worker&inline";

/** What the worker is sent: a function can't be, so the walking times go as a table. */
export type PlannerInput = Omit<RouteInput, "walkMin"> & {
  walkMin: Record<string, Record<string, number>>;
};

let worker: Worker | undefined;

/** Drops the walk being planned, as a newer one is on its way. Nothing comes back for it. */
export const stopPlanning = () => {
  if (worker) worker.onmessage = null; // its answer may already be waiting
  worker?.terminate();
  worker = undefined;
};

/** Runs planRoute() in a worker, so a slow phone can still scroll while it works. One walk at a time. */
export const planInWorker = (input: RouteInput) =>
  new Promise<Visit[]>((resolve, reject) => {
    stopPlanning();
    const ids = new Set(input.candidates.map((c) => c.id));
    if (input.origin) ids.add(input.origin);
    const tableOf = <T>(value: (id: string) => T) =>
      Object.fromEntries([...ids].map((id) => [id, value(id)]));
    const walkMin = tableOf((from) =>
      tableOf((to) => (from === to ? 0 : input.walkMin(from, to))),
    );

    worker = new PlannerWorker();
    worker.onmessage = ({ data }: MessageEvent<Visit[]>) => {
      stopPlanning();
      resolve(data);
    };
    worker.onerror = ({ message }) => {
      stopPlanning();
      reject(new Error(message || "The planner didn't load"));
    };
    worker.postMessage({ ...input, walkMin } satisfies PlannerInput);
  });
