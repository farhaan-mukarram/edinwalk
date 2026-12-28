import type { Tour, TourPreferences } from "../types";

export const generateTour = async (
  preferences: TourPreferences,
): Promise<Tour> => {
  const res = await fetch("/api/tour", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(preferences),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body) {
    throw new Error(
      body?.error ?? "We couldn't create your tour. Please try again.",
    );
  }
  return body;
};
