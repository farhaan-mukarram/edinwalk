import React from 'react';
import { Button } from '@/components/ui/button';

/** Shares the current address, which App keeps in step with the walk. */
export const ShareButton: React.FC<{ title: string }> = ({ title }) => {
  const [message, setMessage] = React.useState('');

  const share = async () => {
    const url = window.location.href;
    // Phones get their own share sheet; desktops copy, which is what people expect there
    if (typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return; // closed by the visitor
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Link copied');
    } catch {
      setMessage("Couldn't copy the link. Copy it from the address bar instead.");
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button size="lg" onClick={share}>Share this walk</Button>
      <p role="status">{message}</p>
    </div>
  );
};
