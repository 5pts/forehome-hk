import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { Info, Loader2, RefreshCw, TrainFront, TriangleAlert, X } from "lucide-react";
import type { Listing } from "@/lib/property";
import { MTR_SOURCES } from "@/lib/mtr";

const PropertyMap = lazy(() => import("./PropertyMap"));
const LeafletMap = lazy(() => import("./LeafletMap"));


/** If MapLibre hasn't painted within this window, fall back to Leaflet. */
const READY_TIMEOUT_MS = 5000;

type Renderer = "maplibre" | "leaflet";

export function MapPanel({
  listings,
  activeId,
  onSelect,
}: {
  listings: Listing[];
  activeId: string | null;
  onSelect: (id: string) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [renderer, setRenderer] = useState<Renderer>("maplibre");
  const [attempt, setAttempt] = useState(0);
  const [reason, setReason] = useState<string | null>(null);
  const [showMtr, setShowMtr] = useState(true);
  const [showSources, setShowSources] = useState(false);
  const settledRef = useRef(false);


  useEffect(() => setMounted(true), []);

  const fallback = useCallback((why: string) => {
    if (settledRef.current) return;
    settledRef.current = true;
    console.warn("[MapPanel] Falling back to Leaflet renderer:", why);
    setReason(why);
    setRenderer("leaflet");
  }, []);

  const handleReady = useCallback(() => {
    settledRef.current = true;
    setReason(null);
  }, []);

  useEffect(() => {
    if (!mounted || renderer !== "maplibre") return;
    settledRef.current = false;
    const timer = window.setTimeout(
      () => fallback("The interactive map did not finish loading in time."),
      READY_TIMEOUT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [mounted, renderer, attempt, fallback]);

  const retry = useCallback(() => {
    settledRef.current = false;
    setReason(null);
    setAttempt((n) => n + 1);
    setRenderer("maplibre");
  }, []);

  return (
    <div className="relative h-full w-full bg-surface">
      {mounted ? (
        <Suspense fallback={<MapSkeleton />}>
          {renderer === "maplibre" ? (
            <PropertyMap
              key={`maplibre-${attempt}`}
              listings={listings}
              activeId={activeId}
              onSelect={onSelect}
              showMtr={showMtr}
              onReady={handleReady}
              onFailure={fallback}
            />
          ) : (
            <LeafletMap
              listings={listings}
              activeId={activeId}
              onSelect={onSelect}
              showMtr={showMtr}
            />
          )}
        </Suspense>
      ) : (
        <MapSkeleton />
      )}

      {/* MTR layer toggle, stacked under each renderer's 2D/3D control */}
      <button
        type="button"
        onClick={() => setShowMtr((v) => !v)}
        aria-pressed={showMtr}
        aria-label="Toggle MTR station layer"
        className={
          "absolute top-12 right-3 z-[550] inline-flex items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-[12px] font-semibold shadow-[var(--shadow-card)] backdrop-blur transition-colors " +
          (showMtr
            ? "bg-brand text-brand-foreground"
            : "bg-card/95 text-muted-foreground hover:text-foreground")
        }
      >
        <TrainFront className="size-3.5" aria-hidden />
        MTR
      </button>

      {/* Legend + unobtrusive data-source panel */}
      <div className="absolute bottom-14 left-3 z-[540] flex flex-col items-start gap-1.5">
        {showSources ? (
          <div className="max-w-[17rem] rounded-md border border-border bg-card/95 p-2.5 text-[10px] leading-relaxed text-muted-foreground shadow-[var(--shadow-card)] backdrop-blur">
            <div className="flex items-start justify-between gap-2">
              <p className="text-[10px] font-semibold tracking-wide text-foreground uppercase">
                MTR data sources
              </p>
              <button
                type="button"
                onClick={() => setShowSources(false)}
                aria-label="Close data sources"
                className="text-muted-foreground hover:text-foreground"
              >
                <X className="size-3" aria-hidden />
              </button>
            </div>
            <p className="mt-1">Station names and lines: {MTR_SOURCES.namesAndLines}.</p>
            <p className="mt-1">Coordinates: {MTR_SOURCES.coordinates}.</p>
          </div>
        ) : null}
        <div className="flex items-center gap-2.5 rounded-full border border-border bg-card/90 px-2.5 py-1 text-[10px] text-muted-foreground shadow-[var(--shadow-card)] backdrop-blur">
          <span className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-full bg-brand" aria-hidden />
            Property
          </span>
          <span className="flex items-center gap-1.5">
            <span
              className="size-2.5 rounded-full border-2 border-[#E2231A] bg-white"
              aria-hidden
            />
            MTR
          </span>
          <button
            type="button"
            onClick={() => setShowSources((v) => !v)}
            aria-expanded={showSources}
            aria-label="Map data sources"
            className="text-muted-foreground hover:text-foreground"
          >
            <Info className="size-3" aria-hidden />
          </button>
        </div>
      </div>

      <div className="pointer-events-none absolute top-14 left-1/2 z-[500] w-[min(92%,34rem)] -translate-x-1/2 sm:top-3">
        {renderer === "leaflet" ? (
          <div
            role="status"
            className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-full border border-border bg-card/95 px-3 py-1.5 text-[11px] text-muted-foreground shadow-[var(--shadow-card)] backdrop-blur"
          >
            <TriangleAlert className="size-3.5 shrink-0 text-brand" />
            <span>
              Showing the 2D OpenStreetMap renderer.
              {reason ? ` ${reason}` : ""} 3D buildings are unavailable.
            </span>
            <button
              type="button"
              onClick={retry}
              className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 font-semibold text-foreground transition-colors hover:border-brand hover:text-brand"
            >
              <RefreshCw className="size-3" aria-hidden="true" />
              Retry 3D map
            </button>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 rounded-full border border-border bg-card/95 px-3 py-1.5 text-[11px] text-muted-foreground shadow-[var(--shadow-card)] backdrop-blur">
            <Info className="size-3.5 shrink-0 text-brand" />
            Pins use validated estate coordinates; records without one are listed, not plotted.
          </p>
        )}
      </div>

    </div>
  );
}

function MapSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center bg-surface text-muted-foreground">
      <Loader2 className="size-5 animate-spin" />
    </div>
  );
}

