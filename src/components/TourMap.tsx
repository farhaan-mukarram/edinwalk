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

export const TourMap: React.FC<{ stops: Tour['itinerary'] }> = ({ stops }) => {
  // Tips replace the stop objects but not the places, so key on the ids to keep the visitor's zoom
  const routeKey = stops.map((stop) => stop.location.id).join();
  const points = React.useMemo(
    () => stops.map((stop): Point => [stop.location.lat, stop.location.lng]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [routeKey],
  );

  return (
    <MapContainer center={[55.9486, -3.1999]} zoom={14} scrollWheelZoom={false}>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Polyline
        key={routeKey}
        positions={points}
        pathOptions={{ color: '#25343d', weight: 4, className: 'route-line' }}
      />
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
