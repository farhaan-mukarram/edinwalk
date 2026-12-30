import React from 'react';
import { PHOTOS } from '../data/photos';
import { cn } from '@/lib/utils';

/** `decorative` is for a photo already described elsewhere on the page */
export const Photo: React.FC<{ id: string; className?: string; decorative?: boolean }> = ({ id, className, decorative }) => (
  <img
    src={`${import.meta.env.BASE_URL}photos/${id}.webp`}
    alt={decorative ? '' : PHOTOS[id].alt}
    width={840}
    height={560}
    className={cn('aspect-3/2 w-full rounded-md bg-muted object-cover', className)}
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
