export const toMinutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** "YYYY-MM-DD HH:MM:SS" in Edinburgh, wherever the visitor's device is. */
export const inEdinburgh = (time: Date) =>
  time.toLocaleString("sv-SE", { timeZone: "Europe/London" });

export const edinburghClock = (time: Date) => inEdinburgh(time).slice(11, 16);

export const today = (now = new Date()) => inEdinburgh(now).slice(0, 10);

/** The last date anyone can plan for */
export const nextYear = () =>
  today().replace(/^\d+/, (year) => String(Number(year) + 1));

const nextHalfHour = (now: Date) =>
  toTime(
    Math.min(23.5 * 60, Math.ceil(toMinutes(edinburghClock(now)) / 30) * 30),
  );

export const hasPassed = (date: string, startTime: string, now = new Date()) =>
  date < today(now) || (date === today(now) && startTime < edinburghClock(now));

/** The chosen start time, or the next half hour if that has already passed. */
export const notPast = (date: string, startTime: string, now = new Date()) =>
  hasPassed(date, startTime, now) ? nextHalfHour(now) : startTime;

export const tomorrowStart = (now = new Date()) => ({
  // By date, not by 24 hours: a day is 23 hours long when the clocks go forward
  date: new Date(Date.parse(today(now)) + 86_400_000)
    .toISOString()
    .slice(0, 10),
  startTime: "10:00",
});

/** The next half hour from 10am, or 10am tomorrow once it's 4pm. */
export const defaultStart = (now = new Date()) =>
  edinburghClock(now) < "16:00"
    ? { date: today(now), startTime: notPast(today(now), "10:00", now) }
    : tomorrowStart(now);
