"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { TableState, adminFetch } from "./shared";

interface Check { id: string; label: string; ok: boolean; detail: string; href: string }

export function LaunchChecklist() {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const load = useCallback(() => {
    adminFetch("/api/admin/launch-readiness").then((r) => r.json())
      .then((j) => { if (j.ok) setChecks(j.checks); else setLoadErr(true); })
      .catch(() => setLoadErr(true));
  }, []);
  useEffect(load, [load]);
  if (checks === null) {
    return loadErr
      ? <p className="msg err" role="alert">Could not load the launch checklist. <button type="button" className="link-btn" onClick={load}>Try again</button></p>
      : <TableState>Checking launch readiness…</TableState>;
  }
  const done = checks.filter((c) => c.ok).length;
  return (
    <>
      <p role="status">{done} of {checks.length} checks ready.</p>
      <ul className="adm-attention">
        {checks.map((c) => (
          <li key={c.id}>
            <span>
              <span aria-hidden="true">{c.ok ? "✓ " : "○ "}</span>
              <strong>{c.label}</strong> — {c.detail}
            </span>
            <Link href={c.href} className="link-btn">Open</Link>
          </li>
        ))}
      </ul>
    </>
  );
}

export default function LaunchSection() {
  return (
    <div className="adm-page">
      <section className="adm-sec">
        <h2>Launch readiness</h2>
        <p>Everything that should be decided or filled before launch, on one screen. Counts are live.</p>
        <LaunchChecklist />
      </section>
    </div>
  );
}
