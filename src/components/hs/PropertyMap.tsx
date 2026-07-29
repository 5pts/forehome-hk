import { useCallback, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, LngLatBoundsLike } from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import "maplibre-gl/dist/maplibre-gl.css";
// Bundle MapLibre's web worker explicitly. Relying on MapLibre's own
// `new URL('./maplibre-gl-worker.mjs', import.meta.url)` produced an asset that
// was not emitted into the production client build, so tiles never parsed and
// the canvas stayed blank while controls/attribution still rendered.
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { formatPinPrice, formatPrice, type Listing } from "@/lib/property";
import { markSvgMarkup } from "./ForeHomeMark";
import { capsuleWidth, declutter, type Candidate } from "@/lib/declutter";
import { mtrStations, primaryColor, secondaryColor } from "@/lib/mtr";

interface Props {
  listings: Listing[];
  activeId: string | null;
  onSelect: (id: string) => void;
  /** MTR station layer visibility, owned by the map panel. */
  showMtr?: boolean;
  /** Called once the map has actually painted tiles. */
  onReady?: () => void;
  /** Called with a concise reason when the renderer cannot be used. */
  onFailure?: (reason: string) => void;
}

const STYLE_URL = "https://tiles.openfreemap.org/styles/bright";
const HK_CENTER: [number, number] = [114.13, 22.353];
const SOURCE_ID = "fh-listings";
const CLUSTER_LAYER = "fh-clusters";
const CLUSTER_COUNT_LAYER = "fh-cluster-count";
const POINT_LAYER = "fh-points";
const BUILDINGS_LAYER = "fh-buildings";
const CLUSTER_MAX_ZOOM = 14;
const MTR_SOURCE = "fh-mtr";
const MTR_DOT_LAYER = "fh-mtr-dot";
const MTR_CORE_LAYER = "fh-mtr-core";
const MTR_LABEL_LAYER = "fh-mtr-label";

/* Restrained palette: forest, sage, stone. */
const FOREST = "#12372A";
const SAGE = "#8FA99B";
const STONE = "#CFCBBF";
const IVORY = "#F6F2E7";

const PITCH_3D = 50;
const BEARING_3D = -15;
/** Station names only appear from neighbourhood zoom. */
const MTR_LABEL_MINZOOM = 12.5;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

export function estateName(address: string): string {
  const first = address.split(",")[0]?.trim() ?? address;
  return first.length > 24 ? `${first.slice(0, 23)}…` : first;
}

function toFeatureCollection(listings: Listing[]): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: listings.map((l) => ({
      type: "Feature",
      id: l.id,
      geometry: { type: "Point", coordinates: [l.lng, l.lat] },
      properties: {
        id: l.id,
        address: l.address,
        estate: estateName(l.address),
        price: l.price,
        label: formatPinPrice(l.price),
      },
    })),
  };
}

function mtrFeatureCollection(): FeatureCollection {
  return {
    type: "FeatureCollection",
    features: mtrStations.map((s) => ({
      type: "Feature",
      id: s.id,
      geometry: { type: "Point", coordinates: [s.longitude, s.latitude] },
      properties: {
        id: s.id,
        name: s.nameEn,
        color: primaryColor(s),
        core: secondaryColor(s) ?? primaryColor(s),
        interchange: s.lines.length > 1,
        lines: s.lines.map((l) => l.name).join(" · "),
      },
    })),
  };
}

let workerConfigured = false;
function configureWorker() {
  if (workerConfigured) return;
  workerConfigured = true;
  try {
    maplibregl.setWorkerUrl(maplibreWorkerUrl);
  } catch {
    /* older builds resolve their own worker */
  }
}

export default function PropertyMap({
  listings,
  activeId,
  onSelect,
  showMtr = true,
  onReady,
  onFailure,
}: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, maplibregl.Marker>());
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const stationPopupRef = useRef<maplibregl.Popup | null>(null);
  const listingsRef = useRef(listings);
  const activeRef = useRef(activeId);
  const onSelectRef = useRef(onSelect);
  const onReadyRef = useRef(onReady);
  const onFailureRef = useRef(onFailure);
  const pendingFitRef = useRef(false);
  const readyRef = useRef(false);
  const paintedRef = useRef(false);

  listingsRef.current = listings;
  activeRef.current = activeId;
  onSelectRef.current = onSelect;
  onReadyRef.current = onReady;
  onFailureRef.current = onFailure;

  const [ready, setReady] = useState(false);
  const [webglFailed, setWebglFailed] = useState(false);
  const [is3D, setIs3D] = useState(false);

  /* ---------- marker rendering (unclustered points only) ---------- */

  const renderMarkers = useCallback(() => {
    const map = mapRef.current;
    if (!map || !map.getSource(SOURCE_ID)) return;

    /* Supercluster leaves everything unclustered above clusterMaxZoom, so the
       HTML price capsules simply mirror that threshold. Querying source
       features proved unreliable while tiles were still being generated. */
    interface Info {
      lng: number;
      lat: number;
      label: string;
      address: string;
      estate: string;
      price: number;
    }
    const zoom = map.getZoom();
    const bounds = map.getBounds();
    const wanted = new Map<string, Info>();
    if (zoom > CLUSTER_MAX_ZOOM) {
      for (const l of listingsRef.current) {
        if (!bounds.contains([l.lng, l.lat])) continue;
        wanted.set(l.id, {
          lng: l.lng,
          lat: l.lat,
          label: formatPinPrice(l.price),
          address: l.address,
          estate: estateName(l.address),
          price: l.price,
        });
      }
    }
    const activeListing = activeRef.current
      ? listingsRef.current.find((l) => l.id === activeRef.current)
      : undefined;
    if (activeListing && !wanted.has(activeListing.id)) {
      wanted.set(activeListing.id, {
        lng: activeListing.lng,
        lat: activeListing.lat,
        label: formatPinPrice(activeListing.price),
        address: activeListing.address,
        estate: estateName(activeListing.address),
        price: activeListing.price,
      });
    }

    // Remove markers that left the viewport / got clustered.
    markersRef.current.forEach((marker, id) => {
      if (!wanted.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    });

    /* Screen-space decluttering: the most expensive (and the selected) flats
       win the label space, everything else degrades to a quiet dot. */
    const byPrice = [...wanted.entries()].sort((a, b) => b[1].price - a[1].price);
    const candidates: Candidate<null>[] = byPrice.map(([id, info], i) => {
      const active = id === activeRef.current;
      const pt = map.project([info.lng, info.lat]);
      const w = capsuleWidth(info.label, true, active ? info.estate.length * 6.4 + 10 : 0);
      const h = active ? 30 : 24;
      return {
        key: id,
        priority: active ? -1 : i,
        box: { x: pt.x - w / 2, y: pt.y - h / 2, w, h },
        payload: null,
      };
    });
    const labelled = declutter(candidates, 2);

    wanted.forEach((info, id) => {
      const active = id === activeRef.current;
      const showLabel = active || labelled.has(id);
      let marker = markersRef.current.get(id);
      if (!marker) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "hs-pin";
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          onSelectRef.current(id);
        });
        marker = new maplibregl.Marker({ element: el, anchor: "center" })
          .setLngLat([info.lng, info.lat])
          .addTo(map);
        markersRef.current.set(id, marker);
      }
      const el = marker.getElement();
      el.setAttribute("aria-label", `${info.address} — ${formatPrice(info.price)}`);
      el.title = `${info.estate} — ${formatPrice(info.price)}`;
      el.classList.toggle("is-active", active);
      el.classList.toggle("is-dot", !showLabel);
      el.style.zIndex = active ? "6" : showLabel ? "3" : "1";
      const next = showLabel
        ? `<span class="hs-pin-glyph" aria-hidden="true">${markSvgMarkup(
            active ? IVORY : FOREST,
            active ? FOREST : IVORY,
            11,
          )}</span><span class="hs-pin-price">${info.label}</span>${
            active ? `<span class="hs-pin-estate">${escapeHtml(info.estate)}</span>` : ""
          }`
        : `<span class="hs-pin-dot" aria-hidden="true"></span>`;
      if (el.innerHTML !== next) el.innerHTML = next;
      marker.setLngLat([info.lng, info.lat]);
    });
  }, []);

  /* ---------- fit bounds ---------- */

  const fitToListings = useCallback(() => {
    const map = mapRef.current;
    const rows = listingsRef.current;
    if (!map) return;
    if (map.getContainer().clientWidth === 0) {
      pendingFitRef.current = true;
      return;
    }
    if (rows.length === 0) {
      map.jumpTo({ center: HK_CENTER, zoom: 10.5 });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    rows.forEach((l) => bounds.extend([l.lng, l.lat]));
    map.fitBounds(bounds as LngLatBoundsLike, {
      padding: 56,
      maxZoom: 14,
      animate: false,
    });
  }, []);

  /* ---------- init ---------- */

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    configureWorker();

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: STYLE_URL,
        center: HK_CENTER,
        zoom: 10.5,
        pitch: 0,
        bearing: 0,
        attributionControl: { compact: true },
      });
    } catch (error) {
      setWebglFailed(true);
      onFailureRef.current?.(
        error instanceof Error ? error.message : "WebGL is unavailable in this browser",
      );
      return;
    }

    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-left");
    map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), "bottom-left");

    // Never swallow errors: transient tile misses are logged, but a failure of the
    // style, the worker or the WebGL context is fatal and reported to the panel.
    map.on("error", (event: maplibregl.ErrorEvent) => {
      const message = event?.error?.message ?? "Unknown map error";
      const fatal =
        !paintedRef.current ||
        /worker|webgl|context|style|failed to (fetch|initialize)/i.test(message);
      // Reported to the panel (which falls back); a warning keeps the console
      // free of app "errors" for an expected, handled degradation path.
      console.warn("[PropertyMap] MapLibre error:", message);
      if (fatal) onFailureRef.current?.(conciseReason(message));
    });

    map.on("webglcontextlost", () => onFailureRef.current?.("WebGL context lost"));

    // "idle" only fires once everything queued has actually been rendered.
    map.once("idle", () => {
      paintedRef.current = true;
      onReadyRef.current?.();
    });

    map.on("load", () => {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: toFeatureCollection(listingsRef.current),
        cluster: true,
        clusterRadius: 62,
        clusterMaxZoom: CLUSTER_MAX_ZOOM,
      });

      map.addLayer({
        id: CLUSTER_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        paint: {
          "circle-color": FOREST,
          "circle-opacity": 0.94,
          "circle-stroke-width": 3,
          "circle-stroke-color": IVORY,
          "circle-radius": ["step", ["get", "point_count"], 17, 10, 21, 50, 26, 150, 31],
        },
      });

      map.addLayer({
        id: CLUSTER_COUNT_LAYER,
        type: "symbol",
        source: SOURCE_ID,
        filter: ["has", "point_count"],
        layout: {
          "text-field": ["get", "point_count_abbreviated"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
          "text-allow-overlap": true,
        },
        paint: { "text-color": IVORY },
      });

      // Invisible hit layer keeps unclustered geometry queryable at all times.
      map.addLayer({
        id: POINT_LAYER,
        type: "circle",
        source: SOURCE_ID,
        filter: ["!", ["has", "point_count"]],
        paint: { "circle-radius": 1, "circle-opacity": 0 },
      });

      addBuildingLayer(map);
      addMtrLayers(map);

      map.on("click", CLUSTER_LAYER, async (e: maplibregl.MapLayerMouseEvent) => {
        const feature = map.queryRenderedFeatures(e.point, { layers: [CLUSTER_LAYER] })[0];
        if (!feature) return;
        const clusterId = feature.properties?.cluster_id as number;
        const source = map.getSource(SOURCE_ID) as GeoJSONSource;
        const zoom = await source.getClusterExpansionZoom(clusterId);
        map.easeTo({
          center: (feature.geometry as Point).coordinates as [number, number],
          zoom,
          duration: prefersReducedMotion() ? 0 : 500,
        });
      });
      map.on("mouseenter", CLUSTER_LAYER, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", CLUSTER_LAYER, () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("click", MTR_DOT_LAYER, (e: maplibregl.MapLayerMouseEvent) => {
        const f = e.features?.[0];
        if (!f) return;
        const p = f.properties as { name: string; lines: string };
        stationPopupRef.current?.remove();
        stationPopupRef.current = new maplibregl.Popup({
          closeButton: true,
          offset: 12,
          className: "hs-popup",
          maxWidth: "240px",
        })
          .setLngLat((f.geometry as Point).coordinates as [number, number])
          .setHTML(
            `<strong>${escapeHtml(p.name)} Station</strong><span>${escapeHtml(p.lines)}</span>`,
          )
          .addTo(map);
      });
      map.on("mouseenter", MTR_DOT_LAYER, () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", MTR_DOT_LAYER, () => {
        map.getCanvas().style.cursor = "";
      });

      map.on("move", renderMarkers);
      map.on("moveend", renderMarkers);
      map.on("data", (e: maplibregl.MapSourceDataEvent) => {
        if (e.sourceId === SOURCE_ID && e.isSourceLoaded) renderMarkers();
      });

      readyRef.current = true;
      setReady(true);
      fitToListings();
      renderMarkers();
    });

    const ro = new ResizeObserver(() => {
      if (!mapRef.current) return;
      map.resize();
      if (pendingFitRef.current && map.getContainer().clientWidth > 0) {
        pendingFitRef.current = false;
        fitToListings();
      }
      renderMarkers();
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      popupRef.current?.remove();
      stationPopupRef.current?.remove();
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      readyRef.current = false;
    };
  }, [fitToListings, renderMarkers]);

  /* ---------- data updates ---------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const source = map.getSource(SOURCE_ID) as GeoJSONSource | undefined;
    if (!source) return;
    source.setData(toFeatureCollection(listings));
    fitToListings();
    renderMarkers();
  }, [listings, ready, fitToListings, renderMarkers]);

  /* ---------- MTR visibility ---------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const v = showMtr ? "visible" : "none";
    [MTR_DOT_LAYER, MTR_CORE_LAYER, MTR_LABEL_LAYER].forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", v);
    });
    if (!showMtr) {
      stationPopupRef.current?.remove();
      stationPopupRef.current = null;
    }
  }, [showMtr, ready]);

  /* ---------- active selection ---------- */

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    renderMarkers();

    popupRef.current?.remove();
    popupRef.current = null;
    if (!activeId) return;

    const listing = listings.find((l) => l.id === activeId);
    if (!listing) return;

    const reduced = prefersReducedMotion();
    if (map.getContainer().clientWidth > 0) {
      map.easeTo({
        center: [listing.lng, listing.lat],
        zoom: Math.max(map.getZoom(), 15),
        duration: reduced ? 0 : 600,
      });
    }

    popupRef.current = new maplibregl.Popup({
      closeButton: false,
      offset: 22,
      className: "hs-popup",
      maxWidth: "240px",
    })
      .setLngLat([listing.lng, listing.lat])
      .setHTML(
        `<strong>${escapeHtml(listing.address)}</strong><span>${formatPrice(listing.price)} · ${escapeHtml(
          listing.district,
        )}</span>`,
      )
      .addTo(map);
  }, [activeId, listings, ready, renderMarkers]);

  /* ---------- 2D / 3D ---------- */

  const toggle3D = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const next = !is3D;
    setIs3D(next);
    const reduced = prefersReducedMotion();

    if (map.getLayer(BUILDINGS_LAYER)) {
      map.setLayoutProperty(BUILDINGS_LAYER, "visibility", next ? "visible" : "none");
    }
    map.easeTo({
      pitch: next ? PITCH_3D : 0,
      bearing: next ? BEARING_3D : 0,
      zoom: next ? Math.max(map.getZoom(), 15.2) : map.getZoom(),
      duration: reduced ? 0 : 900,
      essential: true,
    });
  }, [is3D]);

  if (webglFailed) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-surface p-6 text-center text-[13px] text-muted-foreground">
        Interactive map unavailable — this browser has no WebGL support. Listing results remain
        fully usable in the list view.
      </div>
    );
  }

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full" aria-label="Map of listings" role="region" />

      <div className="absolute top-3 right-3 z-[550] flex rounded-md border border-border bg-card/95 p-0.5 shadow-[var(--shadow-card)] backdrop-blur">
        <DimButton active={!is3D} onClick={() => (is3D ? toggle3D() : undefined)} label="2D map view">
          2D
        </DimButton>
        <DimButton active={is3D} onClick={() => (is3D ? undefined : toggle3D())} label="3D map view with building heights">
          3D
        </DimButton>
      </div>
    </div>
  );
}

function DimButton({
  active,
  onClick,
  label,
  children,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={
        "rounded px-2.5 py-1 text-[12px] font-semibold transition-colors " +
        (active ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:text-foreground")
      }
    >
      {children}
    </button>
  );
}

/** Real extrusions from the OpenFreeMap `building` source layer. */
function addBuildingLayer(map: maplibregl.Map) {
  if (map.getLayer(BUILDINGS_LAYER)) return;
  const sourceId = map.getStyle().sources.openmaptiles
    ? "openmaptiles"
    : Object.keys(map.getStyle().sources)[0];
  if (!sourceId) return;

  try {
    map.addLayer({
      id: BUILDINGS_LAYER,
      type: "fill-extrusion",
      source: sourceId,
      "source-layer": "building",
      minzoom: 14,
      layout: { visibility: "none" },
      paint: {
        "fill-extrusion-color": [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], 8],
          0,
          STONE,
          30,
          SAGE,
          120,
          FOREST,
        ],
        "fill-extrusion-height": ["coalesce", ["get", "render_height"], 8],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": 0.86,
      },
    });
  } catch {
    /* style without a building layer — stay flat */
  }
}

/** Calm MTR layer: white disc + line-colour ring, names only from z12.5. */
function addMtrLayers(map: maplibregl.Map) {
  if (map.getSource(MTR_SOURCE)) return;
  map.addSource(MTR_SOURCE, { type: "geojson", data: mtrFeatureCollection() });

  const before = map.getLayer(CLUSTER_LAYER) ? CLUSTER_LAYER : undefined;

  map.addLayer(
    {
      id: MTR_DOT_LAYER,
      type: "circle",
      source: MTR_SOURCE,
      paint: {
        "circle-color": "#FFFFFF",
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 9, 2.4, 12, 4, 15, 6.5],
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-width": ["interpolate", ["linear"], ["zoom"], 9, 1.2, 12, 1.8, 15, 2.6],
        "circle-opacity": 0.96,
      },
    },
    before,
  );

  map.addLayer(
    {
      id: MTR_CORE_LAYER,
      type: "circle",
      source: MTR_SOURCE,
      filter: ["==", ["get", "interchange"], true],
      minzoom: 11.5,
      paint: {
        "circle-color": ["get", "core"],
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 11.5, 1.2, 15, 2.6],
      },
    },
    before,
  );

  map.addLayer({
    id: MTR_LABEL_LAYER,
    type: "symbol",
    source: MTR_SOURCE,
    minzoom: MTR_LABEL_MINZOOM,
    layout: {
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 12.5, 10, 15, 12],
      "text-offset": [0, 1.1],
      "text-anchor": "top",
      "text-optional": true,
      // Default collision handling drops any name that cannot fit.
      "text-allow-overlap": false,
      "text-ignore-placement": false,
      "text-padding": 4,
    },
    paint: {
      "text-color": "#37474F",
      "text-halo-color": "#FFFFFF",
      "text-halo-width": 1.4,
    },
  });
}

/** Keep the user-facing fallback note short: no URLs, no stack noise. */
function conciseReason(message: string) {
  if (/webgl|context/i.test(message)) return "3D rendering is unavailable on this device.";
  if (/worker/i.test(message)) return "The map renderer could not start.";
  return "Map tiles could not be loaded.";
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

