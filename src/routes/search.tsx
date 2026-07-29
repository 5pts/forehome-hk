import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Database,
  Info,
  LayoutList,
  Loader2,
  Map as MapIcon,
  SearchX,
  TriangleAlert,
} from "lucide-react";
import { Header } from "@/components/hs/Header";
import { FilterBar } from "@/components/hs/FilterBar";
import { EstateCard } from "@/components/hs/EstateCard";
import { TransactionPanel } from "@/components/hs/TransactionPanel";
import { DetailCard } from "@/components/hs/DetailCard";
import { MapPanel } from "@/components/hs/MapPanel";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  defaultFilters,
  estateKeyOf,
  filterListings,
  formatCount,
  formatPrice,
  formatUnitRate,
  rollupEstates,
  rollupToMarker,
  shortDistrict,
  sortEstates,
  datasetLine,
  type EstateRollup,
  type Filters,
  type Listing,
  type Manifest,
  type Mode,
  type EstateSummary,
  type AddressEntry,
} from "@/lib/property";
import {
  districtsForQuery,
  loadAddresses,
  loadChunk,
  loadEstates,
  loadManifest,
  loadRecent,
  normalizeQuery,
  searchIndex,
  type Suggestion,
} from "@/lib/dataset";

const TITLE = "ForeHome — Hong Kong Estate Explorer, Map & Model Estimates";
const DESCRIPTION =
  "Explore 3,886 Hong Kong estates and developments on an interactive map, with 47,859 recorded 2020–2023 sales, per-estate sale history and ForeHome model price estimates.";

export const Route = createFileRoute("/search")({
  validateSearch: (search: Record<string, unknown>): { mode: Mode } => ({
    mode: search.mode === "rent" ? "rent" : "buy",
  }),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://forehome-hk-ai.lovable.app/" }],
  }),
  component: Index,
});

const PAGE_SIZE = 40;
const MAX_MAP_POINTS = 6000;

function summaryToRollup(e: EstateSummary, districtName: string): EstateRollup {
  return {
    key: estateKeyOf(e.name),
    name: e.name,
    district: districtName,
    districtIndex: e.districtIndex,
    count: e.count,
    addressCount: e.addressCount,
    latestDate: e.latestDate,
    latestPrice: e.latestPrice,
    medianPrice: e.medianPrice,
    medianUnitRate: e.medianUnitRate,
    medianArea: e.medianArea,
    lat: e.lat,
    lng: e.lng,
    mapped: !e.needsReview && Boolean(e.lat && e.lng),
    stationIdx: e.stationIdx,
    stationM: e.stationM,
  };
}

function Index() {
  const { mode } = Route.useSearch();
  const navigate = useNavigate({ from: "/search" });

  const [filters, setFilters] = useState<Filters>(defaultFilters);
  const [view, setView] = useState<"list" | "map">("list");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [hoverKey, setHoverKey] = useState<string | null>(null);

  const [selectedEstate, setSelectedEstate] = useState<EstateRollup | null>(null);
  const [estateRows, setEstateRows] = useState<Listing[] | null>(null);
  const [estateLoading, setEstateLoading] = useState(false);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [estates, setEstates] = useState<EstateSummary[] | null>(null);
  const [addresses, setAddresses] = useState<AddressEntry[] | null>(null);
  const [rows, setRows] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [debouncedQuery, setDebouncedQuery] = useState("");

  /* ---------- bootstrap: manifest + estate summaries ---------- */
  useEffect(() => {
    let alive = true;
    setError(null);
    Promise.all([loadManifest(), loadEstates()])
      .then(([m, e]) => {
        if (!alive) return;
        setManifest(m);
        setEstates(e);
      })
      .catch((err: Error) => alive && setError(err.message));
    return () => {
      alive = false;
    };
  }, [reloadKey]);

  /* ---------- debounce the query ---------- */
  const query = filters.query;
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 220);
    return () => clearTimeout(t);
  }, [query]);

  /* ---------- lazy address index (only once the user searches) ---------- */
  useEffect(() => {
    if (debouncedQuery.length < 2 || addresses) return;
    let alive = true;
    loadAddresses()
      .then((a) => alive && setAddresses(a))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [debouncedQuery, addresses]);

  /* ---------- scope: which chunks do we actually need? ---------- */
  const districtSlug =
    filters.district === "all"
      ? null
      : (manifest?.districts.find((d) => d.name === filters.district)?.slug ?? null);

  const scopeKey = `${districtSlug ?? "-"}|${districtSlug ? "" : debouncedQuery.toLowerCase()}`;
  const scopeRef = useRef("");

  useEffect(() => {
    if (!manifest) return;
    const key = scopeKey;
    scopeRef.current = key;
    setLoading(true);
    setError(null);

    const run = async (): Promise<Listing[]> => {
      if (districtSlug) {
        const d = manifest.districts.find((x) => x.slug === districtSlug)!;
        return loadChunk(d.slug, d.name);
      }
      if (debouncedQuery.length >= 2 && estates) {
        const addr = addresses ?? (await loadAddresses().catch(() => [] as AddressEntry[]));
        const idxs = districtsForQuery(debouncedQuery, estates, addr);
        if (!idxs.length) return [];
        const chunks = await Promise.all(
          idxs.map((i) => {
            const d = manifest.districts[i];
            return loadChunk(d.slug, d.name);
          }),
        );
        return chunks.flat();
      }
      return loadRecent(manifest);
    };

    run()
      .then((r) => {
        if (scopeRef.current !== key) return;
        setRows(r);
        setLoading(false);
      })
      .catch((err: Error) => {
        if (scopeRef.current !== key) return;
        setError(err.message);
        setLoading(false);
      });
  }, [manifest, estates, addresses, districtSlug, debouncedQuery, scopeKey, reloadKey]);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [scopeKey, mode]);

  /* ---------- derived ---------- */
  const effective = useMemo<Filters>(() => ({ ...filters, mode }), [filters, mode]);

  const filtersActive =
    filters.price !== "all" ||
    filters.area !== "all" ||
    filters.floor !== "all" ||
    filters.publicHousing !== "all" ||
    filters.year !== "all";

  const isNarrowed = Boolean(districtSlug) || debouncedQuery.length >= 2;
  /** Estate roll-ups come from real transactions whenever a scope is loaded. */
  const fromTransactions = isNarrowed || filtersActive;

  /** Filters without the free text: an estate's metrics cover all its sales. */
  const matches = useMemo(
    () => (mode === "rent" ? [] : filterListings(rows, { ...effective, query: "" })),
    [rows, effective, mode],
  );

  /** Estates that have at least one transaction matching the text query. */
  const queryKeys = useMemo(() => {
    if (mode === "rent" || debouncedQuery.length < 2) return null;
    const hits = filterListings(rows, effective);
    return new Set(hits.map((r) => estateKeyOf(r.estate)));
  }, [rows, effective, mode, debouncedQuery]);

  const estateList = useMemo<EstateRollup[]>(() => {
    if (mode === "rent") return [];
    if (fromTransactions) {
      const all = rollupEstates(matches);
      const scoped = queryKeys ? all.filter((e) => queryKeys.has(e.key)) : all;
      return sortEstates(scoped, filters.sort);
    }
    if (!estates || !manifest) return [];
    return sortEstates(

      estates.map((e) => summaryToRollup(e, manifest.districts[e.districtIndex]?.name ?? "")),
      filters.sort,
    );
  }, [mode, fromTransactions, matches, estates, manifest, filters.sort]);

  const totals = useMemo(() => {
    const sales = estateList.reduce((s, e) => s + e.count, 0);
    return { estates: estateList.length, sales };
  }, [estateList]);

  const shown = useMemo(() => estateList.slice(0, visible), [estateList, visible]);

  /* ---------- exact address search → auto-select + highlight ---------- */
  useEffect(() => {
    if (mode === "rent" || debouncedQuery.length < 4 || !rows.length) return;
    const q = normalizeQuery(debouncedQuery);
    const exact = rows.find((r) => normalizeQuery(r.address) === q);
    if (!exact) return;
    setHighlightId(exact.id);
    setSelectedEstate((prev) =>
      prev && prev.key === estateKeyOf(exact.estate)
        ? prev
        : (rollupEstates(rows.filter((r) => estateKeyOf(r.estate) === estateKeyOf(exact.estate)))[0] ??
          prev),
    );
  }, [debouncedQuery, rows, mode]);

  /* ---------- transactions for the selected estate ---------- */
  useEffect(() => {
    if (!selectedEstate || !manifest) {
      setEstateRows(null);
      return;
    }
    let alive = true;
    const key = selectedEstate.key;
    const inScope = rows.filter((r) => estateKeyOf(r.estate) === key);
    // The loaded scope only holds the whole sale history when it already has
    // every recorded sale for this estate; otherwise fetch the district chunk.
    if (inScope.length && inScope.length >= selectedEstate.count) {
      setEstateRows(inScope);
      setEstateLoading(false);
      return;
    }

    const di = selectedEstate.districtIndex;
    const d = manifest.districts[di] ?? manifest.districts.find((x) => x.name === selectedEstate.district);
    if (!d) {
      setEstateRows([]);
      return;
    }
    setEstateLoading(true);
    loadChunk(d.slug, d.name)
      .then((all) => {
        if (!alive) return;
        setEstateRows(all.filter((r) => estateKeyOf(r.estate) === key));
        setEstateLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setEstateRows([]);
        setEstateLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [selectedEstate, manifest, rows]);

  /** Filters (minus the free-text query) still apply inside the history panel. */
  const estateTransactions = useMemo(() => {
    if (!estateRows) return [];
    return filterListings(estateRows, { ...effective, query: "", district: "all" });
  }, [estateRows, effective]);

  const active = useMemo(
    () => estateTransactions.find((l) => l.id === activeId) ?? null,
    [estateTransactions, activeId],
  );
  const activeDistrict = useMemo(
    () => manifest?.districts.find((d) => d.name === active?.district),
    [manifest, active],
  );

  const suggestions = useMemo<Suggestion[]>(
    () =>
      debouncedQuery.length >= 2 && estates && !selectedEstate
        ? searchIndex(debouncedQuery, estates, addresses ?? [])
        : [],
    [debouncedQuery, estates, addresses, selectedEstate],
  );

  const mapListings = useMemo<Listing[]>(() => {
    if (selectedEstate && estateTransactions.length) {
      return estateTransactions.filter((l) => l.mapped).slice(0, MAX_MAP_POINTS);
    }
    return estateList
      .filter((e) => e.mapped)
      .slice(0, MAX_MAP_POINTS)
      .map(rollupToMarker);
  }, [selectedEstate, estateTransactions, estateList]);

  const mapActiveId = activeId ?? (selectedEstate ? `E:${selectedEstate.name}` : hoverKey ? null : null);

  /* ---------- handlers ---------- */
  const patch = useCallback((p: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...p }));
    setVisible(PAGE_SIZE);
    setActiveId(null);
  }, []);

  const reset = useCallback(() => {
    setFilters({ ...defaultFilters, mode });
    setVisible(PAGE_SIZE);
    setActiveId(null);
    setSelectedEstate(null);
    setHighlightId(null);
  }, [mode]);

  const changeMode = useCallback((next: Mode) => navigate({ to: "/search", search: { mode: next } }), [navigate]);

  const selectEstate = useCallback((e: EstateRollup | null) => {
    setSelectedEstate(e);
    setActiveId(null);
    if (!e) setHighlightId(null);
  }, []);

  const selectFromMap = useCallback(
    (id: string) => {
      if (id.startsWith("E:")) {
        const name = id.slice(2);
        const hit = estateList.find((e) => e.name === name);
        if (hit) {
          selectEstate(hit);
          setView("map");
        }
        return;
      }
      setActiveId(id);
      setView("map");
    },
    [estateList, selectEstate],
  );

  const applySuggestion = useCallback(
    (s: Suggestion) => {
      patch({ query: s.label });
    },
    [patch],
  );

  return (
    <div className="flex h-dvh min-h-dvh flex-col bg-background text-foreground">
      <Header
        query={effective.query}
        onQueryChange={(v) => {
          setHighlightId(null);
          setSelectedEstate(null);
          patch({ query: v });
        }}
        view={view}
        onViewChange={setView}
        mode={mode}
        onModeChange={changeMode}
        favoriteCount={0}
      />

      <FilterBar
        districts={manifest?.districts ?? []}
        filters={effective}
        onChange={patch}
        onReset={reset}
        resultCount={totals.sales}
      />

      {/* Mobile segmented switch */}
      <div className="flex items-center gap-2 border-b border-border px-3 py-2 md:hidden">
        <div className="flex flex-1 rounded-md border border-border p-0.5">
          <SegButton active={view === "list"} onClick={() => setView("list")}>
            <LayoutList className="size-3.5" /> Estates
          </SegButton>
          <SegButton active={view === "map"} onClick={() => setView("map")}>
            <MapIcon className="size-3.5" /> Map
          </SegButton>
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {formatCount(totals.estates)} {totals.estates === 1 ? "estate" : "estates"}
        </span>
      </div>

      <main className="flex min-h-0 flex-1">
        <section
          aria-label="Hong Kong estates and developments"
          aria-busy={loading}
          className={cn(
            "scroll-slim min-h-0 w-full flex-col overflow-x-hidden overflow-y-auto border-r border-border md:flex md:w-[34%] md:max-w-[520px] md:min-w-[340px]",
            view === "map" ? "hidden md:flex" : "flex",
          )}
        >
          <h1 className="sr-only">ForeHome Hong Kong estate explorer</h1>

          {suggestions.length > 0 ? (
            <ul
              aria-label="Search suggestions"
              className="border-b border-border bg-surface text-[13px]"
            >
              {suggestions.map((s) => (
                <li key={`${s.kind}:${s.label}`}>
                  <button
                    type="button"
                    onClick={() => applySuggestion(s)}
                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-secondary"
                  >
                    <span className="min-w-0 truncate">
                      <span className="mr-1.5 rounded border border-border px-1 text-[10px] tracking-wide uppercase">
                        {s.kind}
                      </span>
                      {s.label}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
                      {formatCount(s.count)}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          {mode === "rent" ? (
            <RentNotice onSwitch={() => changeMode("buy")} />
          ) : (
            <>
              <EstateStrip
                manifest={manifest}
                loading={loading}
                totals={totals}
                fromTransactions={fromTransactions}
                scope={
                  districtSlug
                    ? shortDistrict(filters.district)
                    : debouncedQuery.length >= 2
                      ? `“${debouncedQuery}”`
                      : filtersActive
                        ? "Filtered recent sales"
                        : "All Hong Kong estates"
                }
                medianPrice={medianOf(estateList.map((e) => e.medianPrice))}
                medianUnitRate={medianOf(estateList.map((e) => e.medianUnitRate))}
                partialScope={!isNarrowed && filtersActive}
              />

              {error ? (
                <div className="m-3 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm">
                  <p className="flex items-center gap-2 font-semibold">
                    <TriangleAlert className="size-4 text-destructive" /> Could not load estate data
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">{error}</p>
                  <Button size="sm" className="mt-3 h-8" onClick={() => setReloadKey((k) => k + 1)}>
                    Retry
                  </Button>
                </div>
              ) : null}

              {loading ? (
                <p className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden />
                  Loading estates…
                </p>
              ) : null}

              <div className="flex flex-col">
                {!loading && shown.length === 0 && !error ? (
                  <div className="p-3">
                    <EmptyState onReset={reset} />
                  </div>
                ) : (
                  shown.map((e) => (
                    <EstateCard
                      key={e.key}
                      estate={e}
                      selected={selectedEstate?.key === e.key}
                      hovered={hoverKey === e.key}
                      onHover={setHoverKey}
                      onSelect={() => {
                        selectEstate(selectedEstate?.key === e.key ? null : e);
                        setHighlightId(null);
                      }}
                    />
                  ))
                )}

                {shown.length < estateList.length ? (
                  <div className="p-3">
                    <Button
                      variant="outline"
                      className="h-10 w-full border-border text-[13px] hover:border-brand hover:text-brand"
                      onClick={() => setVisible((v) => v + PAGE_SIZE)}
                    >
                      Show more estates · {formatCount(estateList.length - shown.length)} remaining
                    </Button>
                  </div>
                ) : null}
              </div>
            </>
          )}

          <DatasetBadge manifest={manifest} className="mt-auto" />
        </section>

        <section
          aria-label="Map"
          className={cn("relative min-h-0 flex-1", view === "list" ? "hidden md:block" : "block")}
        >
          <MapPanel listings={mapListings} activeId={mapActiveId} onSelect={selectFromMap} />

          {!selectedEstate ? (
            <p className="pointer-events-none absolute inset-x-0 bottom-10 z-[500] px-3 text-center text-[11px] text-muted-foreground">
              <span className="pointer-events-auto inline-block max-w-[92%] rounded-md border border-border bg-card/95 px-2 py-1 shadow-[var(--shadow-card)]">
                Showing {formatCount(mapListings.length)} estate roll-ups — pick an estate to open
                its recorded sale history
              </span>
            </p>
          ) : null}

          {selectedEstate ? (
            <div className="pointer-events-none absolute inset-0 z-[600]">
              {active ? (
                <div className="absolute top-3 right-3 h-[44%] w-[min(340px,calc(100%-1.5rem))]">
                  <DetailCard
                    listing={active}
                    mode={mode}
                    districtSummary={activeDistrict}
                    favorite={false}
                    onToggleFavorite={() => undefined}
                    onClose={() => setActiveId(null)}
                  />
                </div>
              ) : null}
              <div className="absolute inset-x-0 bottom-0 h-[46%] sm:right-auto sm:bottom-3 sm:left-3 sm:h-[40%] sm:w-[min(440px,calc(100%-1.5rem))]">
                <TransactionPanel
                  estate={selectedEstate}
                  transactions={estateTransactions}
                  loading={estateLoading}
                  activeId={activeId}
                  highlightId={highlightId}
                  onSelectTransaction={(id) => setActiveId((prev) => (prev === id ? null : id))}
                  onClose={() => selectEstate(null)}
                />
              </div>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}

function medianOf(values: number[]): number {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

function EstateStrip({
  manifest,
  loading,
  totals,
  scope,
  medianPrice,
  medianUnitRate,
  fromTransactions,
  partialScope,
}: {
  manifest: Manifest | null;
  loading: boolean;
  totals: { estates: number; sales: number };
  scope: string;
  medianPrice: number;
  medianUnitRate: number;
  fromTransactions: boolean;
  partialScope: boolean;
}) {
  return (
    <div className="border-b border-border bg-surface px-3 py-2">
      <p className="flex items-center gap-1.5 text-[11px] tracking-wide text-muted-foreground uppercase">
        <Building2 className="size-3.5 text-brand" aria-hidden />
        {scope}
      </p>
      {loading ? (
        <p className="mt-0.5 text-[12px] text-muted-foreground">Rolling up estates…</p>
      ) : totals.estates === 0 ? (
        <p className="mt-0.5 text-[12px] text-muted-foreground">No matching estates</p>
      ) : (
        <p className="mt-0.5 text-[12px] text-foreground tabular-nums">
          <strong className="font-semibold">{formatCount(totals.estates)}</strong>{" "}
          {totals.estates === 1 ? "estate" : "estates"} ·{" "}
          <strong className="font-semibold">{formatCount(totals.sales)}</strong> recorded sales ·
          median estate {formatPrice(medianPrice)} · {formatUnitRate(medianUnitRate)}
        </p>
      )}
      {!loading && !fromTransactions && manifest ? (
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          Every estate in the dataset. Historical transactions load on demand when you open an
          estate.
        </p>
      ) : null}
      {!loading && partialScope ? (
        <p className="mt-1 text-[11px] leading-snug text-muted-foreground">
          Filters are applied to the most recent 600 recorded sales here — pick a district or search
          to filter the full {manifest ? formatCount(manifest.transactions) : ""} sale records.
        </p>
      ) : null}
    </div>
  );
}

function RentNotice({ onSwitch }: { onSwitch: () => void }) {
  return (
    <div className="m-3 rounded-lg border border-dashed border-border p-5">
      <p className="flex items-center gap-2 text-sm font-semibold">
        <Info className="size-4 text-brand" aria-hidden />
        No rental records in this dataset
      </p>
      <p className="mt-2 text-[13px] leading-relaxed text-muted-foreground">
        ForeHome is built on a cleaned <strong>non-rental</strong> extract: 2020–2023 sale
        transactions only. We deliberately do not manufacture rent listings or present a
        fixed-yield calculation as an observed rent.
      </p>
      <Button size="sm" className="mt-3 h-8 text-[13px]" onClick={onSwitch}>
        Back to recorded sales
      </Button>
    </div>
  );
}

function SegButton({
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
        "flex flex-1 items-center justify-center gap-1.5 rounded px-3 py-1.5 text-[13px] font-medium transition-colors",
        active ? "bg-brand text-brand-foreground" : "text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}

function EmptyState({ onReset }: { onReset: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-6 py-16 text-center">
      <SearchX className="size-7 text-muted-foreground" />
      <div>
        <p className="text-sm font-semibold">No matching estates</p>
        <p className="mt-1 text-xs text-muted-foreground">
          Try widening the price or area range, or clear the filters.
        </p>
      </div>
      <Button size="sm" onClick={onReset} className="h-8 text-[13px]">
        Reset filters
      </Button>
    </div>
  );
}

function DatasetBadge({ manifest, className }: { manifest: Manifest | null; className?: string }) {
  return (
    <div className={cn("border-t border-border bg-surface px-3 py-2.5", className)}>
      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Database className="mt-0.5 size-3.5 shrink-0 text-brand" />
        <span>{manifest ? datasetLine(manifest) : "Loading Hong Kong sale records…"}</span>
      </p>
      {manifest ? (
        <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground/80">
          Estate figures are rolled up from every cleaned non-rental sale between{" "}
          {manifest.dateMin} and {manifest.dateMax}; repeat sales of the same address are kept as
          separate recorded transactions. Price, area, floor and public-housing flag are reliable;
          geocodes are derived — {formatCount(manifest.geo.unmappableRows)} records have no
          validated coordinate and show a “Map location needs review” badge instead of being
          plotted. ForeHome is an independent demo, not affiliated with any property agency; model
          estimates are experimental historical figures.
        </p>
      ) : null}
    </div>
  );
}
