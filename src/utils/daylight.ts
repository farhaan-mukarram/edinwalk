import { edinburghClock, toMinutes } from "./time";

const RAD = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * RAD);
const cos = (deg: number) => Math.cos(deg * RAD);

/**
 * Sunrise and sunset in Edinburgh, in minutes since midnight local time.
 * Worked out from the date (https://en.wikipedia.org/wiki/Sunrise_equation), so it needs no forecast.
 */
export const daylight = (date: string) => {
  const noon = Date.parse(date) / 86_400_000 - 10_957 + 3.1883 / 360; // days since 2000
  const anomaly = 357.5291 + 0.98560028 * noon;
  const longitude =
    anomaly +
    282.9372 +
    1.9148 * sin(anomaly) +
    0.02 * sin(2 * anomaly) +
    0.0003 * sin(3 * anomaly);
  const transit = noon + 0.0053 * sin(anomaly) - 0.0069 * sin(2 * longitude);
  const tilt = Math.asin(sin(longitude) * sin(23.44)) / RAD;
  const half =
    Math.acos(
      (sin(-0.833) - sin(55.9533) * sin(tilt)) / (cos(55.9533) * cos(tilt)),
    ) /
    RAD /
    360;
  const minutes = (days: number) =>
    toMinutes(edinburghClock(new Date((days + 10_957.5) * 86_400_000)));
  return { sunrise: minutes(transit - half), sunset: minutes(transit + half) };
};
