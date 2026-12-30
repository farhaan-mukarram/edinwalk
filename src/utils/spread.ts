export type Point = [number, number];

/** How far to move each point so that none are closer than `gap`, each moving as little as it can. */
export const spread = (points: Point[], gap: number): Point[] => {
  const moved = points.map(([x, y]): Point => [x, y]);
  // Moving one pair can push another together, so go round until nothing moves
  // shortcut: stops after 50 rounds, so a very tight crowd can still overlap a little, raise it when two pins on a real walk do
  for (let round = 0, busy = true; busy && round < 50; round++) {
    busy = false;
    moved.forEach((a, i) =>
      moved.slice(0, i).forEach((b) => {
        const [x, y] = [a[0] - b[0], a[1] - b[1]];
        const apart = Math.hypot(x, y);
        if (apart >= gap - 0.5) return;
        busy = true;
        const push = (gap - apart) / 2;
        const [toX, toY] = apart ? [x / apart, y / apart] : [1, 0];
        a[0] += toX * push;
        a[1] += toY * push;
        b[0] -= toX * push;
        b[1] -= toY * push;
      }),
    );
  }
  return moved.map(([x, y], i): Point => [x - points[i][0], y - points[i][1]]);
};
