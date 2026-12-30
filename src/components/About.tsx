import React from 'react';
import { THEMES, EDINBURGH_LOCATIONS } from '../data/mockData';
import { PhotoCredit } from './Photo';

export const About: React.FC = () => (
  <div className="mx-auto max-w-3xl space-y-12 px-5 py-12 sm:px-8">
    <section className="space-y-4">
      <h1 className="text-4xl leading-tight font-extrabold sm:text-5xl">How your walk is picked</h1>
      <p className="max-w-prose text-lg">
        Too many choices make a day out harder to plan, so EdinGuide starts you with one walk. Change anything you like from there.
      </p>
      <ul className="max-w-prose list-disc space-y-2 pl-5">
        <li>If it's dry with enough daylight, you get Nature &amp; Views.</li>
        <li>If it's dry and you'll be out at sunset, you get Sunset Views.</li>
        <li>If wet weather is forecast during your walk, you get Dark History, which has places to go indoors.</li>
        <li>If it's dry but too dark for either, or there's no forecast, you get Old Town &amp; New Town.</li>
        <li>If none of that walk's stops fit your time and starting point, you get another walk that does.</li>
      </ul>
      <p className="max-w-prose">
        Fixed rules choose the walk and its stops. AI only writes the short tips, and only when the
        app runs on a developer's computer.
      </p>
    </section>

    <section className="space-y-6">
      <h2 className="text-3xl font-extrabold">The four walks</h2>
      {THEMES.map((theme) => (
        <div key={theme.id} className="space-y-1">
          <h3 className="text-xl font-bold">{theme.label}</h3>
          <p>{theme.description}</p>
          <p className="text-muted-foreground">
            Can include{' '}
            {new Intl.ListFormat('en-GB').format(
              EDINBURGH_LOCATIONS.filter((l) => l.themes.includes(theme.id)).map((l) => l.name),
            )}
            .
          </p>
        </div>
      ))}
    </section>

    <section className="space-y-4">
      <h2 className="text-3xl font-extrabold">What to double-check</h2>
      <ul className="max-w-prose list-disc space-y-2 pl-5">
        <li>Opening times. We checked them in December 2026, but they change, so each stop links to its own site.</li>
        <li>Visit times. They're our estimates, and don't include queues or booked entry slots.</li>
        <li>Walking times. They follow real paths and allow extra for climbs, but they're estimates.</li>
        <li>Crowds. They're estimated from the season and weekday, not live data.</li>
        <li>Wind and paths on the hills. The planner doesn't check either.</li>
      </ul>
      <p className="max-w-prose text-muted-foreground">
        Forecasts from <a className="underline" href="https://open-meteo.com/">Open-Meteo</a>. Map,
        places and walking routes © <a className="underline" href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors. Heights from Mapzen terrain tiles, through <a className="underline" href="https://www.opentopodata.org/">Open Topo Data</a>.
      </p>
    </section>

    <section className="space-y-4">
      <h2 className="text-3xl font-extrabold">Photo credits</h2>
      <ul className="space-y-1 text-muted-foreground">
        {EDINBURGH_LOCATIONS.map((l) => (
          <li key={l.id}>
            {l.name}: <PhotoCredit id={l.id} />
          </li>
        ))}
      </ul>
    </section>
  </div>
);
