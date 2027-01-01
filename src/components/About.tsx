import type { FC, Ref } from "react";
import type { Theme } from "../types";
import { THEMES, EDINBURGH_LOCATIONS } from "../data/places";
import { Photo } from "./Photo";
import { WALKING_KMH } from "../utils/walking";

// Matches pickTheme(), in the same words as explainPick()
const WALKS: Record<Theme, { photo: string; when: string }> = {
  nature: {
    photo: "arthurs-seat",
    when: "When rain isn't likely and there's enough daylight",
  },
  sunset: {
    photo: "calton-hill",
    when: "When rain isn't likely and you'll be out at sunset",
  },
  "dark-history": {
    photo: "greyfriars-kirkyard",
    when: "When wet weather is forecast, as it has places indoors",
  },
  "old-and-new-town": {
    photo: "edinburgh-castle",
    when: "When rain isn't likely but it's too dark for the others, or there's no forecast",
  },
};

/** The best-known ones, as the full list is long */
const places = (theme: Theme) => {
  const all = EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme)).sort(
    (a, b) => b.views - a.views,
  );
  return `${all.length} places, including ${new Intl.ListFormat("en-GB").format(all.slice(0, 3).map((l) => l.name))}.`;
};

const Facts: FC<{
  title: string;
  facts: [term: string, detail: string][];
}> = ({ title, facts }) => (
  <section className="space-y-4">
    <h2 className="text-2xl font-extrabold">{title}</h2>
    <dl className="space-y-4">
      {facts.map(([term, detail]) => (
        <div key={term}>
          <dt className="text-lg leading-tight font-bold">{term}</dt>
          <dd className="max-w-prose">{detail}</dd>
        </div>
      ))}
    </dl>
  </section>
);

export const About: FC<{ title: Ref<HTMLHeadingElement> }> = ({ title }) => (
  <div className="mx-auto max-w-[77.5rem] space-y-10 px-5 py-7 sm:px-10">
    <div className="space-y-1">
      <h1
        ref={title}
        tabIndex={-1}
        className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance outline-none sm:text-5xl"
      >
        How your walk is picked
      </h1>
      <p className="max-w-prose pt-1 text-lg leading-snug">
        Too many choices make a day out harder to plan, so EdinWalk starts you
        with one walk. Change anything you like from there.
      </p>
    </div>

    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">The four themes</h2>
      <ul className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
        {THEMES.map(({ id, label, description }) => (
          <li key={id} className="space-y-1">
            <Photo id={WALKS[id].photo} className="mb-3 rounded-2xl" />
            <h3 className="text-xl leading-tight font-bold">{label}</h3>
            <p className="font-semibold">{WALKS[id].when}</p>
            <p>{description}</p>
            <p className="text-muted-foreground">{places(id)}</p>
          </li>
        ))}
      </ul>
      <p className="max-w-prose">
        If nothing on the walk we'd pick fits your time and starting point, you
        get another walk that does.
      </p>
    </section>

    <div className="grid gap-10 border-t pt-7 lg:grid-cols-2 lg:gap-12">
      <Facts
        title="How it's planned"
        facts={[
          [
            "Rules, not AI",
            "Fixed rules choose the walk, its stops and their order. AI only writes the short tips on the full walk.",
          ],
          [
            "Open when you get there",
            "Stops are planned around their opening times, with no wait longer than 20 minutes.",
          ],
          [
            "An easy pace",
            `Walking times follow real paths at ${WALKING_KMH} km an hour, with extra time for climbs.`,
          ],
          [
            "Back before dark",
            "Walks leave their last stop in Holyrood Park at least 45 minutes before sunset, or earlier if the way back takes longer.",
          ],
        ]}
      />
      <Facts
        title="What to double-check"
        facts={[
          [
            "Opening times",
            "They come from OpenStreetMap, which volunteers keep up to date, so some can be wrong. If a place has none, we leave it out. The full walk links to each place's website, so check before you go.",
          ],
          [
            "Visit and walking times",
            "They're estimates, and don't include queues or booked entry slots.",
          ],
          [
            "Crowds",
            "They're estimated from the season and weekday, not live data.",
          ],
          [
            "Your location",
            "The full walk can show where you are on its map. We never save or receive your location. Between tall buildings it can be out by a street or more.",
          ],
          ["Wind and paths on the hills", "The planner doesn't check either."],
        ]}
      />
    </div>
  </div>
);
