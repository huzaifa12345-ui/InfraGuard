import { useEffect, useMemo } from "react";
import L from "leaflet";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

const civicPinIcon = L.divIcon({
  className: "infraguard-map-pin",
  html: `<div style="width:28px;height:28px;border-radius:9999px;background:#176B65;border:3px solid #FFFFFF;box-shadow:0 3px 10px rgba(20,44,59,0.35);display:flex;align-items:center;justify-content:center;"><div style="width:8px;height:8px;border-radius:9999px;background:#E7A83E;"></div></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

function RecenterOnCoords({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

function InteractiveMarker({
  lat,
  lng,
  readOnly,
  onChange,
}: {
  lat: number;
  lng: number;
  readOnly: boolean;
  onChange?: (nextLat: number, nextLng: number) => void;
}) {
  useMapEvents({
    click(e) {
      if (!readOnly && onChange) {
        onChange(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });

  const eventHandlers = useMemo(
    () => ({
      dragend(e: L.DragEndEvent) {
        if (readOnly || !onChange) return;
        const marker = e.target as L.Marker;
        const pos = marker.getLatLng();
        onChange(Number(pos.lat.toFixed(6)), Number(pos.lng.toFixed(6)));
      },
    }),
    [readOnly, onChange],
  );

  return (
    <Marker
      position={[lat, lng]}
      icon={civicPinIcon}
      draggable={!readOnly}
      eventHandlers={eventHandlers}
    />
  );
}

export interface LocationPickerMapProps {
  latitude: number;
  longitude: number;
  zoom?: number;
  readOnly?: boolean;
  heightClass?: string;
  onChange?: (lat: number, lng: number) => void;
}

export function LocationPickerMap({
  latitude,
  longitude,
  zoom = 14,
  readOnly = false,
  heightClass = "h-72 sm:h-80",
  onChange,
}: LocationPickerMapProps) {
  return (
    <div className={`w-full overflow-hidden rounded-lg border border-border shadow-civic ${heightClass}`}>
      <MapContainer
        center={[latitude, longitude]}
        zoom={zoom}
        scrollWheelZoom={!readOnly}
        className="z-0 h-full w-full"
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />
        <RecenterOnCoords lat={latitude} lng={longitude} />
        <InteractiveMarker lat={latitude} lng={longitude} readOnly={readOnly} onChange={onChange} />
      </MapContainer>
    </div>
  );
}
