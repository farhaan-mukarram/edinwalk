import L from "leaflet";
import type { Point } from "../utils/spread";

// Screen readers read a pin's contents, not its title
const hidden = (name: string) => `<span class="sr-only">, ${name}</span>`;

export const createPin = (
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

export const createStartPin = (name: string, alsoAStop: boolean) =>
  new L.DivIcon({
    html: `Start${hidden(name)}`,
    className: "map-pin map-pin-start",
    iconSize: [58, 28],
    // Sits above the numbered pin if the walk comes back here later
    iconAnchor: [29, alsoAStop ? 44 : 14],
    popupAnchor: [0, alsoAStop ? -41 : -11],
  });
