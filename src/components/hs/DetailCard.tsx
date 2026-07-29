import {
  CalendarDays,
  ExternalLink,
  Heart,
  Layers,
  Ruler,
  Sparkles,
  TrainFront,
  X,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { PropertyImage } from "./PropertyImage";
import { photoFor, formatPhotoDistance } from "@/lib/photos";

import {
  formatArea,
  formatDate,
  formatPrice,
  formatUnitRate,
  regionOf,
  shortDistrict,
  type DistrictSummary,
  type Listing,
  type Mode,
} from "@/lib/property";
import { estimate, nearestEstate } from "@/lib/model";
import { mtrStations } from "@/lib/mtr";
import {
  RENT_NOTICE,
  formatRent,
  formatRentRate,
  grossYieldFor,
  monthlyRent,
  monthlyRentPerFt,
  rentAnchor,
} from "@/lib/rent";
import { formatMetres } from "@/lib/mtr";

export function DetailCard({
  listing,
  mode,
  districtSummary,
  favorite,
  onToggleFavorite,
  onClose,
}: {
  listing: Listing;
  mode: Mode;
  districtSummary?: DistrictSummary;
  favorite: boolean;
  onToggleFavorite: () => void;
  onClose: () => void;
}) {
  const summary = districtSummary;
  const vsMedian = summary ? Math.round((listing.unitRate / summary.medianUnitRate - 1) * 100) : 0;
  const v =
    listing.valuation ??
    (listing.mapped
      ? estimate(
          nearestEstate(listing.lat, listing.lng),
          listing.area,
          Number.parseFloat(listing.floor) || 5,
          listing.publicHousing,
        )
      : undefined);
  const vsActual = v ? Math.round((v.pricePoint / listing.price - 1) * 100) : 0;
  const isRent = mode === "rent";
  const photo = photoFor(listing);
  const rent = monthlyRent(listing);
  const station = listing.mapped && listing.stationIdx >= 0 ? mtrStations[listing.stationIdx] : null;


  return (
    <div
      role="dialog"
      aria-label="Transaction details"
      className="fh-enter pointer-events-auto max-h-full w-full overflow-y-auto overflow-x-hidden rounded-xl border border-border bg-card shadow-[var(--shadow-pop)] scroll-slim"
    >
      <div className="flex items-start gap-3 p-3">
        <PropertyImage
          listing={listing}
          className="h-20 w-28"
          sizes="96px"
          zoom={16}
        />

        <div className="min-w-0 flex-1">
          <p className="text-[11px] tracking-wide text-muted-foreground uppercase">
            {regionOf(listing.district)} · {shortDistrict(listing.district)}
          </p>
          <h3 className="mt-0.5 line-clamp-2 text-sm leading-snug font-semibold">
            {listing.address}
          </h3>
          <p className="mt-1 text-xl leading-none font-bold tracking-tight text-foreground tabular-nums">
            {isRent ? formatRent(rent) : formatPrice(listing.price)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground tabular-nums">
            {isRent ? formatRentRate(monthlyRentPerFt(listing)) : formatUnitRate(listing.unitRate)}
            {!isRent && summary ? (
              <span className="ml-1.5">
                ({vsMedian >= 0 ? "+" : ""}
                {vsMedian}% vs district median)
              </span>
            ) : null}
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Close details"
            onClick={onClose}
            className="size-7 text-muted-foreground"
          >
            <X className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={favorite ? "Remove from saved" : "Save listing"}
            aria-pressed={favorite}
            onClick={onToggleFavorite}
            className="size-7 text-muted-foreground hover:text-highlight"
          >
            <Heart className={cn("size-4", favorite && "fill-highlight text-highlight")} />
          </Button>
        </div>
      </div>

      <dl className="grid grid-cols-3 divide-x divide-border border-t border-border bg-surface text-center">
        <Stat icon={<Ruler className="size-3.5" />} label="Saleable" value={formatArea(listing.area)} />
        <Stat
          icon={<Layers className="size-3.5" />}
          label="Floor"
          value={listing.floor ? `${listing.floor}/F` : "—"}
        />
        <Stat
          icon={<CalendarDays className="size-3.5" />}
          label={isRent ? "Sale-value anchor" : "Registered"}
          value={formatDate(listing.dateISO)}
        />
      </dl>

      {station ? (
        <p className="flex items-center gap-1.5 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
          <TrainFront className="size-3.5 shrink-0 text-brand" aria-hidden />
          <span>
            Nearest MTR ·{" "}
            <strong className="font-semibold text-foreground">{station.nameEn}</strong> ·{" "}
            <span className="tabular-nums">{formatMetres(listing.stationM)}</span> straight-line
          </span>
        </p>
      ) : (
        <p className="border-t border-border px-3 py-2 text-[11px] text-highlight">
          Map location needs review — this record has no validated Hong Kong coordinate, so it is
          not plotted and no nearest-station distance is shown.
        </p>
      )}


      {isRent ? (
        <section aria-label="Indicative rent basis" className="border-t border-border px-3 py-2.5">
          <h4 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <Sparkles className="size-3.5 text-highlight" aria-hidden />
            How this indicative rent is derived
          </h4>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">Sale-value anchor</dt>
            <dd className="text-right font-medium tabular-nums">{formatPrice(rentAnchor(listing))}</dd>
            <dt className="text-muted-foreground">Assumed gross annual yield</dt>
            <dd className="text-right font-medium tabular-nums">
              {(grossYieldFor(listing) * 100).toFixed(1)}%
            </dd>
            <dt className="text-muted-foreground">Monthly = anchor × yield ÷ 12</dt>
            <dd className="text-right font-medium text-highlight tabular-nums">
              {formatRent(rent)}
            </dd>
          </dl>
          <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">{RENT_NOTICE}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              Rent assumptions &amp; methodology
            </Link>
          </div>
        </section>
      ) : v ? (
        <section
          aria-label="Model valuation"
          className="border-t border-border px-3 py-2.5"
        >
          <h4 className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            <Sparkles className="size-3.5 text-highlight" aria-hidden />
            ForeHome model valuation
          </h4>
          <p className="mt-1 text-lg leading-none font-bold text-highlight tabular-nums">
            {formatPrice(v.pricePoint)}
          </p>
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
            <dt className="text-muted-foreground">90% calibrated range</dt>
            <dd className="text-right font-medium tabular-nums">
              {formatPrice(v.priceLow)} – {formatPrice(v.priceHigh)}
            </dd>
            <dt className="text-muted-foreground">Expected annual change</dt>
            <dd className="text-right font-medium tabular-nums">
              {v.expectedAnnualChangePct >= 0 ? "+" : ""}
              {v.expectedAnnualChangePct.toFixed(1)}%
            </dd>
            <dt className="text-muted-foreground">vs recorded price</dt>
            <dd className="text-right font-medium tabular-nums">
              {vsActual >= 0 ? "+" : ""}
              {vsActual}% ({vsActual >= 0 ? "above" : "below"})
            </dd>
          </dl>
          <div className="mt-2 flex flex-wrap gap-2">
            <Link
              to="/"
              search={{
                estate: listing.estate,
                lat: listing.lat,
                lng: listing.lng,
                area: Math.round(listing.area),
                floor: Number.parseFloat(listing.floor) || 5,
                public: listing.publicHousing,
              }}
              className="inline-flex items-center gap-1 rounded-md bg-brand px-2.5 py-1.5 text-[11px] font-medium text-brand-foreground transition-colors hover:bg-brand-dark"
            >
              Use this transaction in the calculator
            </Link>
            <Link
              to="/"
              className="inline-flex items-center gap-1 rounded-md border border-border px-2.5 py-1.5 text-[11px] font-medium text-foreground transition-colors hover:bg-secondary"
            >
              How this model works
            </Link>
          </div>
        </section>
      ) : null}

      {photo.image ? (
        <p className="border-t border-border px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
          {photo.kind === "estate" ? (
            "Photo: "
          ) : (
            <>
              Nearby estate photo — this shows{" "}
              <strong className="font-semibold text-foreground">{photo.sourceEstate}</strong>,{" "}
              {formatPhotoDistance(photo.metres ?? 0)} away in straight line, not this building.
              Source:{" "}
            </>
          )}
          <a
            href={photo.image.pageUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {photo.image.title.replace(/\.(jpg|jpeg|png)$/i, "")}
            <ExternalLink className="ml-0.5 inline size-2.5" aria-hidden />
          </a>{" "}
          by {photo.image.author} ·{" "}
          <a
            href={photo.image.licenseUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2 hover:text-foreground"
          >
            {photo.image.license}
          </a>{" "}
          via {photo.image.source}
          {photo.kind === "estate" ? " · verified estate match" : ""}
        </p>
      ) : (
        <p className="border-t border-border px-3 py-2 text-[10px] leading-relaxed text-muted-foreground">
          No verified photo available, so we show a location map at the validated estate
          coordinate. Map tiles ©{" "}
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer noopener"
            className="underline underline-offset-2 hover:text-foreground"
          >
            OpenStreetMap
          </a>{" "}
          contributors.
        </p>
      )}


      <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-[11px] text-muted-foreground">
        <span>
          Ref {listing.id}
          {listing.tower ? ` · Tower ${listing.tower}` : ""}
          {listing.block ? ` · Block ${listing.block}` : ""}
          {listing.flat ? ` · Flat ${listing.flat}` : ""}
        </span>
        <span>{listing.publicHousing ? "Public housing" : "Private"}</span>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="px-2 py-2">
      <dt className="flex items-center justify-center gap-1 text-[11px] text-muted-foreground">
        {icon}
        {label}
      </dt>
      <dd className="mt-0.5 text-[13px] font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
