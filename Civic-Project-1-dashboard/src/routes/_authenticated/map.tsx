import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { aws } from "@/lib/aws";
import { categoryLabel } from "@/lib/reports";
import { Loader2, MapPin } from "lucide-react";
import type { ReportRow } from "./feed";
import { InteractiveMap } from "@/components/InteractiveMap";

export const Route = createFileRoute("/_authenticated/map")({
  head: () => ({ meta: [{ title: "Map · CivicPulse" }] }),
  component: MapPage,
});

function MapPage() {
  const { data, isLoading } = useQuery({
    queryKey: ["reports-map"],
    queryFn: async () => {
      const { data, error } = await aws.db.getReports();
      if (error) throw error;
      
      const reports = (data ?? []).filter((r: any) => r.latitude !== null && r.longitude !== null);
      return reports.slice(0, 50) as ReportRow[];
    },
  });

  // Center on India by default
  const defaultCenter = { lat: 20.5937, lng: 78.9629 };
  const zoom = 5;

  const reports = data ?? [];
  const withCoords = reports.filter((r) => r.latitude && r.longitude);

  // Build OpenStreetMap iframe with markers
  const centerLat = withCoords.length > 0
    ? withCoords.reduce((s, r) => s + (r.latitude ?? 0), 0) / withCoords.length
    : defaultCenter.lat;
  const centerLng = withCoords.length > 0
    ? withCoords.reduce((s, r) => s + (r.longitude ?? 0), 0) / withCoords.length
    : defaultCenter.lng;

  return (
    <div className="flex min-h-screen flex-col pb-24">
      {/* Header */}
      <header
        className="px-5 py-4"
        style={{
          borderBottom: "1px solid oklch(1 0 0 / 0.08)",
          background: "oklch(0.085 0.015 250 / 0.95)",
          backdropFilter: "blur(20px)",
        }}
      >
        <h1 className="font-display text-2xl font-bold gradient-text">Civic Map</h1>
        <p className="text-xs text-muted-foreground">
          {withCoords.length} reports with JioTag location
        </p>
      </header>

      {isLoading ? (
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Map */}
          <div className="relative h-[50vh] w-full overflow-hidden">
            <InteractiveMap reports={reports} />
          </div>

          {/* Report list */}
          <div className="flex-1 px-4 py-4 space-y-3">
            <h2 className="font-display text-base font-semibold text-muted-foreground">
              Geo-tagged Reports
            </h2>
            {withCoords.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-border/50 p-8 text-center">
                <MapPin className="mx-auto mb-2 size-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">No JioTag reports yet</p>
              </div>
            ) : (
              withCoords.map((r) => {
                const cat = categoryLabel(r.category);
                return (
                  <div
                    key={r.id}
                    className="glass-strong flex items-center gap-3 rounded-2xl p-3"
                  >
                    <span className="text-2xl">{cat.emoji}</span>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{r.title}</p>
                      <div className="flex items-center gap-1 text-[10px] text-muted-foreground mt-0.5">
                        <MapPin className="size-2.5" />
                        <span>{r.latitude?.toFixed(4)}, {r.longitude?.toFixed(4)}</span>
                      </div>
                    </div>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${r.latitude}&mlon=${r.longitude}#map=17/${r.latitude}/${r.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-xl bg-primary/20 px-2.5 py-1 text-[10px] font-medium text-primary"
                    >
                      View
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </>
      )}
    </div>
  );
}
