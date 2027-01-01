import { useEffect, useState } from "react";
import { LocateFixed } from "lucide-react";
import { Circle, Marker, useMap } from "react-leaflet";
import L from "leaflet";
import { Button } from "@/components/ui/button";

const CITY: L.LatLngTuple = [55.9486, -3.1999];
// In metres
const TOO_FAR = 10_000;
const TOO_ROUGH = 500; // often a phone's first guess, or all a laptop knows

const dot = new L.DivIcon({ className: "my-location", iconSize: [22, 22] });

/** A dot on the map where the visitor is, once they ask for it. It stays on the device, and stops when the map closes. */
export const MyLocation = () => {
  const map = useMap();
  const [on, setOn] = useState(false);
  const [spot, setSpot] = useState<{
    at: L.LatLngTuple;
    accuracy: number;
  } | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!on) return;
    let found = false;
    const watch = navigator.geolocation.watchPosition(
      ({ coords }) => {
        const at: L.LatLngTuple = [coords.latitude, coords.longitude];
        if (map.distance(at, CITY) > TOO_FAR) {
          setSpot(null);
          setMessage("You're too far from Edinburgh to show on this map.");
          return;
        }
        if (coords.accuracy > TOO_ROUGH) {
          setSpot(null);
          setMessage("We only have a rough idea where you are. Still trying…");
          return;
        }
        setSpot({ at, accuracy: coords.accuracy });
        setMessage("");
        // Makes room for the dot once, then leaves the map to them
        if (!found && !map.getBounds().contains(at))
          map.fitBounds(map.getBounds().extend(at), { animate: false });
        found = true;
      },
      ({ code, PERMISSION_DENIED }) => {
        setSpot(null); // an old dot could be in the wrong place
        if (code === PERMISSION_DENIED) setOn(false);
        setMessage(
          code === PERMISSION_DENIED
            ? "Your browser isn't sharing your location. Allow it in your settings, then try again."
            : "We can't find your location at the moment. Still trying…",
        );
      },
      { enableHighAccuracy: true },
    );
    return () => navigator.geolocation.clearWatch(watch);
  }, [on, map]);

  return (
    <>
      {spot && (
        <>
          <Circle
            center={spot.at}
            radius={spot.accuracy}
            className="my-location-area"
            interactive={false}
          />
          <Marker
            position={spot.at}
            icon={dot}
            interactive={false}
            keyboard={false}
            zIndexOffset={2000} // above the pin of the stop they're at
          />
        </>
      )}
      <div
        // Or a tap here also counts as one on the map
        ref={(box) => {
          if (box) L.DomEvent.disableClickPropagation(box);
        }}
        className="absolute bottom-8 left-3 z-1000 mr-3 space-y-2 print:hidden"
      >
        <p
          role="status"
          className={
            message ? "rounded-md bg-card px-3 py-2 text-sm" : "sr-only"
          }
        >
          {message || (spot && "Your location is on the map.")}
        </p>
        <Button
          variant="outline"
          className="bg-card hover:bg-muted dark:bg-card dark:hover:bg-muted"
          onClick={() => {
            setOn(!on);
            setSpot(null);
            setMessage(
              on ? "" : "Finding you… Your location isn't saved or sent to us.",
            );
          }}
        >
          <LocateFixed aria-hidden="true" />
          {on ? "Hide my location" : "Show where I am"}
        </Button>
      </div>
    </>
  );
};
