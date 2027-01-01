"use client";
import Image from "next/image";
import { useState } from "react";
import CandleArt, { shapeKind } from "./CandleArt";
import { familyOf, displayName, type Product } from "@/lib/products";

/** Product photograph if supplied (and loadable), otherwise the illustrated candle placeholder. */
export default function ProductArt({ p, sizes = "(max-width:768px) 80vw, 420px", priority = false, fit = "contain", showNote = false, className = "", imageIndex = 0 }: {
  p: Product; sizes?: string; priority?: boolean; fit?: "contain" | "cover"; showNote?: boolean; className?: string; imageIndex?: number;
}) {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const src = p.images?.[imageIndex];
  const ok = !!src && !failed;
  // Cached images can finish before React attaches onLoad — check on mount too.
  const imgRef = (el: HTMLImageElement | null) => { if (el && el.complete && el.naturalWidth > 0) setLoaded(true); };
  return (
    <div className={"pa " + className} data-photo={ok ? "1" : "0"} data-loaded={loaded ? "1" : "0"}>
      {ok ? (
        src.startsWith("http") ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img ref={imgRef} src={src} width={800} height={1000} decoding="async" alt={`${displayName(p)} scented soy wax candle by LOVE CANDLE`} loading={priority ? "eager" : "lazy"} style={{ objectFit: fit }} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        ) : (
          <Image ref={imgRef} src={src} alt={`${displayName(p)} scented soy wax candle by LOVE CANDLE`} fill sizes={sizes} priority={priority} style={{ objectFit: fit }} onLoad={() => setLoaded(true)} onError={() => setFailed(true)} />
        )
      ) : (
        <>
          <CandleArt family={familyOf(p)} shape={shapeKind(p.shape, p.name)} className="pa-art"
            label={`${displayName(p)} illustration — photograph coming soon`} />
          <span className="pa-note">{showNote ? "Illustration — photograph coming soon" : "Illustration"}</span>
        </>
      )}
    </div>
  );
}
