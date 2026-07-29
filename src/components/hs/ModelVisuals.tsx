import { useEffect, useId, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { formatPrice } from "@/lib/property";

/**
 * Editorial visuals for the methodology page. Everything is inline SVG/CSS,
 * driven by the real exported metrics — no chart library, no card grid.
 * Motion is a single restrained data-flow dash that stops under
 * prefers-reduced-motion (see .fh-flow in styles.css).
 */

/* ---------------- 1. pipeline ---------------- */

const STAGES: { kicker: string; title: string; body: string }[] = [
  {
    kicker: "Input",
    title: "Registered sales",
    body: "47,504 cleaned Hong Kong transactions",
  },
  {
    kicker: "Encode",
    title: "Six features",
    body: "Location, log area, floor, tenure, CBD distance",
  },
  {
    kicker: "Fit",
    title: "Three quantile models",
    body: "Gradient boosting at the 5th, 50th and 95th quantile of log price",
  },
  {
    kicker: "Correct",
    title: "Conformal calibration",
    body: "Held-out rows stretch the raw quantiles",
  },
  {
    kicker: "Output",
    title: "Point + 90% range",
    body: "One number, honestly bracketed",
  },
];

export function PipelineDiagram() {
  return (
    <ol className="mt-6 grid gap-0 md:grid-cols-5" aria-label="Model pipeline">
      {STAGES.map((s, i) => (
        <li key={s.title} className="relative flex gap-3 pb-6 md:block md:pr-3 md:pb-0">
          <FlowConnector last={i === STAGES.length - 1} index={i} />
          <div className="relative z-10 min-w-0">
            <span className="font-display inline-flex size-7 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-brand-foreground tabular-nums">
              {i + 1}
            </span>
            <p className="mt-2 text-[10px] font-semibold tracking-[0.14em] text-highlight uppercase">
              {s.kicker}
            </p>
            <p className="mt-0.5 text-[14px] leading-tight font-semibold">{s.title}</p>
            <p className="mt-1 text-[12px] leading-relaxed text-muted-foreground">{s.body}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

function FlowConnector({ last, index }: { last: boolean; index: number }) {
  if (last) return <span className="w-7 shrink-0 md:hidden" aria-hidden />;
  return (
    <>
      {/* mobile: vertical rail */}
      <span className="relative w-7 shrink-0 md:hidden" aria-hidden>
        <svg
          className="absolute top-8 left-1/2 h-[calc(100%-1.5rem)] w-1 -translate-x-1/2 overflow-visible"
          viewBox="0 0 2 100"
          preserveAspectRatio="none"
        >
          <line x1="1" y1="0" x2="1" y2="100" stroke="var(--color-border)" strokeWidth="2" />
          <line
            x1="1"
            y1="0"
            x2="1"
            y2="100"
            stroke="var(--color-brand-soft)"
            strokeWidth="2"
            strokeDasharray="6 14"
            className="fh-flow"
            style={{ animationDelay: `${index * 0.24}s` }}
          />
        </svg>
      </span>
      {/* desktop: horizontal rail */}
      <svg
        className="absolute top-3.5 -right-1 hidden h-1 w-[calc(100%-2.25rem)] md:block"
        style={{ left: "2.25rem" }}
        viewBox="0 0 100 2"
        preserveAspectRatio="none"
        aria-hidden
      >
        <line x1="0" y1="1" x2="100" y2="1" stroke="var(--color-border)" strokeWidth="2" />
        <line
          x1="0"
          y1="1"
          x2="100"
          y2="1"
          stroke="var(--color-brand-soft)"
          strokeWidth="2"
          strokeDasharray="6 14"
          className="fh-flow"
          style={{ animationDelay: `${index * 0.24}s` }}
        />
      </svg>
    </>
  );
}

/* ---------------- 2. uncertainty axis ---------------- */

/**
 * Decorative Hong Kong roofline behind the estimate axis. Purely atmospheric,
 * kept at very low opacity so it never competes with the numbers.
 */
function Roofline() {
  const towers = [
    [0, 26, 7, 30],
    [8, 18, 5, 38],
    [14, 30, 8, 26],
    [23, 12, 6, 44],
    [30, 24, 9, 32],
    [40, 20, 5, 36],
    [46, 32, 10, 24],
    [57, 15, 6, 41],
    [64, 27, 8, 29],
    [73, 21, 5, 35],
    [79, 30, 9, 26],
    [89, 17, 6, 39],
    [96, 28, 6, 28],
  ];
  return (
    <svg
      viewBox="0 0 102 56"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] w-full"
      aria-hidden="true"
      focusable="false"
    >
      <g fill="var(--color-brand)" opacity="0.055">
        {towers.map(([x, y, w, h]) => (
          <g key={`${x}-${y}`}>
            {/* pitched roof cap over a plain block */}
            <path d={`M${x} ${y + 3} L${x + w / 2} ${y - 2} L${x + w} ${y + 3} Z`} />
            <rect x={x} y={y + 3} width={w} height={h} />
          </g>
        ))}
      </g>
    </svg>
  );
}

interface AxisLabelSpec {
  key: string;
  caption: string;
  value: string;
  x: number;
  tone: "muted" | "point";
}

export function UncertaintyAxis({
  low,
  point,
  high,
}: {
  low: number;
  point: number;
  high: number;
}) {
  const capId = useId();
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(720);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth || 720));
    ro.observe(el);
    setWidth(el.clientWidth || 720);
    return () => ro.disconnect();
  }, []);

  const span = Math.max(high - low, 1);
  const pad = span * 0.42;
  const min = low - pad;
  const max = high + pad;
  const pos = (v: number) => ((v - min) / (max - min)) * 100;

  const lowX = pos(low);
  const pointX = pos(point);
  const highX = pos(high);
  const spreadPct = (high - low) / point;

  const labels: AxisLabelSpec[] = [
    { key: "low", caption: "Lower end", value: formatPrice(low), x: lowX, tone: "muted" },
    { key: "point", caption: "Most likely", value: formatPrice(point), x: pointX, tone: "point" },
    { key: "high", caption: "Upper end", value: formatPrice(high), x: highX, tone: "muted" },
  ];

  /* Collision detection in real pixels: when the three numbers cannot sit on
     one line, the outer two drop to a second row with short leader lines. */
  const px = (l: AxisLabelSpec) => (l.x / 100) * width;
  const labelWidth = (l: AxisLabelSpec) => Math.max(l.caption.length, l.value.length) * 7.4 + 10;
  const collides = (a: AxisLabelSpec, b: AxisLabelSpec) =>
    Math.abs(px(a) - px(b)) < (labelWidth(a) + labelWidth(b)) / 2 + 8;
  const staggered =
    collides(labels[0], labels[1]) ||
    collides(labels[1], labels[2]) ||
    collides(labels[0], labels[2]);

  return (
    <figure className="mt-4" aria-labelledby={`${capId}-cap`}>
      {/* Mobile: a stacked summary rather than three numbers crushed onto an axis */}
      <dl className="grid grid-cols-3 gap-2 sm:hidden">
        {labels.map((l) => (
          <div key={l.key} className="rounded-md border border-border bg-card px-2 py-2">
            <dt
              className={cn(
                "text-[10px] font-semibold tracking-[0.1em] uppercase",
                l.tone === "point" ? "text-highlight" : "text-muted-foreground",
              )}
            >
              {l.caption}
            </dt>
            <dd
              className={cn(
                "mt-0.5 text-[13px] leading-tight font-semibold tabular-nums",
                l.tone === "point" ? "text-highlight" : "text-foreground",
              )}
            >
              {l.value}
            </dd>
          </div>
        ))}
      </dl>

      <div
        ref={wrapRef}
        className={cn("relative hidden w-full sm:block", staggered ? "h-[132px]" : "h-[104px]")}
      >
        <Roofline />
        <svg
          viewBox="0 0 100 34"
          preserveAspectRatio="none"
          className="absolute inset-x-0 top-6 h-[46px] w-full"
          role="img"
          aria-label={`Likely price range from ${formatPrice(low)} to ${formatPrice(
            high,
          )}, most likely ${formatPrice(point)}`}
        >
          <line x1="0" y1="20" x2="100" y2="20" stroke="var(--color-border)" strokeWidth="0.6" />
          <rect
            x={lowX}
            y="12"
            width={Math.max(highX - lowX, 0.4)}
            height="16"
            rx="1.2"
            fill="var(--color-brand-soft)"
            className="transition-[x,width] duration-300 ease-out"
          />
          <line
            x1={lowX}
            y1="8"
            x2={lowX}
            y2="32"
            stroke="var(--color-brand)"
            strokeWidth="0.7"
            className="transition-[x1,x2] duration-300 ease-out"
          />
          <line
            x1={highX}
            y1="8"
            x2={highX}
            y2="32"
            stroke="var(--color-brand)"
            strokeWidth="0.7"
            className="transition-[x1,x2] duration-300 ease-out"
          />
          <line
            x1={pointX}
            y1="2"
            x2={pointX}
            y2="34"
            stroke="var(--color-highlight)"
            strokeWidth="1.1"
            className="transition-[x1,x2] duration-300 ease-out"
          />
        </svg>

        {labels.map((l) => {
          const below = staggered && l.key !== "point";
          return (
            <AxisLabel
              key={l.key}
              x={l.x}
              below={below}
              tone={l.tone}
              caption={l.caption}
              align={l.key === "low" ? "start" : l.key === "high" ? "end" : "center"}
            >
              {l.value}
            </AxisLabel>
          );
        })}
      </div>

      <figcaption id={`${capId}-cap`} className="mt-2 max-w-prose text-[12px] text-muted-foreground">
        <span className="block sm:inline">
          This is one estimate with an uncertainty range around it — not three separate quotes. The
          true price is most likely near the middle and very likely somewhere between the two ends.
        </span>{" "}
        <span aria-live="polite" className="mt-1 block">
          The range spans {formatPrice(high - low)}, about{" "}
          <strong className="font-semibold text-foreground tabular-nums">
            ±{((spreadPct / 2) * 100).toFixed(1)}%
          </strong>{" "}
          around the middle figure.
        </span>
      </figcaption>
    </figure>
  );
}

function AxisLabel({
  x,
  align,
  tone,
  caption,
  below,
  children,
}: {
  x: number;
  align: "start" | "center" | "end";
  tone: "muted" | "point";
  caption: string;
  below: boolean;
  children: React.ReactNode;
}) {
  const translate =
    align === "start" ? "translateX(-8%)" : align === "end" ? "translateX(-92%)" : "translateX(-50%)";
  return (
    <div
      className={cn(
        "absolute transition-[left,top] duration-300 ease-out",
        below ? "top-[86px]" : "top-0",
      )}
      style={{ left: `${x}%`, transform: translate }}
    >
      {below ? (
        // short leader line back up to the axis
        <span
          className="absolute -top-4 block h-4 w-px bg-border"
          style={{ left: align === "start" ? "8%" : align === "end" ? "92%" : "50%" }}
          aria-hidden
        />
      ) : null}
      <p
        className={cn(
          "text-[10px] font-semibold tracking-[0.12em] uppercase",
          tone === "point" ? "text-highlight" : "text-muted-foreground",
        )}
      >
        {caption}
      </p>
      <p
        className={cn(
          "text-[13px] leading-tight font-semibold tabular-nums",
          tone === "point" ? "text-highlight" : "text-foreground",
        )}
      >
        {children}
      </p>
    </div>
  );
}


/* ---------------- 3. calibration units ---------------- */

export function CalibrationUnits({ coverage }: { coverage: number }) {
  const covered = Math.round(coverage * 100);
  const units = Array.from({ length: 100 }, (_, i) => i < covered);
  return (
    <figure className="mt-4 max-w-md">
      <div
        className="grid grid-cols-10 gap-1"
        role="img"
        aria-label={`${covered} of 100 held-out sales fell inside the published range`}
      >
        {units.map((inside, i) => (
          <span
            key={i}
            className={cn(
              "aspect-square rounded-[2px]",
              inside ? "bg-brand" : "border border-caution/60 bg-transparent",
            )}
          />
        ))}
      </div>
      <figcaption className="mt-3 text-[13px] leading-relaxed text-muted-foreground">
        <strong className="text-foreground tabular-nums">
          {(coverage * 100).toFixed(2)}% coverage
        </strong>{" "}
        — on unseen, later transactions roughly {covered} of every 100 true sale prices landed
        inside the published low–high range. The {100 - covered} outlined squares are the misses
        the 90% promise budgets for.
      </figcaption>
    </figure>
  );
}

/* ---------------- 4. conceptual feature roles ---------------- */

const ROLES: { name: string; role: string; weight: number }[] = [
  { name: "Latitude", role: "Micro-location, north–south", weight: 0.9 },
  { name: "Longitude", role: "Micro-location, harbour vs inland", weight: 0.9 },
  { name: "Log saleable area", role: "Size, proportional response", weight: 1 },
  { name: "Floor", role: "Height, view and quiet premium", weight: 0.55 },
  { name: "Public-housing flag", role: "Market segment switch", weight: 0.45 },
  { name: "Distance to Central", role: "Commute value proxy", weight: 0.65 },
];

export function FeatureRoles() {
  return (
    <div className="mt-4">
      <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
        {ROLES.map((f) => (
          <li key={f.name} className="border-t border-border pt-2.5">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-[13px] font-semibold">{f.name}</p>
              <p className="text-[11px] text-muted-foreground">{f.role}</p>
            </div>
            <svg viewBox="0 0 100 3" preserveAspectRatio="none" className="mt-1.5 h-1 w-full" aria-hidden>
              <rect x="0" y="0" width="100" height="3" rx="1.5" fill="var(--color-secondary)" />
              <rect
                x="0"
                y="0"
                width={f.weight * 100}
                height="3"
                rx="1.5"
                fill="var(--color-brand)"
              />
            </svg>
          </li>
        ))}
      </ul>
      <p className="mt-4 max-w-prose rounded-md border border-caution/40 bg-card p-3 text-[12px] leading-relaxed text-muted-foreground">
        <strong className="text-foreground">These bars show conceptual roles, not measured
        feature importance.</strong>{" "}
        They describe what each input is meant to capture in the model's design. No permutation
        importance or SHAP attribution is published for this export, so nothing here should be read
        as a quantified contribution to the prediction.
      </p>
    </div>
  );
}

/* ---------------- 5. training / calibration timeline ---------------- */

export function TrainingTimeline({
  dateMin,
  dateMax,
  trainingRows,
  calibrationRows,
}: {
  dateMin: string;
  dateMax: string;
  trainingRows: number;
  calibrationRows: number;
}) {
  const total = trainingRows + calibrationRows;
  const trainPct = (trainingRows / total) * 100;
  const splitDate = new Date(
    new Date(`${dateMin}T00:00:00Z`).getTime() +
      (new Date(`${dateMax}T00:00:00Z`).getTime() - new Date(`${dateMin}T00:00:00Z`).getTime()) *
        (trainingRows / total),
  )
    .toISOString()
    .slice(0, 10);

  return (
    <figure className="mt-4">
      <svg
        viewBox="0 0 100 12"
        preserveAspectRatio="none"
        className="h-9 w-full"
        role="img"
        aria-label={`Time-ordered split: training from ${dateMin} to about ${splitDate}, held-out calibration from about ${splitDate} to ${dateMax}`}
      >
        <rect x="0" y="2" width={trainPct} height="8" rx="1" fill="var(--color-brand)" />
        <rect
          x={trainPct}
          y="2"
          width={100 - trainPct}
          height="8"
          rx="1"
          fill="var(--color-highlight)"
        />
        <line
          x1={trainPct}
          y1="0"
          x2={trainPct}
          y2="12"
          stroke="var(--color-background)"
          strokeWidth="0.6"
        />
      </svg>
      <div className="mt-1 flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{dateMin}</span>
        <span>{splitDate}</span>
        <span>{dateMax}</span>
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[12px]">
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-brand" aria-hidden />
          Training · {trainingRows.toLocaleString("en-US")} earlier sales
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-[2px] bg-highlight" aria-hidden />
          Held-out calibration · {calibrationRows.toLocaleString("en-US")} latest sales
        </span>
      </figcaption>
      <p className="mt-2 max-w-prose text-[12px] leading-relaxed text-muted-foreground">
        The split is chronological, so calibration always happens on transactions the model has
        never seen and that occurred after everything it learned from.
      </p>
    </figure>
  );
}

/* ---------------- 6. plain-language story steps ---------------- */

const STORY: { title: string; body: string; visual: "describe" | "compare" | "range" | "decide" }[] =
  [
    {
      title: "You describe the home",
      body: "Where it is, how big it is and which floor it sits on.",
      visual: "describe",
    },
    {
      title: "We compare the things that usually move prices",
      body: "Past Hong Kong sales with a similar location, size and height.",
      visual: "compare",
    },
    {
      title: "The model gives a likely price range",
      body: "One middle figure, plus a lower and upper end around it.",
      visual: "range",
    },
    {
      title: "You decide with context",
      body: "Use it to sanity-check an asking price — then get a professional valuation.",
      visual: "decide",
    },
  ];

export function StorySteps() {
  return (
    <ol className="mt-6 grid gap-8 sm:grid-cols-2 lg:grid-cols-4" aria-label="How the estimate works">
      {STORY.map((s, i) => (
        <li key={s.title}>
          <span className="font-display inline-flex size-7 items-center justify-center rounded-full bg-brand text-[12px] font-semibold text-brand-foreground tabular-nums">
            {i + 1}
          </span>
          <StepVisual kind={s.visual} />
          <p className="mt-3 text-[15px] leading-snug font-semibold">{s.title}</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{s.body}</p>
        </li>
      ))}
    </ol>
  );
}

function StepVisual({ kind }: { kind: "describe" | "compare" | "range" | "decide" }) {
  const common = "mt-4 h-20 w-full";
  if (kind === "describe") {
    return (
      <svg viewBox="0 0 100 44" className={common} aria-hidden focusable="false">
        <path d="M18 22 L30 12 L42 22 V38 H18 Z" fill="var(--color-brand)" />
        <rect x="26" y="28" width="8" height="10" fill="var(--color-brand-foreground)" />
        <rect x="52" y="14" width="34" height="4" rx="2" fill="var(--color-secondary)" />
        <rect x="52" y="23" width="26" height="4" rx="2" fill="var(--color-secondary)" />
        <rect x="52" y="32" width="18" height="4" rx="2" fill="var(--color-secondary)" />
      </svg>
    );
  }
  if (kind === "compare") {
    return (
      <svg viewBox="0 0 100 44" className={common} aria-hidden focusable="false">
        {[10, 24, 38, 52, 66, 80].map((x, i) => (
          <rect
            key={x}
            x={x}
            y={38 - [14, 22, 10, 26, 18, 30][i]}
            width="10"
            height={[14, 22, 10, 26, 18, 30][i]}
            rx="1.5"
            fill={i === 3 ? "var(--color-highlight)" : "var(--color-brand-soft)"}
          />
        ))}
        <line x1="4" y1="38" x2="96" y2="38" stroke="var(--color-border)" strokeWidth="1" />
      </svg>
    );
  }
  if (kind === "range") {
    return (
      <svg viewBox="0 0 100 44" className={common} aria-hidden focusable="false">
        <line x1="8" y1="24" x2="92" y2="24" stroke="var(--color-border)" strokeWidth="1" />
        <rect x="26" y="17" width="48" height="14" rx="2" fill="var(--color-brand-soft)" />
        <line x1="26" y1="12" x2="26" y2="36" stroke="var(--color-brand)" strokeWidth="1.6" />
        <line x1="74" y1="12" x2="74" y2="36" stroke="var(--color-brand)" strokeWidth="1.6" />
        <line x1="50" y1="8" x2="50" y2="40" stroke="var(--color-highlight)" strokeWidth="2.4" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 100 44" className={common} aria-hidden focusable="false">
      <circle cx="30" cy="22" r="13" fill="none" stroke="var(--color-brand)" strokeWidth="2.4" />
      <path
        d="M24 22 L28.5 27 L37 17"
        fill="none"
        stroke="var(--color-highlight)"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="54" y="14" width="34" height="4" rx="2" fill="var(--color-secondary)" />
      <rect x="54" y="23" width="34" height="4" rx="2" fill="var(--color-secondary)" />
      <rect x="54" y="32" width="22" height="4" rx="2" fill="var(--color-secondary)" />
    </svg>
  );
}

/* ---------------- 7. push / pull contributions ---------------- */

export interface Contribution {
  label: string;
  /** HK$ change measured by moving this one input away from a plain baseline. */
  delta: number;
}

export function ContributionRows({ rows }: { rows: Contribution[] }) {
  const scale = Math.max(...rows.map((r) => Math.abs(r.delta)), 1);
  return (
    <ul className="mt-4 space-y-3">
      {rows.map((r) => {
        const pct = (Math.abs(r.delta) / scale) * 48;
        const up = r.delta >= 0;
        return (
          <li key={r.label} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1">
            <p className="text-[13px] leading-snug">{r.label}</p>
            <p
              className={cn(
                "text-[13px] font-semibold tabular-nums",
                up ? "text-brand" : "text-highlight",
              )}
            >
              {up ? "+" : "−"}
              {formatPrice(Math.abs(r.delta))}
            </p>
            <div className="col-span-2 relative h-2.5" aria-hidden>
              <span className="absolute inset-y-0 left-1/2 w-px bg-border" />
              <span
                className={cn("absolute inset-y-0 rounded-sm", up ? "bg-brand" : "bg-highlight")}
                style={
                  up
                    ? { left: "50%", width: `${pct}%` }
                    : { right: "50%", width: `${pct}%` }
                }
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

