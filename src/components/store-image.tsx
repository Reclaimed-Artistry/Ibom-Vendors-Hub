"use client";

import Image from "next/image";
import { useState } from "react";

/** Consistent placeholders for absent, blank or broken vendor branding. */
export function StoreImage({ src, kind, alt = "", className }: {
  src?: string | null;
  kind: "cover" | "logo";
  alt?: string;
  className?: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const fallback = kind === "cover"
    ? "/brand/store-cover-placeholder.svg"
    : "/brand/store-avatar-placeholder.svg";
  const source = src?.trim();
  const isFallback = !source || failedSrc === source;
  return (
    <Image
      // Placeholders are local SVGs; skip the optimizer for them (it refuses SVG).
      unoptimized={isFallback}
      src={isFallback ? fallback : source}
      alt={alt}
      className={className}
      // Intrinsic hints only — callers always size the element via className,
      // which overrides both attributes exactly like the old <img> did.
      width={kind === "cover" ? 1200 : 160}
      height={kind === "cover" ? 675 : 160}
      loading={kind === "logo" ? "eager" : "lazy"}
      onError={() => { if (source) setFailedSrc(source); }}
    />
  );
}
