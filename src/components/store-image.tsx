"use client";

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
    <img
      src={isFallback ? fallback : source}
      alt={alt}
      className={className}
      loading={kind === "logo" ? "eager" : "lazy"}
      decoding="async"
      onError={() => { if (source) setFailedSrc(source); }}
    />
  );
}
