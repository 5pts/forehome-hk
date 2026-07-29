import { RotateCcw } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import {
  areaOptions,
  floorOptions,
  housingOptions,
  yearOptions,
  priceOptionsFor,
  shortDistrict,
  sortOptionsFor,
  type DistrictSummary,
  type Filters,
  type SortKey,
} from "@/lib/property";

interface Props {
  districts: DistrictSummary[];
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  onReset: () => void;
  resultCount: number;
}

export function FilterBar({ districts, filters, onChange, onReset, resultCount }: Props) {
  const isRent = filters.mode === "rent";
  return (
    <div className="border-b border-border bg-surface">
      <div className="grid grid-cols-2 items-center gap-2 px-3 py-2.5 sm:flex sm:flex-wrap sm:px-4">
        <Field
          value={filters.district}
          onValueChange={(v) => onChange({ district: v })}
          placeholder="District"
          className="sm:w-[168px]"
          options={[
            { value: "all", label: "All districts" },
            ...districts.map((d) => ({ value: d.name, label: shortDistrict(d.name) })),
          ]}
        />
        <Field
          value={filters.price}
          onValueChange={(v) => onChange({ price: v })}
          placeholder="Price"

          className="sm:w-[148px]"
          options={priceOptionsFor(filters.mode)}
        />
        <Field
          value={filters.area}
          onValueChange={(v) => onChange({ area: v })}
          placeholder="Saleable area"
          className="sm:w-[152px]"
          options={areaOptions}
        />
        <Field
          value={filters.floor}
          onValueChange={(v) => onChange({ floor: v })}
          placeholder="Floor"
          className="sm:w-[136px]"
          options={floorOptions}
        />
        <Field
          value={filters.year}
          onValueChange={(v) => onChange({ year: v })}
          placeholder="Transaction year"
          className="sm:w-[130px]"
          options={yearOptions}
        />
        <Field
          value={filters.publicHousing}
          onValueChange={(v) => onChange({ publicHousing: v })}
          placeholder="Housing"
          className="sm:w-[140px]"
          options={housingOptions}
        />

        <Button
          variant="ghost"
          size="sm"
          onClick={onReset}
          className="col-span-2 h-9 gap-1.5 justify-self-start text-muted-foreground hover:text-brand"
        >
          <RotateCcw className="size-3.5" />
          Reset
        </Button>

        <div className="col-span-2 flex items-center gap-2 sm:ml-auto">
          <span className="hidden text-xs text-muted-foreground sm:inline">
            <strong className="font-semibold text-foreground tabular-nums">
              {resultCount.toLocaleString("en-US")}
            </strong>{" "}
            recorded sales
          </span>
          <Field
            value={filters.sort}
            onValueChange={(v) => onChange({ sort: v as SortKey })}
            placeholder="Sort"
            className="w-full sm:w-[168px]"
            options={sortOptionsFor(filters.mode)}
          />
        </div>
      </div>
      {isRent ? (
        <p className="border-t border-border/70 px-3 py-1.5 text-[11px] text-muted-foreground sm:px-4">
          This cleaned dataset contains sale transactions only — no rental records.
        </p>
      ) : null}
    </div>
  );
}

function Field({
  value,
  onValueChange,
  options,
  placeholder,
  className,
}: {
  value: string;
  onValueChange: (v: string) => void;
  options: { value: string; label: string }[];
  placeholder: string;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        aria-label={placeholder}
        className={`h-9 w-full min-w-0 border-border bg-background text-[13px] sm:flex-none ${className ?? ""}`}
      >
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent className="max-h-[320px]">
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="text-[13px]">
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
