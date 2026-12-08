import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { MapContainer, Marker, TileLayer } from "react-leaflet";

// Plan IGN (Géoplateforme) : service public, sans clé.
export const TILE_LAYER_PROPS = {
  attribution: '<a href="https://cartes.gouv.fr/" target="_blank" title="&copy; IGN - nouvelle fenêtre">&copy; IGN</a>',
  crossOrigin: true as const,
  maxZoom: 19,
  minZoom: 1,
  url: "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}",
};

export const createEmojiIcon = (emoji: string, ariaLabel: string) =>
  L.divIcon({
    className: "",
    html: `<div class="mission-map__emoji-marker" role="img" aria-label="${ariaLabel}">${emoji}</div>`,
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    popupAnchor: [0, -12],
  });

const pinIcon = createEmojiIcon("📍", "Localisation de la mission");

interface LocationMapProps {
  lat: number;
  lon: number;
  zoom?: number;
  className?: string;
}

export default function LocationMap({ lat, lon, zoom = 15, className = "h-[180px] w-full" }: LocationMapProps) {
  return (
    <MapContainer center={[lat, lon]} zoom={zoom} className={className} zoomControl={false} scrollWheelZoom={false} dragging={false} doubleClickZoom={false}>
      <TileLayer {...TILE_LAYER_PROPS} />
      <Marker position={[lat, lon]} icon={pinIcon} interactive={false} keyboard={false} />
    </MapContainer>
  );
}
