import { cn } from "@/lib/utils";

const TILE = 256;

function project(lat: number, lng: number, zoom: number) {
  const n = 2 ** zoom;
  const x = ((lng + 180) / 360) * n;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return { x, y };
}

/**
 * Deterministic, non-interactive location thumbnail built from OpenStreetMap
 * raster tiles and centred exactly on the listing coordinate. Renders a small
 * fixed grid of <img> tiles (lazy loaded) — no Leaflet instance per card.
 */
export function LocationMap({
  lat,
  lng,
  zoom = 15,
  radius = 1,
  label = "Location map",
  className,
  address,
}: {
  lat: number;
  lng: number;
  zoom?: number;
  radius?: number;
  label?: string;
  className?: string;
  address: string;
}) {
  const p = project(lat, lng, zoom);
  const tx = Math.floor(p.x);
  const ty = Math.floor(p.y);
  const fx = p.x - tx;
  const fy = p.y - ty;

  const offsets: number[] = [];
  for (let i = -radius; i <= radius; i += 1) offsets.push(i);

  return (
    <div
      className={cn(
        "relative shrink-0 overflow-hidden rounded-md bg-secondary",
        className,
      )}
      role="img"
      aria-label={`Map showing the verified location of ${address}`}
    >
      <div className="absolute top-1/2 left-1/2 h-0 w-0 overflow-visible" aria-hidden>
        {offsets.map((dy) =>
          offsets.map((dx) => (
            <img
              key={`${dx}:${dy}`}
              src={`https://tile.openstreetmap.org/${zoom}/${tx + dx}/${ty + dy}.png`}
              alt=""
              loading="lazy"
              decoding="async"
              width={TILE}
              height={TILE}
              className="pointer-events-none absolute max-w-none opacity-95 saturate-[0.55]"
              style={{
                left: `${Math.round((dx - fx) * TILE)}px`,
                top: `${Math.round((dy - fy) * TILE)}px`,
              }}
            />
          )),
        )}
      </div>

      {/* Pin, exactly on the listing coordinate (container centre). */}
      <span
        aria-hidden
        className="absolute top-1/2 left-1/2 block size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[var(--color-brand-foreground)] bg-brand shadow-[0_0_0_3px_color-mix(in_oklch,var(--color-highlight)_65%,transparent)]"
      />

      <span className="absolute bottom-1 left-1 rounded-sm bg-brand/85 px-1.5 py-0.5 text-[9px] font-medium tracking-wide text-brand-foreground uppercase">
        {label}
      </span>
      <span className="absolute right-1 bottom-1 rounded-sm bg-card/80 px-1 text-[8px] leading-tight text-muted-foreground">
        © OSM
      </span>
    </div>
  );
}

