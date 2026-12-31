import { useEffect, useRef, useState } from "react";
import type { Options, Theme } from "../types";
import { fromQuery, fromSaved, isWalkLink, type Place } from "./share";
import { defaultStart } from "./time";

/** The place to open on: a shared walk, the one saved before a refresh, or our pick for now. */
const firstPlace = (): { place: Place; badLink: boolean } => {
  // The address holds a started walk. The form's choices are only in the browser's history.
  const link = fromQuery(window.location.search);
  const saved = fromSaved(window.history.state);
  const badLink = !link && isWalkLink(window.location.search);
  const about = saved?.about ?? false;
  // A form where nothing fits is in the address too, but its saved choices say more
  if (link && saved?.view !== "pick") {
    const { theme, ...options } = link;
    return { place: { view: "walk", about, options, chosen: theme }, badLink };
  }
  const options = { durationHours: 2, ...defaultStart(), ...saved?.options };
  const { view = "pick", chosen = null } = saved ?? {};
  return { place: { view, about, options, chosen }, badLink };
};

/** Which screen is open and the choices behind it, kept in step with the Back button. */
export const usePlace = () => {
  const [first] = useState(firstPlace);
  const [place, setPlace] = useState(first.place);
  const [badLink, setBadLink] = useState(first.badLink);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    const goBack = ({ state }: PopStateEvent) => {
      if (!state) return;
      moved.current = true;
      setPlace(fromSaved(state) ?? firstPlace().place);
    };
    window.addEventListener("popstate", goBack);
    return () => window.removeEventListener("popstate", goBack);
  }, []);
  // The new title may only appear once a walk is planned, so this looks for it after every update
  useEffect(() => {
    if (!moved.current || !title.current) return;
    title.current.focus({ preventScroll: true });
    moved.current = false;
  });

  return {
    ...place,
    badLink,
    /** For the heading of the open screen */
    title,
    /** Moves the keyboard focus to the title, once there is one */
    focusTitle: () => {
      moved.current = true;
    },
    /** Changes screen, as a new step for the Back button. App.tsx fills in the details. */
    goTo: (next: { view?: Place["view"]; about?: boolean }) => {
      window.history.pushState(null, "");
      window.scrollTo(0, 0);
      moved.current = true;
      setPlace({ ...place, about: false, ...next });
      if (next.view === "walk") setBadLink(false);
    },
    /** Shows the form without adding a step for the Back button */
    showForm: () => setPlace({ ...place, view: "pick" }),
    /** New choices, so the shared stops no longer apply */
    choose: (options: Options, chosen: Theme | null = place.chosen) => {
      setBadLink(false);
      setPlace({ ...place, chosen, options: { ...options, stops: undefined } });
    },
  };
};
