import type { PlannerInput } from "./planner";
import { planRoute } from "./planRoute";

onmessage = ({ data }: MessageEvent<PlannerInput>) =>
  postMessage(
    planRoute({ ...data, walkMin: (from, to) => data.walkMin[from][to] }),
  );
