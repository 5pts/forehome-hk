import { cn } from "@/lib/utils";

/**
 * ForeHome brand mark — an original geometric symbol that fuses three ideas
 * into one silhouette:
 *   • a pitched house roof across the top,
 *   • a location pin tapering to a point at the bottom,
 *   • a capital F carved out of the body as negative space.
 *
 * Drawn on a 32×32 grid with heavy strokes so it still reads at 16px.
 */

export const MARK_BODY_PATH =
  "M16 1.6 L30.1 12.9 C30.9 13.5 30.5 14.8 29.5 14.8 H28.2 V19.1 C28.2 23.4 23.1 26.4 16 31.2 C8.9 26.4 3.8 23.4 3.8 19.1 V14.8 H2.5 C1.5 14.8 1.1 13.5 1.9 12.9 Z";

/** Negative-space capital F carved from the body. */
export const MARK_COUNTER_PATHS = [
  "M12.1 9.4 H21.4 V13.1 H15.9 V16.1 H20.4 V19.7 H15.9 V25.6 H12.1 Z",
];

export function ForeHomeMark({
  className,
  reversed = false,
  title,
}: {
  className?: string;
  /** Ivory symbol on transparent/forest surfaces instead of forest on ivory. */
  reversed?: boolean;
  title?: string;
}) {
  const body = reversed ? "var(--color-brand-foreground)" : "var(--color-brand)";
  const counter = reversed ? "var(--color-brand)" : "var(--color-brand-foreground)";

  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("shrink-0", className)}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      <path d={MARK_BODY_PATH} fill={body} />
      {MARK_COUNTER_PATHS.map((d) => (
        <path key={d} d={d} fill={counter} />
      ))}
    </svg>
  );
}

/** Static markup for non-React surfaces (map markers, favicons). */
export function markSvgMarkup(bodyColor: string, counterColor: string, size = 32): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${size}" height="${size}" aria-hidden="true" focusable="false">`,
    `<path d="${MARK_BODY_PATH}" fill="${bodyColor}"/>`,
    MARK_COUNTER_PATHS.map((d) => `<path d="${d}" fill="${counterColor}"/>`).join(""),
    `</svg>`,
  ].join("");
}

