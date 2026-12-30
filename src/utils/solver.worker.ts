import loadHighs from "highs";
import wasm from "highs/runtime?url";
import { chosenBy } from "./highs";

const highs = loadHighs({ locateFile: () => wasm });

onmessage = async ({ data }: MessageEvent<{ id: number; model: string }>) => {
  try {
    postMessage({ id: data.id, chosen: chosenBy(await highs, data.model) });
  } catch (error) {
    postMessage({ id: data.id, error: String(error) });
  }
};
