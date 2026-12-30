import type { Tour } from "../types";
import { toMinutes } from "./time";
import { climbBetween } from "./tourGenerator";

/** The walk seen from the side: its height in metres above the lowest place, against the time. */
export const walkProfile = ({ itinerary, origin, walkBack, start, end }: Tour) => {
  let place = (origin ?? itinerary[0].location).id;
  let height = 0;
  let climb = 0;
  const line = [{ time: toMinutes(start), height }];
  const goTo = (id: string, time: number) => {
    if (id !== place) {
      const up = climbBetween(place, id);
      climb += up;
      height += up - climbBetween(id, place);
      place = id;
    }
    line.push({ time, height });
  };

  const stops = itinerary.map(({ location, arrival, visitMin, waitMin }) => {
    const arrive = toMinutes(arrival);
    goTo(location.id, arrive - waitMin);
    line.push({ time: arrive + visitMin, height });
    return { id: location.id, time: arrive + visitMin / 2, height };
  });
  if (walkBack) goTo(walkBack.id, toMinutes(end));

  const lowest = Math.min(...line.map((p) => p.height));
  const raise = <T extends { height: number }>(p: T) => ({ ...p, height: p.height - lowest });
  return { line: line.map(raise), stops: stops.map(raise), climb };
};
