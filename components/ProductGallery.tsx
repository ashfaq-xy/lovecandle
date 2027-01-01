"use client";
import Image from "next/image";
import { useState } from "react";
import CandleArt, { shapeKind } from "./CandleArt";
import { displayName, familyOf, type Product } from "@/lib/products";

/** Functional gallery: thumbnails switch the main image. Falls back to the illustrated candle. */
export default function ProductGallery({ p }: { p: Product }) {
  const f = familyOf(p);
  const [i, setI] = useState(0);
  const [bad, setBad] = useState<Record<string, boolean>>({});
  const imgs = (p.images ?? []).filter(s => !bad[s]);
  const cur = imgs[Math.min(i, imgs.length - 1)];
  return (
    <div className="pg" style={{ ["--t" as any]: f.tint, ["--dp" as any]: f.deep }}>
      <div
        className="pg-main"
        data-photo={cur ? "1" : "0"}
      >
        {cur ? (
          cur.startsWith("http")
            // eslint-disable-next-line @next/next/no-img-element
            ? <img key={cur} className="pg-img" src={cur} width={800} height={1000} decoding="async" alt={`${displayName(p)} scented candle by LOVE CANDLE, photo ${i + 1}`} onError={() => setBad(b => ({ ...b, [cur]: true }))} />
            : <Image key={cur} className="pg-img" src={cur} alt={`${displayName(p)} scented candle by LOVE CANDLE, photo ${i + 1}`} fill priority fetchPriority="high" quality={70} sizes="(max-width:900px) 88vw, 480px" onError={() => setBad(b => ({ ...b, [cur]: true }))} style={{ objectFit: "cover" }} />
        ) : (
          <>
            <CandleArt family={f} shape={shapeKind(p.shape, p.name)} className="pg-art" label={`${displayName(p)} illustration — photograph coming soon`} />
            <span className="pg-note">Illustration — photograph coming soon</span>
          </>
        )}
      </div>
      {imgs.length > 1 && (
        <ul className="pg-th" aria-label="Product images">
          {imgs.map((s, k) => (
            <li key={s}>
              <button type="button" onClick={() => setI(k)} aria-label={`Show image ${k + 1} of ${imgs.length}`} aria-current={k === i ? "true" : undefined} className={k === i ? "on" : ""}>
                {s.startsWith("http") ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s} width={160} height={160} loading="lazy" decoding="async" alt={`${displayName(p)} scented candle thumbnail ${k + 1}`} /> : <Image src={s} alt={`${displayName(p)} scented candle thumbnail ${k + 1}`} fill sizes="64px" quality={60} loading="lazy" style={{ objectFit: "cover" }} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
