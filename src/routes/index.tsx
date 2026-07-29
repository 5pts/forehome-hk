import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { ChevronRight, Compass, Info, Layers, Ruler, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatPrice, meta } from "@/lib/property";
import estatePhotoCatalog from "@/data/estate_photos.json";
import type { ListingImage } from "@/lib/property";
import { estimate, estates, model, nearestEstate, type EstateAnchor } from "@/lib/model";
import { loadEstates } from "@/lib/dataset";
import type { EstateSummary } from "@/lib/property";
import { ForeHomeMark } from "@/components/hs/ForeHomeMark";
import {
  CalibrationUnits,
  FeatureRoles,
  PipelineDiagram,
  StorySteps,
  TrainingTimeline,
  UncertaintyAxis,
} from "@/components/hs/ModelVisuals";


const TITLE = "What is this Hong Kong home likely worth? — ForeHome estimates explained";
const DESCRIPTION =
  "A plain-language guide to how ForeHome estimates Hong Kong flat prices, with an interactive worked example, an honest price range and what the model can and cannot see.";

interface ModelSearch {
  estate?: string;
  lat?: number;
  lng?: number;
  area?: number;
  floor?: number;
  public?: boolean;
}

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): ModelSearch => ({
    estate: typeof search.estate === "string" ? search.estate : undefined,
    lat: search.lat != null ? Number(search.lat) : undefined,
    lng: search.lng != null ? Number(search.lng) : undefined,
    area: search.area != null ? Number(search.area) : undefined,
    floor: search.floor != null ? Number(search.floor) : undefined,
    public: search.public != null ? search.public === true || search.public === "true" : undefined,
  }),
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "article" },
      { property: "og:url", content: "https://forehome-hk-ai.lovable.app/" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [{ rel: "canonical", href: "https://forehome-hk-ai.lovable.app/" }],
  }),
  component: ModelPage,
});

const HERO = (() => {
  const entries = Object.values(
    (estatePhotoCatalog as { estates: Record<string, { estate: string; image: ListingImage }> })
      .estates,
  );
  return entries[0];
})();


const FEATURE_COPY: { name: string; body: string }[] = [
  {
    name: "Latitude",
    body: "North–south position. Together with longitude it lets the trees learn micro-locations rather than blunt district averages.",
  },
  {
    name: "Longitude",
    body: "East–west position, which separates harbourfront stock from inland estates within the same district.",
  },
  {
    name: "Log saleable area",
    body: "Area enters on a log scale so that price responds proportionally rather than linearly across 250–1,600 ft² flats.",
  },
  {
    name: "Floor",
    body: "Level within the block, capturing the view and quiet premium that Hong Kong buyers pay for height.",
  },
  {
    name: "Public-housing flag",
    body: "Subsidised-sale stock trades on a different curve; the flag keeps that market from distorting private estimates.",
  },
  {
    name: "Distance to Central CBD",
    body: "Straight-line kilometres to Central (22.2819, 114.1585), a compact proxy for commute value.",
  },
];

function ModelPage() {
  const search = Route.useSearch();

  const initialAnchor = useMemo<EstateAnchor>(
    () =>
      search.lat != null && search.lng != null
        ? nearestEstate(search.lat, search.lng)
        : (estates.find((e) => e.estate === "Aberdeen Centre") ?? estates[0]),
    [search.lat, search.lng],
  );

  const [anchor, setAnchor] = useState<EstateAnchor>(initialAnchor);
  const [place, setPlace] = useState<string>(search.estate ?? initialAnchor.estate);
  const [query, setQuery] = useState("");
  const [vocab, setVocab] = useState<EstateSummary[] | null>(null);

  // Full 3,886-estate vocabulary, loaded lazily; each estate maps to its
  // nearest exported model anchor so estimates stay inside the notebook grid.
  useEffect(() => {
    let alive = true;
    loadEstates()
      .then((v) => alive && setVocab(v))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  const [area, setArea] = useState(search.area ?? 500);
  const [floor, setFloor] = useState(search.floor ?? 15);
  const [publicHousing, setPublicHousing] = useState<boolean>(search.public ?? false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (vocab) {
      return vocab
        .filter((e) => !e.needsReview && e.name.toLowerCase().includes(q))
        .slice(0, 8)
        .map((e) => ({ name: e.name, anchor: nearestEstate(e.lat, e.lng) }));
    }
    return estates
      .filter((e) => e.estate.toLowerCase().includes(q))
      .slice(0, 8)
      .map((e) => ({ name: e.estate, anchor: e }));
  }, [query, vocab]);

  const result = useMemo(
    () => estimate(anchor, area, floor, publicHousing),
    [anchor, area, floor, publicHousing],
  );

  const m = model.metrics;
  const outOfTen = Math.round(m.calibrationCoverage * 10);


  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="sticky top-0 z-30 bg-card">
        <div className="h-1 w-full bg-brand" />
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <Link to="/" className="flex items-center gap-2" aria-label="ForeHome home">
            <ForeHomeMark className="size-8" title="ForeHome mark" />
            <span className="font-display text-[19px] leading-none font-semibold text-brand">
              ForeHome
            </span>
          </Link>
          <Link
            to="/search"
            search={{ mode: "buy" as const }}
            className="ml-auto inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-1.5 text-[13px] font-semibold text-brand-foreground transition-opacity hover:opacity-90"
          >
            <Search className="size-3.5" aria-hidden /> Open map search
          </Link>
        </div>
      </header>

      <main className="fh-enter mx-auto w-full max-w-4xl px-4 pb-20">
        {/* 1 — the answer first */}
        <section className="grid gap-8 py-12 md:grid-cols-[1.1fr_0.9fr] md:items-start">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-highlight uppercase">
              ForeHome estimate
            </p>
            <h1 className="font-display mt-2 text-3xl leading-tight font-semibold text-brand sm:text-[2.6rem]">
              What is this home likely worth?
            </h1>
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-muted-foreground">
              Hong Kong Estate Housing Price Prediction System — a plain-language,
              interactive guide to how ForeHome estimates flat prices across{" "}
              {m.trainingRows.toLocaleString("en-US")} registered sales.
            </p>

            <div className="mt-6 rounded-lg border border-highlight/40 bg-card p-5">
              <p className="text-[12px] text-muted-foreground">
                Worked sample · {place} · {area.toLocaleString("en-US")} ft² ·{" "}
                {floor}/F · {publicHousing ? "subsidised sale" : "private"}
              </p>
              <p className="font-display mt-1 text-4xl leading-none font-bold text-highlight tabular-nums">
                {formatPrice(result.pricePoint)}
              </p>
              <p className="mt-2 text-[14px] text-muted-foreground">
                Likely somewhere between{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {formatPrice(result.priceLow)}
                </strong>{" "}
                and{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {formatPrice(result.priceHigh)}
                </strong>
                .
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href="#try"
                  className="inline-flex items-center gap-1.5 rounded-md bg-brand px-3 py-2 text-[13px] font-semibold text-brand-foreground transition-opacity hover:opacity-90"
                >
                  Try it on your own home
                </a>
                <Link
                  to="/search"
                  search={{ mode: "buy" as const }}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-2 text-[13px] font-semibold text-foreground transition-colors hover:bg-secondary"
                >
                  <Search className="size-3.5" aria-hidden /> Explore on the map
                </Link>
              </div>
            </div>

            <p className="mt-5 max-w-prose text-[15px] leading-relaxed text-muted-foreground">
              ForeHome compares the home with patterns learned from past Hong Kong listings. It is a
              guide, not a valuation report.
            </p>
          </div>

          <figure className="overflow-hidden rounded-lg border border-border">
            <img
              src={HERO.image.url}
              alt={`Hong Kong residential buildings at ${HERO.estate}`}
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full object-cover"
            />
            <figcaption className="border-t border-border bg-card px-3 py-2 text-[10px] text-muted-foreground">
              Photo:{" "}
              <a
                className="underline underline-offset-2"
                href={HERO.image.pageUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {HERO.image.title.replace(/\.(jpg|jpeg|png)$/i, "")}
              </a>{" "}
              by {HERO.image.author} ·{" "}
              <a
                className="underline underline-offset-2"
                href={HERO.image.licenseUrl}
                target="_blank"
                rel="noreferrer noopener"
              >
                {HERO.image.license}
              </a>{" "}
              via {HERO.image.source}
            </figcaption>
          </figure>
        </section>

        {/* 2 — the four-step story */}
        <section aria-labelledby="story-heading" className="border-t border-border py-12">
          <h2 id="story-heading" className="font-display text-2xl font-semibold text-brand">
            How the estimate is made
          </h2>
          <p className="mt-1 max-w-prose text-[14px] text-muted-foreground">
            Four steps, no jargon.
          </p>
          <StorySteps />
        </section>

        {/* 3 — interactive worked example */}
        <section aria-labelledby="try-heading" id="try" className="border-t border-border py-12">
          <h2 id="try-heading" className="font-display text-2xl font-semibold text-brand">
            Try it on a home
          </h2>
          <p className="mt-1 max-w-prose text-[14px] text-muted-foreground">
            Change any control and the estimate moves straight away. These are the only three things
            the model can actually see, plus whether the flat is subsidised.
          </p>

          <div className="mt-6 grid gap-8 md:grid-cols-[1fr_320px]">
            <div className="space-y-6">
              <div>
                <label
                  htmlFor="estate-search"
                  className="text-[12px] font-semibold tracking-wide uppercase"
                >
                  Where is it?
                </label>
                <div className="relative mt-1.5">
                  <Search
                    className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                    aria-hidden
                  />
                  <Input
                    id="estate-search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={
                      vocab
                        ? `Search any of ${vocab.length.toLocaleString("en-US")} estates`
                        : "Search an estate or building name"
                    }
                    autoComplete="off"
                    className="h-10 bg-card pl-9"
                  />
                </div>
                {matches.length > 0 ? (
                  <ul className="mt-2 divide-y divide-border rounded-md border border-border bg-card">
                    {matches.map((e) => (
                      <li key={e.name}>
                        <button
                          type="button"
                          onClick={() => {
                            setAnchor(e.anchor);
                            setPlace(e.name);
                            setQuery("");
                          }}
                          className="w-full px-3 py-2 text-left text-[13px] transition-colors hover:bg-secondary"
                        >
                          {e.name}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="mt-2 text-[13px]">
                  <span className="text-muted-foreground">Using: </span>
                  <strong className="font-semibold">{place}</strong>
                  {place !== anchor.estate ? (
                    <span className="text-muted-foreground">
                      {" "}
                      · priced at the nearest model anchor, {anchor.estate}
                    </span>
                  ) : null}
                </p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <NumberField
                  id="calc-area"
                  label="How big is it? (ft²)"
                  icon={<Ruler className="size-3.5" aria-hidden />}
                  value={area}
                  min={250}
                  max={1600}
                  step={10}
                  onChange={setArea}
                />
                <NumberField
                  id="calc-floor"
                  label="Which floor?"
                  icon={<Layers className="size-3.5" aria-hidden />}
                  value={floor}
                  min={1}
                  max={70}
                  step={1}
                  onChange={setFloor}
                />
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={publicHousing}
                  onClick={() => setPublicHousing((v: boolean) => !v)}
                  className={cn(
                    "relative h-6 w-11 rounded-full border border-border transition-colors",
                    publicHousing ? "bg-brand" : "bg-secondary",
                  )}
                >
                  <span
                    className={cn(
                      "absolute top-0.5 size-4 rounded-full bg-card transition-all",
                      publicHousing ? "left-[22px]" : "left-0.5",
                    )}
                  />
                  <span className="sr-only">Subsidised (public) housing</span>
                </button>
                <span className="text-[13px]">
                  Subsidised (public) housing{" "}
                  <span className="text-muted-foreground">
                    ({publicHousing ? "yes" : "no — private flat"})
                  </span>
                </span>
              </div>

              <div className="rounded-md border border-caution/40 bg-card p-3 text-[12px] leading-relaxed text-muted-foreground">
                <strong className="text-foreground">Not available in this model:</strong> building
                age, condition or renovation quality, orientation and view, lease terms, and club
                facilities. The published notebook does not include them as inputs, so ForeHome
                cannot price them — and does not pretend to.
              </div>
            </div>

            <output
              aria-live="polite"
              className="fh-enter block h-fit rounded-lg border border-highlight/40 bg-card p-4"
              key={`${place}-${area}-${floor}-${publicHousing}`}
            >
              <p className="text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                Most likely price
              </p>
              <p
                data-testid="calc-point"
                className="mt-1 text-3xl leading-none font-bold text-highlight tabular-nums"
              >
                {formatPrice(result.pricePoint)}
              </p>
              <dl className="mt-4 space-y-2 text-[13px]">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Lower end</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {formatPrice(result.priceLow)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Upper end</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {formatPrice(result.priceHigh)}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Expected annual change</dt>
                  <dd className="text-right font-medium tabular-nums">
                    {result.expectedAnnualChangePct >= 0 ? "+" : ""}
                    {result.expectedAnnualChangePct.toFixed(1)}%
                  </dd>
                </div>
              </dl>
            </output>
          </div>

          <div className="mt-10 border-t border-border pt-8">
            <h3 className="font-display text-lg font-semibold">The range, at a glance</h3>
            <UncertaintyAxis
              low={result.priceLow}
              point={result.pricePoint}
              high={result.priceHigh}
            />
          </div>

        </section>

        {/* 4 — accuracy in human words */}
        <section aria-labelledby="acc-heading" className="border-t border-border py-12">
          <h2 id="acc-heading" className="font-display text-2xl font-semibold text-brand">
            How accurate is our model?
          </h2>
          <p className="mt-3 max-w-prose text-[16px] leading-relaxed">
            In testing, about{" "}
            <strong className="font-semibold text-brand tabular-nums">{outOfTen} out of 10</strong>{" "}
            similar homes landed inside this range.
          </p>

          <CalibrationUnits coverage={m.calibrationCoverage} />
          <p className="mt-5 flex max-w-prose gap-2 rounded-md border border-caution/40 bg-card p-3 text-[13px] leading-relaxed">
            <Info className="mt-0.5 size-4 shrink-0 text-caution" aria-hidden />
            <span>
              <strong>Use it as a starting point.</strong> {model.disclaimer} Commission a licensed
              surveyor before you transact.
            </span>
          </p>
        </section>

        {/* 5 — technical appendix */}
        <section className="border-t border-border py-12">
          <details className="group rounded-lg border border-border bg-card p-4 open:pb-6">
            <summary className="cursor-pointer list-none text-[15px] font-semibold text-brand marker:hidden">
              <span className="inline-flex items-center gap-2">
                <ChevronRight
                  className="size-4 transition-transform group-open:rotate-90"
                  aria-hidden
                />
                For technical readers
              </span>
            </summary>

            <div className="mt-5 space-y-8">
              <div>
                <h3 className="font-display text-lg font-semibold">Algorithm</h3>
                <p className="mt-1 max-w-prose text-[14px] leading-relaxed text-muted-foreground">
                  {model.algorithm}, fitted at the 5th, 50th and 95th quantile of log price, then
                  conformalised on a held-out slice. {model.implementationNote}
                </p>
                <PipelineDiagram />
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold">Train / test process</h3>
                <TrainingTimeline
                  dateMin={m.dateMin}
                  dateMax={m.dateMax}
                  trainingRows={m.trainingRows}
                  calibrationRows={m.calibrationRows}
                />
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold">The six features</h3>
                <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                  {FEATURE_COPY.map((f, i) => (
                    <div key={f.name} className="border-t border-border pt-3">
                      <dt className="flex items-baseline gap-2 text-[14px] font-semibold">
                        <span className="text-[11px] text-highlight tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        {f.name}
                      </dt>
                      <dd className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
                        {f.body}
                      </dd>
                    </div>
                  ))}
                </dl>
                <FeatureRoles />
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold">Metrics</h3>
                <dl className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-3">
                  <Metric
                    label="Usable sales"
                    value={model.trainingUsableRows.toLocaleString("en-US")}
                  />
                  <Metric label="Training rows" value={m.trainingRows.toLocaleString("en-US")} />
                  <Metric
                    label="Calibration rows"
                    value={m.calibrationRows.toLocaleString("en-US")}
                  />
                  <Metric
                    label="Interval coverage"
                    value={`${(m.calibrationCoverage * 100).toFixed(2)}%`}
                  />
                  <Metric
                    label="Median abs. % error"
                    value={`${(m.medianAbsolutePercentageError * 100).toFixed(2)}%`}
                  />
                  <Metric label="Data period" value={`${m.dateMin} → ${m.dateMax}`} />
                </dl>
              </div>

              <div>
                <h3 className="font-display text-lg font-semibold">Limitations</h3>
                <ul className="mt-3 max-w-prose list-disc space-y-2 pl-5 text-[14px] leading-relaxed text-muted-foreground">
                  <li>
                    Prices reflect the {m.dateMin.slice(0, 4)}–{m.dateMax.slice(0, 4)} Hong Kong
                    market. Training data spans {m.dateMin} to {m.dateMax}, so figures are in that
                    period&rsquo;s money and no post-cutoff market movement is modelled.
                  </li>
                  <li>
                    No interior condition, renovation, orientation, lease term, club facilities or
                    block-specific defects are observed.
                  </li>
                  <li>
                    Custom estimates interpolate an exported grid at estate anchors, so results are
                    smoothed relative to a live model call.
                  </li>
                  <li>
                    Some coordinates fall back to district level when the Address Lookup Service
                    found no exact match, which widens local error.
                  </li>
                  <li>
                    <strong className="text-foreground">Indicative rent is a demo inference.</strong>{" "}
                    The dataset contains sale transactions only, so Rent mode converts each
                    listing&rsquo;s model value (or recorded sale price) into a monthly figure using
                    a fixed gross annual yield assumption of 2.6% on Hong Kong Island, 2.9% in
                    Kowloon and 3.2% in the New Territories, plus 0.4 percentage points for public
                    housing. Monthly rent = anchor × yield ÷ 12, rounded to HK$100.
                  </li>
                </ul>
                <p className="mt-4 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                  <Compass className="size-3.5" aria-hidden />
                  Source notebook {model.sourceNotebook} · dataset {meta.source}
                </p>
              </div>
            </div>
          </details>
        </section>
      </main>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-t border-border pt-3">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd className="font-display mt-0.5 text-xl font-semibold tabular-nums">{value}</dd>
    </div>
  );
}

function NumberField({
  id,
  label,
  icon,
  value,
  min,
  max,
  step,
  onChange,
}: {
  id: string;
  label: string;
  icon: React.ReactNode;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide uppercase"
      >
        {icon}
        {label}
      </label>
      <Input
        id={id}
        type="number"
        inputMode="numeric"
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="mt-1.5 h-10 bg-card tabular-nums"
      />
      <input
        type="range"
        aria-label={`${label} slider`}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2 w-full accent-[var(--color-brand)]"
      />
    </div>
  );
}

