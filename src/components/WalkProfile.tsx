import { useLayoutEffect, useRef, useState, type FC } from "react";
import type { Tour } from "../types";
import { walkProfile } from "../utils/profile";
import { toTime } from "../utils/time";

const HILLS = 88; // the most height the hills can take up
const GROUND = 30; // below the lowest place, with room for the times
const PIN = 26;
const SIDE = 24;
const HEIGHT = 162;

export const WalkProfile: FC<{ tour: Tour }> = ({ tour }) => {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  const { line, stops, climb } = walkProfile(tour);
  const start = line[0].time;
  const end = line[line.length - 1].time;
  const x = (time: number) =>
    SIDE + ((time - start) / (end - start)) * (width - 2 * SIDE);
  // At most 1px a metre, so a flat walk still looks flat
  const scale = Math.min(1, HILLS / Math.max(...line.map((p) => p.height), 1));
  const y = (height: number) => HEIGHT - GROUND - height * scale;

  const top = [
    `0,${y(line[0].height)}`,
    ...line.map((p) => `${x(p.time)},${y(p.height)}`),
    `${width},${y(line[line.length - 1].height)}`,
  ].join(" ");

  // Stops close together in time get taller poles, so their numbers don't overlap
  const pins: { x: number; y: number; ground: number }[] = [];
  for (const stop of stops) {
    const pin = {
      x: x(stop.time),
      ground: y(stop.height),
      y: y(stop.height) - PIN / 2 - 8,
    };
    while (
      pins.some(
        (p) =>
          Math.abs(p.x - pin.x) < PIN + 2 && Math.abs(p.y - pin.y) < PIN + 2,
      )
    )
      pin.y -= 6;
    pins.push(pin);
  }
  // Extra height for walks whose pins stack up past the top
  const extra = Math.max(0, ...pins.map((pin) => PIN / 2 - pin.y));

  const hours = Array.from({ length: 24 }, (_, h) => h * 60).filter(
    (time) => x(time) - x(start) > 50 && x(end) - x(time) > 50,
  );

  return (
    <figure>
      <div ref={box} style={{ minHeight: HEIGHT }}>
        {width > 0 && (
          <svg
            width={width}
            height={HEIGHT + extra}
            viewBox={`0 ${-extra} ${width} ${HEIGHT + extra}`}
            className="block"
            role="img"
            aria-label={`The hills on this walk, from ${tour.start} to ${tour.end}`}
          >
            <polygon
              className="fill-secondary"
              points={`0,${HEIGHT} ${top} ${width},${HEIGHT}`}
            />
            <polyline
              className="fill-none stroke-foreground"
              strokeWidth={4}
              strokeLinejoin="round"
              points={top}
            />
            {[start, ...hours, end].map((time) => (
              <text
                key={time}
                x={x(time)}
                y={HEIGHT - 9}
                textAnchor="middle"
                className="fill-secondary-foreground text-sm font-semibold"
              >
                {toTime(time)}
              </text>
            ))}
            {pins.map((pin, i) => (
              <g key={stops[i].id} className="stroke-foreground">
                <line
                  x1={pin.x}
                  x2={pin.x}
                  y1={pin.ground}
                  y2={pin.y}
                  strokeWidth={3}
                />
                <circle
                  cx={pin.x}
                  cy={pin.y}
                  r={PIN / 2 - 1.5}
                  strokeWidth={3}
                  className="fill-primary"
                />
                <text
                  x={pin.x}
                  y={pin.y + 5}
                  textAnchor="middle"
                  className="fill-foreground stroke-none text-sm font-extrabold"
                >
                  {i + 1}
                </text>
              </g>
            ))}
          </svg>
        )}
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">
        {climb ? `About ${climb} m of climbing` : "Almost no climbing"}
        {/* Without a starting point, we don't know how they get to the first stop */}
        {!tour.origin && " after stop 1"}. Dips between stops aren't shown.
      </figcaption>
    </figure>
  );
};
