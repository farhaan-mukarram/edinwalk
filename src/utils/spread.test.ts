import { expect, test } from "vitest";
import { spread, type Point } from "./spread";

test("pins move apart until none are too close, and the rest stay put", () => {
  const points: Point[] = [
    [0, 0],
    [5, 0],
    [5, 0],
    [12, 8],
    [300, 300],
  ];
  const nudges = spread(points, 28);
  const moved = points.map(([x, y], i) => [x + nudges[i][0], y + nudges[i][1]]);
  moved.forEach((a, i) =>
    moved
      .slice(0, i)
      .forEach((b) =>
        expect(Math.hypot(a[0] - b[0], a[1] - b[1])).toBeGreaterThan(27),
      ),
  );
  expect(nudges[4]).toEqual([0, 0]);
  expect(Math.max(...nudges.flat().map(Math.abs))).toBeLessThan(40);
});
