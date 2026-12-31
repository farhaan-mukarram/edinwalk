import { vi } from "vitest";
import { planRoute, type RouteInput } from "../utils/planRoute";

// Tests have no Web Worker, so plan directly
vi.mock("../utils/planner", () => ({
  planInWorker: async (input: RouteInput) => planRoute(input),
  stopPlanning: () => {},
}));
