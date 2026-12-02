import React, { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, Move } from 'lucide-react';

interface LeafletLocationPickerProps {
  lat: number;
  lng: number;
  onChangeCoords: (coords: { lat: number; lng: number }, source: 'manual' | 'recenter') => void;
  onRequestGpsRecenter?: () => void;
  recentering?: boolean;
}

const createPinIcon = () =>
  L.divIcon({
    className: 'dokya-leaflet-pin',
    html: `
      <div style="position:relative;width:36px;height:44px;display:flex;align-items:center;justify-content:center;">
        <div style="position:absolute;bottom:2px;width:16px;height:6px;background:rgba(15,23,42,0.28);border-radius:9999px;filter:blur(2px);"></div>
        <svg width="34" height="42" viewBox="0 0 34 42" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 4px 8px rgba(0,82,212,0.35));">
          <path d="M17 0C7.611 0 0 7.611 0 17C0 28.65 14.95 40.53 16.09 41.41C16.63 41.83 17.37 41.83 17.91 41.41C19.05 40.53 34 28.65 34 17C34 7.611 26.389 0 17 0Z" fill="#0052D4"/>
          <circle cx="17" cy="16.5" r="6.5" fill="#FFFFFF"/>
          <circle cx="17" cy="16.5" r="3" fill="#10B981"/>
        </svg>
      </div>
    `,
    iconSize: [36, 44],
    iconAnchor: [18, 42]
  });

export const LeafletLocationPicker: React.FC<LeafletLocationPickerProps> = ({
  lat,
  lng,
  onChangeCoords,
  onRequestGpsRecenter,
  recentering = false
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChangeCoords);
  onChangeRef.current = onChangeCoords;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [lat, lng],
      zoom: 17,
      zoomControl: true,
      attributionControl: false
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19
    }).addTo(map);

    const marker = L.marker([lat, lng], {
      draggable: true,
      autoPan: true,
      icon: createPinIcon()
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      const nextLat = Number(pos.lat.toFixed(6));
      const nextLng = Number(pos.lng.toFixed(6));
      map.panTo([nextLat, nextLng], { animate: true });
      onChangeRef.current({ lat: nextLat, lng: nextLng }, 'manual');
    });

    map.on('click', (evt: L.LeafletMouseEvent) => {
      const nextLat = Number(evt.latlng.lat.toFixed(6));
      const nextLng = Number(evt.latlng.lng.toFixed(6));
      marker.setLatLng([nextLat, nextLng]);
      map.panTo([nextLat, nextLng], { animate: true });
      onChangeRef.current({ lat: nextLat, lng: nextLng }, 'manual');
    });

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure tiles render cleanly after layout animations
    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 180);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const current = marker.getLatLng();
    const moved =
      Math.abs(current.lat - lat) > 0.00001 || Math.abs(current.lng - lng) > 0.00001;
    if (moved) {
      marker.setLatLng([lat, lng]);
      map.setView([lat, lng], Math.max(map.getZoom(), 16), { animate: true });
    }
  }, [lat, lng]);

  return (
    <div className="space-y-2">
      <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shadow-xs">
        <div ref={containerRef} className="w-full h-[210px] sm:h-[240px] z-0" />

        {onRequestGpsRecenter && (
          <button
            type="button"
            onClick={onRequestGpsRecenter}
            disabled={recentering}
            className="absolute top-3 right-3 z-[400] min-h-[38px] px-3 rounded-xl bg-white/95 hover:bg-white text-slate-900 border border-slate-200 shadow-md text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer android-press disabled:opacity-60"
          >
            <Crosshair className={`w-3.5 h-3.5 text-[#0052D4] ${recentering ? 'animate-spin' : ''}`} />
            <span>Ma position GPS</span>
          </button>
        )}

        <div className="absolute bottom-2.5 left-2.5 right-2.5 z-[400] pointer-events-none flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-900/85 backdrop-blur-xs text-white text-[11px] font-semibold shadow-sm">
            <Move className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Déplacez le marqueur ou touchez la carte devant votre porte</span>
          </div>
        </div>
      </div>

      <p className="text-[11px] text-slate-500 font-mono tabular-nums flex items-center justify-between gap-2">
        <span>
          GPS : {lat.toFixed(5)}, {lng.toFixed(5)}
        </span>
        <span className="text-emerald-700 font-sans font-semibold">OpenStreetMap actif</span>
      </p>
    </div>
  );
};
