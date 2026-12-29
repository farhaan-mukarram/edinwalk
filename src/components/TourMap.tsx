import React from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import type { Tour } from '../types';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const createPin = (number: number) =>
  new L.DivIcon({
    html: String(number),
    className: 'map-pin',
    iconSize: [34, 34],
    popupAnchor: [0, -14],
  });

type Point = [number, number];

// Keeps every stop in view
const MapBounds: React.FC<{ points: Point[] }> = ({ points }) => {
  const map = useMap();
  React.useEffect(() => {
    if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points), { padding: [50, 50], animate: false });
    }
  }, [points, map]);
  return null;
};

type Paths = Record<string, Point[]>;

interface TourMapProps {
  stops: Tour['itinerary'];
  origin?: Tour['origin'];
}

export const TourMap: React.FC<TourMapProps> = ({ stops, origin }) => {
  const [paths, setPaths] = React.useState<Paths | null>(null);
  React.useEffect(() => {
    import('../data/paths.json').then((module) => setPaths(module.default as unknown as Paths));
  }, []);

  const places = [...(origin ? [origin] : []), ...stops.map((stop) => stop.location)];
  // Tips replace the stop objects but not the places, so key on the ids to keep the visitor's zoom
  const routeKey = places.map((place) => place.id).join();
  const points = React.useMemo(
    () => places.map((place): Point => [place.lat, place.lng]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  );

  const line = places.slice(1).flatMap((place, i) => {
    const from = places[i].id;
    return paths?.[`${from}|${place.id}`] ?? paths?.[`${place.id}|${from}`]?.slice().reverse() ?? [];
  });

  return (
    <MapContainer center={[55.9486, -3.1999]} zoom={14} scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      {paths && (
        <Polyline
          key={routeKey}
          positions={line}
          pathOptions={{ color: '#25343d', weight: 4, className: 'route-line' }}
        />
      )}
      {stops.map(({ location }, index) => (
        <Marker
          key={location.id}
          position={[location.lat, location.lng]}
          icon={createPin(index + 1)}
          title={location.name}
        >
          <Popup>
            <strong className="block text-base">{location.name}</strong>
            {location.description}
          </Popup>
        </Marker>
      ))}
      <MapBounds points={points} />
    </MapContainer>
  );
};
