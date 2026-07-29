import { Building2, ChevronRight, MapPin, TrainFront } from "lucide-react";
import { cn } from "@/lib/utils";
import { PropertyImage } from "./PropertyImage";
import {
  formatArea,
  formatCount,
  formatDate,
  formatPrice,
  formatUnitRate,
  rollupToMarker,
  shortDistrict,
  type EstateRollup,
} from "@/lib/property";
import { formatMetres, mtrStations } from "@/lib/mtr";

/**
 * One estate / development in the sidebar. Every figure is rolled up from the
 * real transaction dataset — nothing here is invented copy.
 */
export function EstateCard({
  estate,
  selected,
  hovered,
  onSelect,
  onHover,
}: {
  estate: EstateRollup;
  selected: boolean;
  hovered: boolean;
  onSelect: () => void;
  onHover: (key: string | null) => void;
}) {
  const station = estate.stationIdx >= 0 ? mtrStations[estate.stationIdx] : null;

  return (
    <article
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      onClick={onSelect}
      onMouseEnter={() => onHover(estate.key)}
      onMouseLeave={() => onHover(null)}
      onFocus={() => onHover(estate.key)}
      onBlur={() => onHover(null)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "group relative cursor-pointer border-b border-border/60 px-3 py-2.5 transition-colors duration-150 last:border-b-0",
        hovered && !selected ? "bg-secondary/40" : "",
        selected ? "bg-secondary shadow-[inset_3px_0_0_0_var(--color-brand)]" : "hover:bg-secondary/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex min-w-0 items-center gap-1.5 text-[13px] leading-snug font-semibold text-foreground">
            <Building2 className="size-3.5 shrink-0 text-brand" aria-hidden />
            <span className="truncate">{estate.name}</span>
          </h3>
          <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
            <MapPin className="size-3 shrink-0" aria-hidden />
            <span className="truncate">{shortDistrict(estate.district)}</span>
          </p>
        </div>
        <ChevronRight
          className={cn(
            "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform",
            selected && "translate-x-0.5 text-brand",
          )}
          aria-hidden
        />
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
        <span className="text-[15px] leading-none font-bold text-foreground">
          {formatPrice(estate.medianPrice)}
        </span>
        <span>median · {formatUnitRate(estate.medianUnitRate)}</span>
        <span>· {formatArea(estate.medianArea)}</span>
      </div>

      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        <span className="rounded border border-border bg-secondary px-1.5 py-0.5 tabular-nums">
          {formatCount(estate.count)} recorded {estate.count === 1 ? "sale" : "sales"}
        </span>
        <span className="tabular-nums">
          Latest {formatDate(estate.latestDate)} · {formatPrice(estate.latestPrice)}
        </span>
        {station ? (
          <span className="flex items-center gap-1 tabular-nums">
            <TrainFront className="size-3 shrink-0 text-brand" aria-hidden />
            {station.nameEn} · {formatMetres(estate.stationM)}
          </span>
        ) : null}
        {!estate.mapped ? (
          <span className="rounded border border-highlight/40 px-1.5 py-0.5 text-highlight">
            Map location needs review
          </span>
        ) : null}
      </div>

      {selected ? (
        <div className="mt-2.5">
          <PropertyImage
            listing={rollupToMarker(estate)}
            className="aspect-[16/9] w-full"
            sizes="(max-width: 768px) 100vw, 420px"
          />
        </div>
      ) : null}
    </article>
  );
}

