import { Heart, LayoutList, Map as MapIcon, Search } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { ForeHomeMark } from "./ForeHomeMark";
import { Input } from "@/components/ui/input";

import type { Mode } from "@/lib/property";


export function Header({
  query,
  onQueryChange,
  view,
  onViewChange,
  mode,
  onModeChange,
  favoriteCount,
}: {
  query: string;
  onQueryChange: (v: string) => void;
  view: "list" | "map";
  onViewChange: (v: "list" | "map") => void;
  mode: Mode;
  onModeChange: (m: Mode) => void;
  favoriteCount: number;
}) {
  return (
    <header className="sticky top-0 z-[900] bg-card">
      <div className="h-1 w-full bg-brand" />
      <div className="flex flex-wrap items-center gap-3 border-b border-border px-3 py-3 sm:px-4">
        <Link to="/" className="flex shrink-0 items-center gap-2" aria-label="ForeHome home">
          <ForeHomeMark className="size-8" title="ForeHome mark" />
          <span className="font-display text-[19px] leading-none font-semibold tracking-tight text-brand">
            ForeHome
          </span>
        </Link>

        <div className="relative order-last w-full min-w-0 basis-full md:order-none md:w-auto md:max-w-2xl md:flex-1 md:basis-auto">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Estate, district or address"
            aria-label="Search estate, district or address"
            className="h-11 rounded-lg border-border bg-background pl-9 text-[14px] shadow-none focus-visible:border-brand focus-visible:ring-brand/25"
          />
        </div>

        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/"
            className="rounded-md px-2.5 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary"
          >
            Model
          </Link>
          <span className="hidden items-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs text-muted-foreground sm:flex">
            <Heart className={cn("size-3.5", favoriteCount > 0 && "fill-highlight text-highlight")} />
            <span className="tabular-nums">{favoriteCount}</span> saved
          </span>
          <div className="hidden rounded-md border border-border p-0.5 md:flex">
            <ViewButton active={view === "list"} onClick={() => onViewChange("list")}>
              <LayoutList className="size-3.5" /> List
            </ViewButton>
            <ViewButton active={view === "map"} onClick={() => onViewChange("map")}>
              <MapIcon className="size-3.5" /> Map
            </ViewButton>
          </div>
        </div>
      </div>

    </header>
  );
}

function ViewButton({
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
        "flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[13px] font-medium transition-colors",
        active ? "bg-brand text-brand-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}
