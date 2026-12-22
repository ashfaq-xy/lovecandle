"use client";
import { useEffect, useState } from "react";

// Date-aware delivery note: shown only in the run-up to Christmas, when
// dispatch + delivery timelines make a 25 December arrival unlikely.
// Hides itself automatically after 25 December.
export default function ChristmasBanner() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const now = new Date();
    const ist = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" }));
    const month = ist.getMonth(); // 11 = December
    const day = ist.getDate();
    setShow(month === 11 && day >= 15 && day <= 25);
  }, []);
  if (!show) return null;
  return (
    <div className="xmas-banner" role="note">
      Ordering for Christmas? Dispatch takes 2–3 working days and delivery a further
      3–7 working days, so orders placed now may arrive after 25 December.
      Message us on WhatsApp and we will confirm your exact timeline.
    </div>
  );
}
