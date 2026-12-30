import loadHighs from "highs";
import { vi } from "vitest";
import { chosenBy } from "../utils/highs";

// Tests have no Web Worker, so run HiGHS directly
const highs = loadHighs();
vi.mock("../utils/solver", () => ({
  solve: async (model: string) => chosenBy(await highs, model),
  stopSolving: () => {},
}));
