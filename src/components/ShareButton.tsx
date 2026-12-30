import React from 'react';
import { Button } from '@/components/ui/button';

export const ShareButton: React.FC<{ title: string; query: string; children: React.ReactNode }> = ({ title, query, children }) => {
  const [message, setMessage] = React.useState('');
  const [copyFailed, setCopyFailed] = React.useState(false);
  const url = new URL(query, window.location.href).href;

  const share = async () => {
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
      setCopyFailed(false);
    } catch {
      setMessage("Couldn't copy the link. Copy it from here instead:");
      setCopyFailed(true);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <Button size="lg" onClick={share}>Share this walk</Button>
      {children}
      <p role="status">{message}</p>
      {/* The address bar can hold different stops, if the shared ones no longer fit */}
      {copyFailed && (
        <input
          readOnly
          aria-label="Link to this walk"
          value={url}
          onFocus={(e) => e.target.select()}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        />
      )}
    </div>
  );
};
