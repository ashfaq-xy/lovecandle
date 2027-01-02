"use client";
import { useCallback, useEffect, useState } from "react";
import { Msg, TableState, fmtDateTime, post, adminFetch, TableSkeleton } from "./shared";

interface AdminReview {
  id: string; productId: string; productName: string; rating: number;
  body: string; customerName: string;
  status: "pending" | "approved" | "rejected"; createdAt: string;
  hasPhoto?: boolean;
}

export default function ReviewsSection() {
  const [reviews, setReviews] = useState<AdminReview[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(() => {
    setLoadErr(false);
    adminFetch("/api/admin/reviews").then((r) => r.json())
      .then((j) => { if (j.ok) setReviews(j.reviews); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);

  const moderate = async (id: string, status: "approved" | "rejected") => {
    setBusy(id); setMsg(null);
    const j = await post("/api/admin/reviews", { id, status });
    setBusy("");
    if (j.ok) {
      setReviews((prev) => prev?.map((r) => (r.id === id ? { ...r, status } : r)) ?? prev);
      setMsg({ ok: true, text: status === "approved" ? "Review approved — it now shows on the product page." : "Review rejected — it will not be shown." });
    } else {
      setMsg({ ok: false, text: j.message || "Could not update the review." });
    }
  };

  const pending = reviews?.filter((r) => r.status === "pending").length ?? 0;
  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Customer reviews</h2>
        <p>
          Reviews are written against a real order (order number + mobile verified) and stay
          hidden until you approve them here. A customer's photo is shown
          below their review for your decision and only appears on the
          product page after approval; rejecting deletes the photo. {pending > 0 ? `${pending} waiting for your decision.` : "Nothing is waiting right now."}
        </p>
        {msg && <p className={`msg ${msg.ok ? "ok" : "err"}`} role="status">{msg.text}</p>}
        {reviews === null ? (
          loadErr
            ? <p className="msg err" role="alert">Could not load the reviews. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
            : <TableSkeleton label="Loading reviews…" />
        ) : reviews.length === 0 ? (
          <TableState>No reviews yet. When a customer reviews a candle, it will appear here for approval.</TableState>
        ) : (
          <ul className="adm-review-list">
            {reviews.map((r) => (
              <li key={r.id} className="adm-review">
                <p>
                  <strong>{r.productName}</strong> · {"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)} ·{" "}
                  <span className={`adm-badge adm-badge-${r.status === "approved" ? "paid" : r.status === "rejected" ? "failed" : "created"}`}>
                    {r.status === "pending" ? "Pending" : r.status === "approved" ? "Approved" : "Rejected"}
                  </span>
                </p>
                <p>{r.body}</p>
                {r.hasPhoto && r.status !== "rejected" && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="adm-review-photo"
                    src={`/api/admin/reviews/${r.id}/photo`}
                    alt={`Photo attached to ${r.customerName}'s review`} />
                )}
                <p className="adm-review-meta">{r.customerName} · {fmtDateTime(r.createdAt)}</p>
                {r.status === "pending" && (
                  <div className="adm-review-actions">
                    <button type="button" className="btn btn-primary btn-sm" disabled={busy === r.id}
                      onClick={() => moderate(r.id, "approved")}>Approve</button>
                    <button type="button" className="btn btn-sm" disabled={busy === r.id}
                      onClick={() => moderate(r.id, "rejected")}>Reject</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
