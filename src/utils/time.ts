export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

export const toTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

/** "YYYY-MM-DD HH:MM:SS" in Edinburgh, wherever the visitor's device is. */
export const inEdinburgh = (time: Date) =>
  time.toLocaleString("sv-SE", { timeZone: "Europe/London" });

export const edinburghClock = (time: Date) => inEdinburgh(time).slice(11, 16);
