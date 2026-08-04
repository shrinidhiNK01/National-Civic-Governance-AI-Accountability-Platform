import { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, Navigation } from "lucide-react";

interface Report {
  id: string;
  title: string;
  description?: string | null;
  latitude: number | null;
  longitude: number | null;
  category?: string;
}

interface InteractiveMapProps {
  reports: Report[];
  defaultCenter?: { lat: number; lng: number };
  zoom?: number;
}

export function InteractiveMap({ reports, defaultCenter = { lat: 20.5937, lng: 78.9629 }, zoom = 5 }: InteractiveMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [gpsLoading, setGpsLoading] = useState(false);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);

  useEffect(() => {
    // Dynamic loading of Leaflet styles and scripts from CDN
    let isMounted = true;

    const loadLeaflet = async () => {
      // Add CSS
      if (!document.getElementById("leaflet-cdn-css")) {
        const link = document.createElement("link");
        link.id = "leaflet-cdn-css";
        link.rel = "stylesheet";
        link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
        document.head.appendChild(link);
      }

      // Add Script
      if (!window.L) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
          script.onload = () => resolve();
          script.onerror = () => reject(new Error("Failed to load Leaflet script"));
          document.head.appendChild(script);
        });
      }

      if (isMounted) {
        setLoading(false);
      }
    };

    loadLeaflet().catch((err) => {
      console.error(err);
    });

    return () => {
      isMounted = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Initialize and update the map once Leaflet is loaded
  useEffect(() => {
    if (loading || !mapContainerRef.current || !window.L) return;

    const L = window.L;

    // Determine center
    const withCoords = reports.filter((r) => r.latitude !== null && r.longitude !== null);
    const centerLat = withCoords.length > 0
      ? withCoords.reduce((s, r) => s + (r.latitude ?? 0), 0) / withCoords.length
      : defaultCenter.lat;
    const centerLng = withCoords.length > 0
      ? withCoords.reduce((s, r) => s + (r.longitude ?? 0), 0) / withCoords.length
      : defaultCenter.lng;

    // Create Map instance if not exists
    if (!mapRef.current) {
      mapRef.current = L.map(mapContainerRef.current, {
        zoomControl: false // custom zoom positioning below
      }).setView([centerLat, centerLng], withCoords.length > 0 ? 11 : zoom);

      // Add clean dark-adapted tile layer
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
      }).addTo(mapRef.current);

      L.control.zoom({
        position: 'bottomright'
      }).addTo(mapRef.current);
    } else {
      // Fly to updated center if coordinates changed significantly
      if (withCoords.length > 0) {
        mapRef.current.setView([centerLat, centerLng]);
      }
    }

    // Clear old markers
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    // Add new markers
    withCoords.forEach((r) => {
      const marker = L.marker([r.latitude!, r.longitude!])
        .addTo(mapRef.current)
        .bindPopup(`
          <div style="color: #000; font-family: sans-serif; padding: 4px;">
            <h4 style="margin: 0 0 4px 0; font-size: 14px; font-weight: 600;">📍 ${r.title}</h4>
            <p style="margin: 0 0 6px 0; font-size: 12px; color: #444;">${r.description || "No description provided."}</p>
            <div style="font-size: 10px; color: #888;">Coords: ${r.latitude!.toFixed(4)}, ${r.longitude!.toFixed(4)}</div>
          </div>
        `);
      markersRef.current.push(marker);
    });

  }, [loading, reports]);

  // GPS Locate User Action
  const locateUser = () => {
    if (!navigator.geolocation) {
      alert("Geolocation is not supported by your browser.");
      return;
    }

    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsLoading(false);
        const { latitude, longitude } = position.coords;

        if (mapRef.current && window.L) {
          const L = window.L;
          
          // Fly to GPS location
          mapRef.current.flyTo([latitude, longitude], 14, {
            animate: true,
            duration: 1.5
          });

          // Add temporary pulsing blue GPS user marker
          const userIcon = L.divIcon({
            className: "gps-user-marker",
            html: `<div class="pulse-dot bg-blue-500 ring-4 ring-blue-500/30 w-3 h-3 rounded-full"></div>`,
            iconSize: [12, 12]
          });

          L.marker([latitude, longitude], { icon: userIcon })
            .addTo(mapRef.current)
            .bindPopup("<b>You are here</b>")
            .openPopup();
        }
      },
      (error) => {
        setGpsLoading(false);
        console.error("GPS location access failed:", error);
        alert("Unable to retrieve your location. Please check browser permissions.");
      },
      { enableHighAccuracy: true, timeout: 5000 }
    );
  };

  return (
    <div className="relative h-full w-full">
      {loading && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="size-6 animate-spin text-primary" />
            <span className="text-xs text-muted-foreground font-mono">Initializing Dynamic Vector Maps...</span>
          </div>
        </div>
      )}

      {/* Map container */}
      <div 
        ref={mapContainerRef} 
        className="h-full w-full" 
        style={{ filter: "invert(90%) hue-rotate(180deg) saturate(0.8) contrast(1.1)" }}
      />

      {/* GPS Trigger Control Button */}
      {!loading && (
        <button
          onClick={locateUser}
          disabled={gpsLoading}
          className="absolute top-4 right-4 z-[400] flex size-10 items-center justify-center rounded-xl bg-card border border-border text-foreground hover:bg-muted active:scale-95 transition-all shadow-lg"
          title="Locate via GPS"
        >
          {gpsLoading ? (
            <Loader2 className="size-5 animate-spin text-primary" />
          ) : (
            <Navigation className="size-5" />
          )}
        </button>
      )}
    </div>
  );
}
