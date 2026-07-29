import { Heart, MapPin } from "lucide-react";
import { cn } from "@/lib/utils";
import { PropertyImage } from "./PropertyImage";
import {
  formatArea,
  formatDate,
  formatPrice,
  formatUnitRate,
  shortDistrict,
  type Listing,
  type Mode,
} from "@/lib/property";

export function ListingCard({
  listing,
  mode,
  active,
  favorite,
  onSelect,
  onToggleFavorite,
}: {
  listing: Listing;
  mode: Mode;
  active: boolean;
  favorite: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
}) {
  const isRent = mode === "rent";
  void isRent;

  return (
    <article
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "group relative cursor-pointer border-b border-border/70 px-3 py-3 transition-colors duration-200 last:border-b-0",
        "hover:bg-secondary/50",
        active ? "bg-secondary shadow-[inset_3px_0_0_0_var(--color-highlight)]" : "",
      )}
    >
      <div className="flex gap-3">
        <PropertyImage
          listing={listing}
          className="aspect-[4/3] h-[86px] w-[112px]"
          sizes="112px"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="line-clamp-2 text-[13px] leading-snug font-semibold text-foreground">
              {listing.address}
            </p>
            <button
              type="button"
              aria-label={favorite ? "Remove from saved" : "Save transaction"}
              aria-pressed={favorite}
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite();
              }}
              className="-mt-1 -mr-1 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-brand"
            >
              <Heart className={cn("size-4", favorite && "fill-highlight text-highlight")} />
            </button>
          </div>

          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3" />
            <span className="truncate">{shortDistrict(listing.district)}</span>
          </p>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className="text-lg leading-none font-bold tracking-tight text-foreground tabular-nums">
              {formatPrice(listing.price)}
            </span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatUnitRate(listing.unitRate)}
            </span>
          </div>

          {listing.valuation ? (
            <p className="mt-1 text-[11px] font-medium text-highlight tabular-nums">
              Model estimate {formatPrice(listing.valuation.pricePoint)}
            </p>
          ) : null}

          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <Tag>{formatArea(listing.area)}</Tag>
            {listing.floor ? <Tag>{listing.floor}/F</Tag> : null}
            {listing.block ? <Tag>Block {listing.block}</Tag> : null}
            {listing.publicHousing ? <Tag tone="brand">Public housing</Tag> : null}
            {!listing.mapped ? <Tag>Map location needs review</Tag> : null}
            <span className="ml-auto">{formatDate(listing.dateISO)}</span>
          </div>
        </div>
      </div>
    </article>
  );
}

function Tag({ children, tone }: { children: React.ReactNode; tone?: "brand" }) {
  return (
    <span
      className={cn(
        "rounded border px-1.5 py-0.5",
        tone === "brand"
          ? "border-brand/30 bg-accent text-accent-foreground"
          : "border-border bg-secondary",
      )}
    >
      {children}
    </span>
  );
}

