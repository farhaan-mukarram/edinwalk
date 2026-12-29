import React from 'react';
import { PHOTOS } from '../data/photos';

export const Photo: React.FC<{ id: string; className?: string }> = ({ id, className = '' }) => (
  <img
    src={`${import.meta.env.BASE_URL}photos/${id}.webp`}
    alt={PHOTOS[id].alt}
    width={840}
    height={560}
    className={`aspect-3/2 w-full rounded-md bg-muted object-cover ${className}`}
  />
);

export const PhotoCredit: React.FC<{ id: string }> = ({ id }) => {
  const { author, license, licenseUrl, source } = PHOTOS[id];
  return (
    <>
      <a href={source} className="underline">Photo by {author}</a>,{' '}
      {licenseUrl ? <a href={licenseUrl} className="underline">{license}</a> : license}, cropped
    </>
  );
};
