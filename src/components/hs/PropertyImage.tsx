import { useState } from "react";
import { cn } from "@/lib/utils";
import type { Listing } from "@/lib/property";
import { photoFor, type ResolvedPhoto } from "@/lib/photos";
import { LocationMap } from "./LocationMap";

export function isVerifiedEstatePhoto(listing: Listing): boolean {
  return listing.image?.match === "estate" && Boolean(listing.image?.url);
}

/**
 * Shows the exact-estate photo when the dataset verified one; otherwise the
 * geographically nearest verified estate photo, honestly labelled. Only if no
 * verified photo exists at all do we fall back to the coordinate map.
 */
export function PropertyImage({
  listing,
  className,
  sizes,
  zoom = 15,
  radius = 1,
  mapLabel = "Location map",
  fullBadge = false,
}: {
  listing: Listing;
  className?: string;
  sizes?: string;
  zoom?: number;
  radius?: number;
  mapLabel?: string;
  fullBadge?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const photo: ResolvedPhoto = photoFor(listing);

  if (failed || photo.kind === "map" || !photo.image) {
    return (
      <LocationMap
        lat={listing.lat}
        lng={listing.lng}
        zoom={zoom}
        radius={radius}
        label={mapLabel}
        className={className}
        address={listing.address}
      />
    );
  }

  const shortBadge = photo.kind === "estate" ? "Estate photo" : "Nearby estate photo";

  return (
    <div className={cn("relative shrink-0 overflow-hidden rounded-md bg-secondary", className)}>
      <img
        src={photo.image.url}
        alt={photo.alt}
        loading="lazy"
        decoding="async"
        sizes={sizes}
        onError={() => setFailed(true)}
        className="h-full w-full object-cover transition-opacity duration-300"
      />
      <span
        title={photo.badge}
        className={cn(
          "absolute bottom-1 left-1 max-w-[calc(100%-0.5rem)] truncate rounded-sm px-1.5 py-0.5 text-[9px] font-medium tracking-wide uppercase",
          photo.kind === "estate"
            ? "bg-brand/85 text-brand-foreground"
            : "bg-foreground/70 text-background",
        )}
      >
        {fullBadge ? photo.badge : shortBadge}
      </span>
    </div>
  );
}

