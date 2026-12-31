import React from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import type { Selection, Tour } from "../types";
import { spread, type Point } from "../utils/spread";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Screen readers read a pin's contents, not its title
const hidden = (name: string) => `<span class="sr-only">, ${name}</span>`;

const createPin = (
  number: number,
  name: string,
  selected: boolean,
  [right, down]: Point,
) =>
  new L.DivIcon({
    html: number + hidden(name),
    className: selected ? "map-pin map-pin-selected" : "map-pin",
    iconSize: [34, 34],
    iconAnchor: [17 - right, 17 - down],
    popupAnchor: [right, down - 14],
  });

const createStartPin = (name: string, alsoAStop: boolean) =>
  new L.DivIcon({
    html: `Start${hidden(name)}`,
    className: "map-pin map-pin-start",
    iconSize: [58, 28],
    // Sits above the numbered pin if the walk comes back here later
    iconAnchor: [29, alsoAStop ? 44 : 14],
    popupAnchor: [0, alsoAStop ? -41 : -11],
  });

// Leaflet opens popups on Enter but not on Space, which would scroll the page instead
const onKeyPress = (e: L.LeafletKeyboardEvent, choose?: () => void) => {
  const { key } = e.originalEvent;
  if (key === " ") {
    e.originalEvent.preventDefault();
    e.target.openPopup();
  }
  if (key === " " || key === "Enter") choose?.();
};

// Room for the pin below its popup, so the map never moves to show a name without its place
const POPUP_ROOM: Point = [20, 60];

const stillMap = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Leaflet has settings to stop zooming and fading, but not sliding
const StopSliding = () => {
  const map = useMap();
  React.useEffect(() => {
    if (stillMap())
      map.panBy = (offset, options) =>
        L.Map.prototype.panBy.call(map, offset, { ...options, animate: false });
  }, [map]);
  return null;
};

// Keeps every stop in view
const MapBounds: React.FC<{
  points: Point[];
  onZoom: (zoom: number) => void;
}> = ({ points, onZoom }) => {
  const map = useMap();
  useMapEvents({ zoomend: () => onZoom(map.getZoom()) });
  React.useEffect(() => {
    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points), {
        padding: [50, 50],
        maxZoom: 16,
        animate: false,
      });
    }
  }, [points, map]);
  return null;
};

type Paths = Record<string, Point[]>;

interface TourMapProps {
  stops: Tour["itinerary"];
  origin?: Tour["origin"];
  selected: Selection | null;
  /** Left out when there are no cards to go to */
  onSelect?: (id: string) => void;
}

export const TourMap: React.FC<TourMapProps> = ({
  stops,
  origin,
  selected,
  onSelect,
}) => {
  const markers = React.useRef<Record<string, L.Marker | null>>({});
  const [paths, setPaths] = React.useState<Paths | null>(null);
  const [zoom, setZoom] = React.useState(14);
  const [pathsFailed, setPathsFailed] = React.useState(false);
  const [tilesFailed, setTilesFailed] = React.useState(false);
  const [still] = React.useState(stillMap);
  const [touch] = React.useState(
    () => window.matchMedia("(pointer: coarse)").matches,
  );
  React.useEffect(() => {
    import("../data/paths.json").then(
      (module) => setPaths(module.default as unknown as Paths),
      () => setPathsFailed(true),
    );
  }, []);

  React.useEffect(() => {
    const marker = selected?.from === "list" && markers.current[selected.id];
    if (!marker) return;
    // Closing it first makes the map move back if the visitor has dragged it away
    marker.closePopup().openPopup();
    // On a phone the map is above the cards
    marker
      .getElement()
      ?.closest(".leaflet-container")
      ?.scrollIntoView({ block: "nearest" });
  }, [selected]);

  const places = [
    ...(origin ? [origin] : []),
    ...stops.map((stop) => stop.location),
  ];
  // Tips replace the stop objects but not the places, so key on the ids to keep the visitor's zoom
  const routeKey = places.map((place) => place.id).join();
  const points = React.useMemo(
    () => places.map((place): Point => [place.lat, place.lng]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  );

  // Pins for neighbouring stops would cover each other's numbers
  const nudges = spread(
    stops.map(({ location }): Point => {
      const { x, y } = L.CRS.EPSG3857.latLngToPoint(
        L.latLng(location.lat, location.lng),
        zoom,
      );
      return [x, y];
    }),
    28,
  );

  const line = places.slice(1).flatMap((place, i) => {
    const from = places[i].id;
    return (
      paths?.[`${from}|${place.id}`] ??
      paths?.[`${place.id}|${from}`]?.slice().reverse() ??
      []
    );
  });

  return (
    <MapContainer
      center={[55.9486, -3.1999]}
      zoom={zoom}
      scrollWheelZoom={false}
      dragging={!touch} // one finger scrolls the page, two move the map
      zoomAnimation={!still}
      fadeAnimation={!still}
      inertia={!still}
    >
      <StopSliding />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
        eventHandlers={{
          tileerror: () => setTilesFailed(true),
          loading: () => setTilesFailed(false),
        }}
      />
      {(tilesFailed || pathsFailed) && (
        <p
          role="status"
          className="absolute top-3 right-3 left-18 z-1000 rounded-md bg-card px-3 py-2 text-sm"
        >
          {tilesFailed
            ? "Some of the map couldn't load."
            : "Couldn't load the route line."}{" "}
          Refresh to try again.
        </p>
      )}
      {paths && (
        <Polyline
          key={routeKey}
          positions={line}
          className="route-line" // react-leaflet applies pathOptions too late for a class
          pathOptions={{ color: "#25343d", weight: 4 }}
        />
      )}
      {origin && (
        <Marker
          key={`start-${origin.id}`} // Leaflet only sets the title when it makes the marker
          position={[origin.lat, origin.lng]}
          icon={createStartPin(
            origin.name,
            stops.some((stop) => stop.location.id === origin.id),
          )}
          eventHandlers={{ keypress: onKeyPress }}
          title={`Start: ${origin.name}`}
        >
          <Popup autoPanPadding={POPUP_ROOM}>
            <strong className="block text-base">Start: {origin.name}</strong>
          </Popup>
        </Marker>
      )}
      {stops.map(({ location }, index) => (
        <Marker
          key={location.id}
          position={[location.lat, location.lng]}
          ref={(marker) => {
            markers.current[location.id] = marker;
          }}
          icon={createPin(
            index + 1,
            location.name,
            location.id === selected?.id,
            nudges[index],
          )}
          zIndexOffset={location.id === selected?.id ? 1000 : 0}
          eventHandlers={{
            click: () => onSelect?.(location.id),
            keypress: (e) => onKeyPress(e, () => onSelect?.(location.id)),
          }}
          title={location.name}
        >
          <Popup autoPanPadding={POPUP_ROOM}>
            <strong className="block text-base">{location.name}</strong>
            {/* The card says the rest, and a big popup hides other pins */}
            {!onSelect && location.description}
          </Popup>
        </Marker>
      ))}
      <MapBounds points={points} onZoom={setZoom} />
    </MapContainer>
  );
};
