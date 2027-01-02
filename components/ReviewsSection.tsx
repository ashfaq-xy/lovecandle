"use client";
import { useEffect, useState } from "react";
import { captureFunnel } from "./PostHogProvider";

export interface PublicReview {
  id: string;
  rating: number;
  body: string;
  customerName: string;
  createdAt: string;
  hasPhoto?: boolean;
}

const stars = (n: number) => "★".repeat(n) + "☆".repeat(5 - n);

/** Fires the consent-gated product_viewed funnel event once. */
export function ProductViewTracker({ id, name, category, price }: {
  id: string; name: string; category: string; price: number | null;
}) {
  useEffect(() => {
    captureFunnel("product_viewed", {
      product_id: id, product_name: name, category, price: price ?? 0,
    });
  }, [id, name, category, price]);
  return null;
}

export default function ReviewsSection({ productId, productName, reviews, count, average }: {
  productId: string;
  productName: string;
  reviews: PublicReview[];
  count: number;
  average: number;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ orderNumber: "", phone: "", name: "", rating: 5, body: "" });
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      let r: Response;
      if (photo) {
        const fd = new FormData();
        fd.set("orderNumber", form.orderNumber);
        fd.set("phone", form.phone);
        fd.set("name", form.name);
        fd.set("rating", String(form.rating));
        fd.set("body", form.body);
        fd.set("productId", productId);
        fd.set("photo", photo);
        r = await fetch("/api/reviews", {
          method: "POST", body: fd, signal: AbortSignal.timeout(30_000),
        });
      } else {
        r = await fetch("/api/reviews", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...form, productId }),
          signal: AbortSignal.timeout(15_000),
        });
      }
      const j = await r.json().catch(() => null);
      if (j?.ok) {
        setMsg({ ok: true, text: j.message });
        setForm({ orderNumber: "", phone: "", name: "", rating: 5, body: "" });
        setPhoto(null);
      } else {
        setMsg({ ok: false, text: j?.message || "We could not save your review. Please try again." });
      }
    } catch {
      setMsg({ ok: false, text: "Network issue. Please check your connection and try again." });
    } finally { setBusy(false); }
  };

  return (
    <section className="wrap pp-rel" aria-labelledby="reviews-h">
      <div className="pp-rel-h">
        <h2 id="reviews-h">Customer reviews</h2>
        {count > 0 && (
          <p className="reviews-summary" role="status">
            <span aria-hidden="true">{stars(Math.round(average))}</span>{" "}
            {average.toFixed(1)} from {count} verified review{count === 1 ? "" : "s"}
          </p>
        )}
      </div>
      {count === 0 ? (
        <p className="reviews-empty">
          No reviews yet for {productName}. Bought this candle? Yours could be the first —
          reviews are checked against real orders before they appear here.
        </p>
      ) : (
        <ul className="reviews-list">
          {reviews.map((r) => (
            <li key={r.id} className="review-card">
              <p className="review-stars" aria-label={`Rated ${r.rating} out of 5`}>
                <span aria-hidden="true">{stars(r.rating)}</span>
              </p>
              <p>{r.body}</p>
              {r.hasPhoto && (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="review-photo" src={`/api/reviews/${r.id}/photo`}
                  alt={`Photo shared by ${r.customerName} with their review`}
                  loading="lazy" />
              )}
              <p className="review-meta">
                {r.customerName} · Verified order ·{" "}
                {new Date(r.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
              </p>
            </li>
          ))}
        </ul>
      )}
      {!open ? (
        <button type="button" className="btn btn-sm" onClick={() => setOpen(true)}>
          Write a review
        </button>
      ) : (
        <form className="review-form" onSubmit={submit} noValidate>
          <p>Reviews are linked to a real order. Enter your order number and the mobile number used for the order.</p>
          <label htmlFor="rv-order">Order number</label>
          <input id="rv-order" placeholder="LC-XXXXXXXX" autoComplete="off" required
            value={form.orderNumber}
            onChange={(e) => setForm({ ...form, orderNumber: e.target.value.toUpperCase() })} />
          <label htmlFor="rv-phone">Mobile number</label>
          <input id="rv-phone" inputMode="tel" autoComplete="tel" placeholder="10-digit mobile number" required
            value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <label htmlFor="rv-name">Your name (shown with the review)</label>
          <input id="rv-name" autoComplete="name" required maxLength={60}
            value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <fieldset className="review-rating">
            <legend>Your rating</legend>
            {[5, 4, 3, 2, 1].map((n) => (
              <label key={n} htmlFor={`rv-star-${n}`}>
                <input id={`rv-star-${n}`} type="radio" name="rv-rating" value={n}
                  checked={form.rating === n}
                  onChange={() => setForm({ ...form, rating: n })} />
                {n} star{n === 1 ? "" : "s"}
              </label>
            ))}
          </fieldset>
          <label htmlFor="rv-body">Your review</label>
          <textarea id="rv-body" rows={4} required minLength={10} maxLength={1000}
            placeholder="How was the candle — the glow, the fragrance, the packaging?"
            value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
          <label htmlFor="rv-photo">Add a photo (optional)</label>
          <input id="rv-photo" type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
          <p className="review-photo-note">
            JPG, PNG or WebP, up to 5 MB. Your photo is checked before it
            appears here, just like your review.
          </p>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Sending…" : "Submit review"}
          </button>
          {msg && <p className={`msg ${msg.ok ? "ok" : "err"}`} role={msg.ok ? "status" : "alert"}>{msg.text}</p>}
        </form>
      )}
    </section>
  );
}
