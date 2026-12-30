export const formatDuration = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m > 0 ? `${h} hr ${m} min` : `${h} hr`;
};

/** How to get from the last stop to this one, or an empty string if there's nothing to do */
export const formatGettingThere = ({
  walkMin,
  waitMin,
}: {
  walkMin: number;
  waitMin: number;
}) =>
  [
    walkMin > 0 && `${formatDuration(walkMin)} walk`,
    waitMin > 0 && `${formatDuration(waitMin)} wait`,
  ]
    .filter(Boolean)
    .join(", then ");

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-GB", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
