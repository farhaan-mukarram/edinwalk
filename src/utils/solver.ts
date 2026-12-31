type Reply =
  | { id: number; chosen: string[]; error?: undefined }
  | { id: number; error: string };

let worker: Worker | undefined;
let count = 0;
const waiting = new Map<
  number,
  { resolve: (chosen: string[]) => void; reject: (error: Error) => void }
>();

const dropWorker = () => {
  worker?.terminate();
  worker = undefined;
  waiting.clear();
};

const startWorker = () => {
  const started = new Worker(new URL("./solver.worker.ts", import.meta.url), {
    type: "module",
  });
  // A worker that failed to load never recovers, so the next walk starts a new one
  const fail = (message: string) => {
    waiting.forEach(({ reject }) => reject(new Error(message)));
    dropWorker();
  };
  started.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.error !== undefined) return fail(data.error);
    waiting.get(data.id)?.resolve(data.chosen);
    waiting.delete(data.id);
  };
  started.onerror = (event) => fail(event.message || "The planner didn't load");
  return started;
};

/** Starts downloading HiGHS, which is over a megabyte, so it's ready once there's a walk to plan. */
export const warmUp = () => {
  worker ??= startWorker();
};

/** Runs HiGHS away from the page, which would freeze while it works. Returns the choices it made. */
export const solve = (model: string) =>
  new Promise<string[]>((resolve, reject) => {
    warmUp();
    waiting.set(++count, { resolve, reject });
    worker!.postMessage({ id: count, model });
  });

/** Drops any walk still being planned, so a newer one doesn't have to queue behind it. */
export const stopSolving = () => {
  if (waiting.size) dropWorker();
};
