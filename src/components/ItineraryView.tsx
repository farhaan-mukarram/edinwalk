import React from 'react';
import type { Tour } from '../types';
import { formatDuration } from '../utils/format';
import { Photo, PhotoCredit } from './Photo';

interface ItineraryViewProps {
  tour: Tour;
  tipsLoading: boolean;
}

export const ItineraryView: React.FC<ItineraryViewProps> = ({ tour, tipsLoading }) => (
  <div>
    <p role="status" className="min-h-6 text-muted-foreground">
      {tipsLoading
        ? 'Adding tips for each stop…'
        : tour.tipsAvailable
          ? 'Tips are written by AI from the forecast and crowd estimate.'
          : "AI tips aren't available for this walk. Your route is not affected."}
    </p>

    <ol className="mt-6">
      {tour.itinerary.map(({ location, arrival, visitMin, walkMin, waitMin, weatherAdvice, crowdAdvice }, index) => (
        <li key={location.id} className="relative flex gap-4 pb-8 last:pb-0 sm:gap-5">
          {index < tour.itinerary.length - 1 && (
            <span aria-hidden="true" className="absolute top-9 bottom-0 left-4 w-0.5 bg-foreground" />
          )}
          <span aria-hidden="true" className="map-pin size-[34px] shrink-0">
            {index + 1}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <h3 className="text-xl leading-tight font-bold">{location.name}</h3>
            <p className="text-muted-foreground">
              {walkMin > 0 && `${formatDuration(walkMin)} walk, then `}
              {waitMin > 0 && `${formatDuration(waitMin)} wait, then `}
              {walkMin > 0 && !waitMin && 'arrive '}
              {arrival} for about{' '}
              {formatDuration(visitMin)}
              {location.indoor && ', indoors'}
            </p>
            <figure className="py-2">
              <Photo id={location.id} />
              <figcaption className="mt-1 text-sm text-muted-foreground">
                <PhotoCredit id={location.id} />
              </figcaption>
            </figure>
            <p>{location.description}</p>
            {location.website && (
              <p>
                <a href={location.website} target="_blank" rel="noreferrer" className="underline underline-offset-4">
                  Check opening times<span className="sr-only"> for {location.name} (opens in a new tab)</span>
                </a>
              </p>
            )}
            {(weatherAdvice || crowdAdvice) && (
              <ul className="mt-3 space-y-1 border-l-4 border-secondary pl-3">
                {weatherAdvice && <li>{weatherAdvice}</li>}
                {crowdAdvice && <li>{crowdAdvice}</li>}
              </ul>
            )}
          </div>
        </li>
      ))}
    </ol>
    {tour.walkBack && (
      <p className="mt-6">
        Allow about {formatDuration(tour.walkBack.min)} to walk back down to {tour.walkBack.to}.
      </p>
    )}
  </div>
);
