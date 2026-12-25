"use client";
import { useEffect, useState } from "react";

// Short date-aware delivery note for the Christmas run-up only
// (15–24 December, IST). One line, dismissible, gone after the season.
export default function ChristmasBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const ist = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    setShow(ist.getMonth() === 11 && ist.getDate() >= 15 && ist.getDate() <= 24);
  }, []);
  if (!show) return null;
  return (
    <div className="xmas-banner" role="note">
      <span>Ordering for Christmas? Please allow 5–10 working days for dispatch and delivery.</span>
      <button type="button" className="xmas-x" aria-label="Dismiss Christmas delivery note" onClick={() => setShow(false)}>
        ×
      </button>
    </div>
  );
}
