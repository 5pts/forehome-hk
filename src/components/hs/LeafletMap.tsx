import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import "leaflet.markercluster/dist/MarkerCluster.Default.css";
import { formatPinPrice, formatPrice, type Listing } from "@/lib/property";
import { markSvgMarkup } from "./ForeHomeMark";
import { estateName } from "./PropertyMap";
import { capsuleWidth, declutter, type Candidate } from "@/lib/declutter";
import { mtrStations, stationSvg } from "@/lib/mtr";

interface Props {
  listings: Listing[];
  activeId: string | null;
  onSelect: (id: string) => void;
  showMtr?: boolean;
}

const HK_CENTER: [number, number] = [22.353, 114.13];
const FOREST = "#12372A";
const IVORY = "#F6F2E7";
const MTR_LABEL_MINZOOM = 12.5;

function prefersReducedMotion() {
  return (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true
  );
}

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string,
  );
}

function pinIcon(listing: Listing, active: boolean, labelled: boolean) {
  const estate = estateName(listing.address);
  const html = labelled
    ? `<span class="hs-pin${active ? " is-active" : ""}"><span class="hs-pin-glyph" aria-hidden="true">${markSvgMarkup(
        active ? IVORY : FOREST,
        active ? FOREST : IVORY,
        11,
      )}</span><span class="hs-pin-price">${formatPinPrice(listing.price)}</span>${
        active ? `<span class="hs-pin-estate">${escapeHtml(estate)}</span>` : ""
      }</span>`
    : `<span class="hs-pin is-dot"><span class="hs-pin-dot" aria-hidden="true"></span></span>`;
  return L.divIcon({ className: "hs-leaflet-pin", html, iconSize: [0, 0] });
}

/** Proven 2D fallback renderer: Leaflet + OpenStreetMap raster tiles. */
export default function LeafletMap({ listings, activeId, onSelect, showMtr = true }: Props) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.MarkerClusterGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const mtrLayerRef = useRef<L.LayerGroup | null>(null);
  const mtrLabelsRef = useRef<L.LayerGroup | null>(null);
  const destroyedRef = useRef(false);
  const listingsRef = useRef(listings);
  const activeRef = useRef(activeId);
  const onSelectRef = useRef(onSelect);
  listingsRef.current = listings;
  activeRef.current = activeId;
  onSelectRef.current = onSelect;

  /** True only while the map instance is mounted and still has a container. */
  const isLive = (map: L.Map | null): map is L.Map =>
    !destroyedRef.current && !!map && !!(map as unknown as { _container?: HTMLElement })._container;

  /* ---------- init ---------- */
  useEffect(() => {
    destroyedRef.current = false;
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: HK_CENTER,
      zoom: 11,
      zoomControl: true,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);

    const cluster = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 62,
      iconCreateFunction: (c) =>
        L.divIcon({
          className: "hs-leaflet-cluster",
          html: `<span>${c.getChildCount()}</span>`,
          iconSize: [38, 38],
        }),
    });
    clusterRef.current = cluster;
    map.addLayer(cluster);

    /* MTR: quiet white discs with line-colour rings, labels only when close in. */
    const stationLayer = L.layerGroup();
    const labelLayer = L.layerGroup();
    mtrLayerRef.current = stationLayer;
    mtrLabelsRef.current = labelLayer;

    mtrStations.forEach((s) => {
      const marker = L.marker([s.latitude, s.longitude], {
        icon: L.divIcon({
          className: "hs-mtr-pin",
          html: `<span class="hs-mtr-disc">${stationSvg(s, 14)}</span>`,
          iconSize: [14, 14],
          iconAnchor: [7, 7],
        }),
        title: `${s.nameEn} Station — ${s.lines.map((l) => l.name).join(" · ")}`,
        keyboard: true,
      });
      marker.bindPopup(
        `<strong>${escapeHtml(s.nameEn)} Station</strong><br/><span>${escapeHtml(
          s.lines.map((l) => l.name).join(" · "),
        )}</span>`,
      );
      stationLayer.addLayer(marker);
    });

    const renderStationLabels = () => {
      if (!isLive(mapRef.current)) return;
      labelLayer.clearLayers();
      if (map.getZoom() < MTR_LABEL_MINZOOM) return;
      const bounds = map.getBounds();
      const visible = mtrStations.filter((s) => bounds.contains([s.latitude, s.longitude]));
      const candidates: Candidate<null>[] = visible.map((s, i) => {
        const pt = map.latLngToContainerPoint([s.latitude, s.longitude]);
        const w = s.nameEn.length * 6.2 + 8;
        return {
          key: s.id,
          priority: i,
          box: { x: pt.x - w / 2, y: pt.y + 8, w, h: 14 },
          payload: null,
        };
      });
      const keep = declutter(candidates, 2);
      visible
        .filter((s) => keep.has(s.id))
        .forEach((s) => {
          labelLayer.addLayer(
            L.marker([s.latitude, s.longitude], {
              interactive: false,
              icon: L.divIcon({
                className: "hs-mtr-label",
                html: `<span>${escapeHtml(s.nameEn)}</span>`,
                iconSize: [0, 0],
              }),
            }),
          );
        });
    };

    /* ---------- property marker decluttering ---------- */
    const refreshPins = () => {
      const c = clusterRef.current;
      if (!c || !isLive(mapRef.current)) return;
      const unclustered: { id: string; marker: L.Marker; listing: Listing }[] = [];
      markersRef.current.forEach((marker, id) => {
        const listing = listingsRef.current.find((l) => l.id === id);
        if (!listing) return;
        if (c.getVisibleParent(marker) !== marker) return;
        unclustered.push({ id, marker, listing });
      });

      const sorted = [...unclustered].sort((a, b) => b.listing.price - a.listing.price);
      const candidates: Candidate<null>[] = sorted.map(({ id, listing }, i) => {
        const active = id === activeRef.current;
        const pt = map.latLngToContainerPoint([listing.lat, listing.lng]);
        const w = capsuleWidth(
          formatPinPrice(listing.price),
          true,
          active ? estateName(listing.address).length * 6.4 + 10 : 0,
        );
        const h = active ? 30 : 24;
        return {
          key: id,
          priority: active ? -1 : i,
          box: { x: pt.x - w / 2, y: pt.y - h / 2, w, h },
          payload: null,
        };
      });
      const labelled = declutter(candidates, 2);

      unclustered.forEach(({ id, marker, listing }) => {
        const active = id === activeRef.current;
        marker.setIcon(pinIcon(listing, active, active || labelled.has(id)));
        marker.setZIndexOffset(active ? 1000 : labelled.has(id) ? 200 : 0);
      });
    };

    const onViewChange = () => {
      if (!isLive(mapRef.current)) return;
      renderStationLabels();
      refreshPins();
    };
    map.on("zoomend moveend", onViewChange);
    cluster.on("animationend", refreshPins);

    const ro = new ResizeObserver(() => {
      if (!isLive(mapRef.current)) return;
      map.invalidateSize();
      onViewChange();
    });
    ro.observe(containerRef.current);

    // Expose the refresher for the data/selection effects below.
    (map as unknown as { _fhRefresh: () => void })._fhRefresh = onViewChange;

    return () => {
      destroyedRef.current = true;
      ro.disconnect();
      // Stop any in-flight pan/zoom/fitBounds animation before teardown so no
      // deferred Leaflet callback runs against a detached container.
      map.stop();
      map.off("zoomend moveend", onViewChange);
      cluster.off("animationend", refreshPins);
      cluster.off();
      cluster.clearLayers();
      labelLayer.clearLayers();
      stationLayer.clearLayers();
      if (map.hasLayer(cluster)) map.removeLayer(cluster);
      if (map.hasLayer(labelLayer)) map.removeLayer(labelLayer);
      if (map.hasLayer(stationLayer)) map.removeLayer(stationLayer);
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      mtrLayerRef.current = null;
      mtrLabelsRef.current = null;
    };
  }, []);

  /* MTR visibility */
  useEffect(() => {
    const map = mapRef.current;
    const layer = mtrLayerRef.current;
    const labels = mtrLabelsRef.current;
    if (!isLive(map) || !layer || !labels) return;
    if (showMtr) {
      layer.addTo(map);
      labels.addTo(map);
    } else {
      map.removeLayer(layer);
      map.removeLayer(labels);
    }
    (map as unknown as { _fhRefresh?: () => void })._fhRefresh?.();
  }, [showMtr]);

  /* data */
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!isLive(map) || !cluster) return;

    cluster.clearLayers();
    markersRef.current.clear();

    listings.forEach((listing) => {
      const marker = L.marker([listing.lat, listing.lng], {
        icon: pinIcon(listing, listing.id === activeId, true),
        title: `${estateName(listing.address)} — ${formatPrice(listing.price)}`,
        alt: `${listing.address} — ${formatPrice(listing.price)}`,
      });
      marker.bindPopup(
        `<strong>${escapeHtml(listing.address)}</strong><br/><span>${formatPrice(
          listing.price,
        )} · ${escapeHtml(listing.district)}</span>`,
      );
      marker.on("click", () => onSelectRef.current(listing.id));
      markersRef.current.set(listing.id, marker);
      cluster.addLayer(marker);
    });

    if (listings.length > 0) {
      map.fitBounds(
        L.latLngBounds(listings.map((l) => [l.lat, l.lng] as [number, number])).pad(0.08),
        { animate: false, maxZoom: 14 },
      );
    } else {
      map.setView(HK_CENTER, 11);
    }
    (map as unknown as { _fhRefresh?: () => void })._fhRefresh?.();
    // Active-state icons are refreshed by the selection effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listings]);

  /* selection */
  useEffect(() => {
    const map = mapRef.current;
    const cluster = clusterRef.current;
    if (!isLive(map) || !cluster) return;

    (map as unknown as { _fhRefresh?: () => void })._fhRefresh?.();

    if (!activeId) return;
    const listing = listings.find((l) => l.id === activeId);
    const marker = markersRef.current.get(activeId);
    if (!listing || !marker) return;

    map.setView([listing.lat, listing.lng], Math.max(map.getZoom(), 15), {
      animate: !prefersReducedMotion(),
    });
    let cancelled = false;
    cluster.zoomToShowLayer(marker, () => {
      if (cancelled || !isLive(mapRef.current) || !map.hasLayer(cluster)) return;
      marker.openPopup();
      (map as unknown as { _fhRefresh?: () => void })._fhRefresh?.();
    });
    return () => {
      cancelled = true;
    };
  }, [activeId, listings]);

  return (
    <div className="relative h-full w-full">
      <div
        ref={containerRef}
        className="h-full w-full"
        role="region"
        aria-label="Map of listings (2D fallback renderer)"
      />
      <div className="absolute top-3 right-3 z-[550] flex rounded-md border border-border bg-card/95 p-0.5 shadow-[var(--shadow-card)] backdrop-blur">
        <span className="rounded bg-brand px-2.5 py-1 text-[12px] font-semibold text-brand-foreground">
          2D
        </span>
        <button
          type="button"
          disabled
          title="3D buildings need the WebGL map renderer, which is unavailable right now."
          aria-label="3D map view unavailable in the fallback 2D renderer"
          className="cursor-not-allowed rounded px-2.5 py-1 text-[12px] font-semibold text-muted-foreground opacity-50"
        >
          3D
        </button>
      </div>
    </div>
  );
}

