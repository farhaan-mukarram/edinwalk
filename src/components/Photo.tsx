import React from 'react';
import { PHOTOS } from '../data/photos';
import { cn } from '@/lib/utils';

/** `decorative` is for a photo already described elsewhere on the page */
export const Photo: React.FC<{ id: string; className?: string; decorative?: boolean }> = ({ id, className, decorative }) => {
  const [failed, setFailed] = React.useState<string>(); // the id, so the next place still gets its photo
  const alt = decorative ? '' : PHOTOS[id].alt;
  const shape = cn('aspect-3/2 w-full rounded-md bg-muted object-cover', className);
  if (failed === id)
    return (
      <div className={cn(shape, 'grid place-items-center overflow-hidden p-2 text-center text-sm leading-tight')}>
        {alt && `Photo didn't load: ${alt}`}
      </div>
    );
  return (
    <img
      src={`${import.meta.env.BASE_URL}photos/${id}.webp`}
      alt={alt}
      width={840}
      height={560}
      onError={() => setFailed(id)}
      className={shape}
    />
  );
};

export const PhotoCredit: React.FC<{ id: string }> = ({ id }) => {
  const { author, license, licenseUrl, source } = PHOTOS[id];
  return (
    <>
      <a href={source} className="underline">Photo by {author}</a>,{' '}
      {licenseUrl ? <a href={licenseUrl} className="underline">{license}</a> : license}, cropped
    </>
  );
};
