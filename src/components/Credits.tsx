import React from "react";
import { EDINBURGH_LOCATIONS } from "../data/mockData";
import { PHOTOS } from "../data/photos";
import { Button } from "@/components/ui/button";

/** The licences need these credits to be easy to reach from every page, so keep the link in the footer. */
export const Credits = () => {
  const dialog = React.useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="min-h-11 underline underline-offset-4"
      >
        Photo and data credits
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="credits"
        className="m-auto max-h-[85svh] w-[calc(100%-2.5rem)] max-w-2xl overflow-y-auto rounded-2xl bg-card px-5 pb-5 text-sm text-foreground [--ring:var(--foreground)] backdrop:bg-foreground/60 sm:px-8"
      >
        <div className="sticky top-0 flex items-center justify-between gap-4 bg-card py-4">
          <h2 id="credits" className="text-2xl font-extrabold">
            Credits
          </h2>
          <Button variant="outline" onClick={() => dialog.current?.close()}>
            Close
          </Button>
        </div>
        <p>
          Forecasts from{" "}
          <a className="underline" href="https://open-meteo.com/">
            Open-Meteo
          </a>
          . Map, places, opening times and walking routes ©{" "}
          <a
            className="underline"
            href="https://www.openstreetmap.org/copyright"
          >
            OpenStreetMap
          </a>{" "}
          contributors. Heights from Mapzen terrain tiles, through{" "}
          <a className="underline" href="https://www.opentopodata.org/">
            Open Topo Data
          </a>
          . Opening times are read with{" "}
          <a
            className="underline"
            href="https://github.com/opening-hours/opening_hours.js"
          >
            opening_hours.js
          </a>
          , under the{" "}
          <a
            className="underline"
            href="https://www.gnu.org/licenses/lgpl-3.0.html"
          >
            LGPL 3.0
          </a>
          .
        </p>
        <h3 className="mt-5 text-lg font-bold">Photos, all cropped</h3>
        <ul className="mt-2 space-y-2">
          {EDINBURGH_LOCATIONS.map(({ id, name }) => {
            const { author, license, licenseUrl, source } = PHOTOS[id];
            return (
              <li key={id}>
                {name}:{" "}
                <a href={source} className="underline">
                  {author}
                </a>
                ,{" "}
                {licenseUrl ? (
                  <a href={licenseUrl} className="underline">
                    {license}
                  </a>
                ) : (
                  license
                )}
              </li>
            );
          })}
        </ul>
      </dialog>
    </>
  );
};
