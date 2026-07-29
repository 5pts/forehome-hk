import { useEffect, useMemo, useRef, useState } from "react";
import { CalendarDays, ChevronDown, Loader2, TrainFront, X } from "lucide-react";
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
  summarize,
  type EstateRollup,
  type Listing,
} from "@/lib/property";
import { formatMetres, mtrStations } from "@/lib/mtr";

const PAGE = 40;

/**
 * Docked, collapsible "recorded sale history" surface for one estate. The map
 * stays the primary canvas — this panel is dismissible and never full-screen
 * on desktop.
 */
export function TransactionPanel({
  estate,
  transactions,
  loading,
  activeId,
  highlightId,
  onSelectTransaction,
  onClose,
}: {
  estate: EstateRollup;
  transactions: Listing[];
  loading: boolean;
  activeId: string | null;
  highlightId: string | null;
  onSelectTransaction: (id: string) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"overview" | "transactions">("transactions");
  const [visible, setVisible] = useState(PAGE);
  const [collapsed, setCollapsed] = useState(false);
  const highlightRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    setVisible(PAGE);
    setCollapsed(false);
    setTab("transactions");
  }, [estate.key]);

  /** Paginate to, then reveal, an exactly-searched record. */
  useEffect(() => {
    if (!highlightId) return;
    const i = transactions.findIndex((t) => t.id === highlightId);
    if (i < 0) return;
    setVisible((v) => (i < v ? v : Math.ceil((i + 1) / PAGE) * PAGE));
    const t = window.setTimeout(() => {
      highlightRef.current?.scrollIntoView({ block: "center", behavior: "auto" });
    }, 60);
    return () => window.clearTimeout(t);
  }, [highlightId, transactions]);



  const summary = useMemo(() => summarize(transactions), [transactions]);
  const shown = transactions.slice(0, visible);
  const station = estate.stationIdx >= 0 ? mtrStations[estate.stationIdx] : null;

  return (
    <section
      aria-label={`${estate.name} recorded sale history`}
      className="pointer-events-auto flex max-h-full w-full flex-col overflow-hidden rounded-t-xl border border-b-0 border-border bg-card shadow-[var(--shadow-card)] transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-none sm:rounded-xl sm:border-b"
      style={{ animation: "forehome-dock 200ms ease-out" }}
    >
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b border-border bg-surface px-3 py-2">
        <div className="min-w-0">
          <h2 className="truncate text-[13px] font-semibold text-foreground">
            {estate.name} · Recorded sale history
          </h2>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
            {loading
              ? "Loading historical transactions…"
              : `${formatCount(summary.count)} historical ${
                  summary.count === 1 ? "transaction" : "transactions"
                } · median ${formatPrice(summary.medianPrice)} · ${formatUnitRate(
                  summary.medianUnitRate,
                )} · ${summary.dateMin ? formatDate(summary.dateMin) : "—"} – ${
                  summary.dateMax ? formatDate(summary.dateMax) : "—"
                }`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand sale history" : "Collapse sale history"}
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <ChevronDown className={cn("size-4 transition-transform", collapsed && "rotate-180")} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sale history"
            className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </div>
      </header>

      {collapsed ? null : (
        <>
          <div className="flex gap-1 border-b border-border px-2 py-1.5 md:hidden">
            <TabButton active={tab === "overview"} onClick={() => setTab("overview")}>
              Estate overview
            </TabButton>
            <TabButton active={tab === "transactions"} onClick={() => setTab("transactions")}>
              Transactions · {formatCount(summary.count)}
            </TabButton>
          </div>

          <div className={cn("min-h-0 flex-1 overflow-x-hidden overflow-y-auto scroll-slim")}>
            <div className={cn(tab === "overview" ? "block md:hidden" : "hidden")}>
              <Overview estate={estate} station={station?.nameEn ?? null} />
            </div>

            <div className={cn(tab === "transactions" ? "block" : "hidden md:block")}>
              {loading ? (
                <p className="flex items-center gap-2 px-3 py-6 text-[13px] text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Loading recorded sales…
                </p>
              ) : transactions.length === 0 ? (
                <p className="px-3 py-6 text-[13px] text-muted-foreground">
                  No recorded sales match the current filters for this estate.
                </p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {shown.map((t) => (
                    <li key={t.id} ref={t.id === highlightId ? highlightRef : undefined}>
                      <TransactionRow
                        listing={t}
                        active={t.id === activeId}
                        highlighted={t.id === highlightId}
                        onSelect={() => onSelectTransaction(t.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}

              {shown.length < transactions.length ? (
                <div className="p-2.5">
                  <button
                    type="button"
                    onClick={() => setVisible((v) => v + PAGE)}
                    className="h-9 w-full rounded-md border border-border text-[12px] font-medium transition-colors hover:border-brand hover:text-brand"
                  >
                    Show 40 more · {formatCount(transactions.length - shown.length)} remaining
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function Overview({ estate, station }: { estate: EstateRollup; station: string | null }) {
  return (
    <div className="p-3">
      <PropertyImage
        listing={rollupToMarker(estate)}
        className="aspect-[16/9] w-full"
        sizes="100vw"
      />
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
        <dt className="text-muted-foreground">District</dt>
        <dd className="text-right font-medium">{shortDistrict(estate.district)}</dd>
        <dt className="text-muted-foreground">Recorded sales</dt>
        <dd className="text-right font-medium tabular-nums">{formatCount(estate.count)}</dd>
        <dt className="text-muted-foreground">Unique addresses</dt>
        <dd className="text-right font-medium tabular-nums">{formatCount(estate.addressCount)}</dd>
        <dt className="text-muted-foreground">Median price</dt>
        <dd className="text-right font-medium tabular-nums">{formatPrice(estate.medianPrice)}</dd>
        <dt className="text-muted-foreground">Median HK$/ft²</dt>
        <dd className="text-right font-medium tabular-nums">
          {formatUnitRate(estate.medianUnitRate)}
        </dd>
        <dt className="text-muted-foreground">Median saleable area</dt>
        <dd className="text-right font-medium tabular-nums">{formatArea(estate.medianArea)}</dd>
        <dt className="text-muted-foreground">Latest recorded sale</dt>
        <dd className="text-right font-medium tabular-nums">
          {formatDate(estate.latestDate)} · {formatPrice(estate.latestPrice)}
        </dd>
        <dt className="text-muted-foreground">Nearest MTR</dt>
        <dd className="text-right font-medium tabular-nums">
          {station ? `${station} · ${formatMetres(estate.stationM)}` : "Not available"}
        </dd>
      </dl>
      {!estate.mapped ? (
        <p className="mt-2 text-[11px] text-highlight">
          Map location needs review — no validated Hong Kong coordinate for this estate.
        </p>
      ) : null}
    </div>
  );
}

function TransactionRow({
  listing,
  active,
  highlighted,
  onSelect,
}: {
  listing: Listing;
  active: boolean;
  highlighted: boolean;
  onSelect: () => void;
}) {
  const station = listing.stationIdx >= 0 ? mtrStations[listing.stationIdx] : null;
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-2 px-3 py-2 text-left transition-colors",
        active ? "bg-secondary" : "hover:bg-secondary/50",
        highlighted && "shadow-[inset_3px_0_0_0_var(--color-highlight)]",
      )}
    >
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
          <CalendarDays className="size-3 shrink-0" aria-hidden />
          {formatDate(listing.dateISO)}
          {highlighted ? (
            <span className="rounded bg-highlight/15 px-1 text-[10px] font-semibold text-highlight">
              Searched record
            </span>
          ) : null}
        </p>
        <p className="mt-0.5 truncate text-[12.5px] font-medium text-foreground">
          {listing.address}
        </p>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
          <span>{formatArea(listing.area)}</span>
          <span>{listing.floor ? `${listing.floor}/F` : "Floor —"}</span>
          <span>{listing.publicHousing ? "Public" : "Private"}</span>
          {station ? (
            <span className="flex items-center gap-1">
              <TrainFront className="size-3 shrink-0 text-brand" aria-hidden />
              {station.nameEn} · {formatMetres(listing.stationM)}
            </span>
          ) : (
            <span className="text-highlight">Map location needs review</span>
          )}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className="text-[13px] font-bold text-foreground tabular-nums">
          {formatPrice(listing.price)}
        </p>
        <p className="text-[11px] text-muted-foreground tabular-nums">
          {formatUnitRate(listing.unitRate)}
        </p>
      </div>
    </button>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "flex-1 rounded-md px-3 py-1.5 text-[12px] font-medium transition-colors",
        active ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:bg-secondary",
      )}
    >
      {children}
    </button>
  );
}
