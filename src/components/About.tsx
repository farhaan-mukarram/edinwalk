import React from 'react';
import type { Theme } from '../types';
import { THEMES, EDINBURGH_LOCATIONS } from '../data/mockData';
import { Photo, PhotoCredit } from './Photo';
import { WALKING_KMH } from '../utils/tourGenerator';

// Matches pickTheme()
const WALKS: Record<Theme, { photo: string; when: string }> = {
  nature: { photo: 'arthurs-seat', when: "When it's dry, with enough daylight" },
  sunset: { photo: 'calton-hill', when: "When it's dry and you'll be out at sunset" },
  'dark-history': { photo: 'greyfriars-kirkyard', when: 'When wet weather is forecast, as it has places indoors' },
  'old-and-new-town': { photo: 'edinburgh-castle', when: "When it's dry but too dark for the others, or there's no forecast" },
};

/** The best-known ones, as the full list is long. Every place is in the photo credits. */
const places = (theme: Theme) => {
  const all = EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme)).sort((a, b) => b.views - a.views);
  return `${all.length} places, including ${new Intl.ListFormat('en-GB').format(all.slice(0, 3).map((l) => l.name))}.`;
};

const Facts: React.FC<{ title: string; facts: [term: string, detail: string][] }> = ({ title, facts }) => (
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

export const About: React.FC<{ title: React.Ref<HTMLHeadingElement> }> = ({ title }) => (
  <div className="mx-auto max-w-[77.5rem] space-y-10 px-5 py-7 sm:px-10">
    <div className="space-y-1">
      <h1 ref={title} tabIndex={-1} className="text-4xl leading-[1.05] font-extrabold tracking-tight text-balance outline-none sm:text-5xl">
        How your walk is picked
      </h1>
      <p className="max-w-prose pt-1 text-lg leading-snug">
        Too many choices make a day out harder to plan, so EdinGuide starts you with one walk. Change
        anything you like from there.
      </p>
    </div>

    <section className="space-y-4">
      <h2 className="text-2xl font-extrabold">The four walks</h2>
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
      <p className="max-w-prose">If nothing on the walk we'd pick fits your time and starting point, you get another walk that does.</p>
    </section>

    <div className="grid gap-10 border-t pt-7 lg:grid-cols-2 lg:gap-12">
      <Facts
        title="How it's planned"
        facts={[
          ['Rules, not AI', "Fixed rules choose the walk, its stops and their order. AI only writes short tips, and only when the app runs on a developer's computer."],
          ['Open when you get there', "Stops are planned around their opening hours, with no wait longer than 20 minutes."],
          ['An easy pace', `Walking times follow real paths at ${WALKING_KMH} km an hour, with extra time for climbs.`],
          ['Back before dark', 'Walks leave the hills of Holyrood Park at least 45 minutes before sunset.'],
        ]}
      />
      <Facts
        title="What to double-check"
        facts={[
          ['Opening times', 'We checked them in December 2026, but they change. The full walk links to the websites of places with opening times.'],
          ['Visit and walking times', "They're estimates, and don't include queues or booked entry slots."],
          ['Crowds', "They're estimated from the season and weekday, not live data."],
          ['Wind and paths on the hills', "The planner doesn't check either."],
        ]}
      />
    </div>

    <section className="space-y-4 border-t pt-7 text-sm text-muted-foreground">
      <h2 className="text-2xl font-extrabold text-foreground">Credits</h2>
      <p className="max-w-prose">
        Forecasts from <a className="underline" href="https://open-meteo.com/">Open-Meteo</a>. Map,
        places and walking routes © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Heights from Mapzen terrain tiles, through <a className="underline" href="https://www.opentopodata.org/">Open Topo Data</a>.
      </p>
      <ul className="gap-x-8 sm:columns-2 lg:columns-3">
        {EDINBURGH_LOCATIONS.map((l) => (
          <li key={l.id} className="break-inside-avoid pb-2">
            {l.name}: <PhotoCredit id={l.id} />
          </li>
        ))}
      </ul>
    </section>
  </div>
);
