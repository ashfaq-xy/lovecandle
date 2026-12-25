"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { Msg } from "./shared";

async function post(url: string, body: unknown) {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

export function LoginForm() {
  const router = useRouter();
  const [pw, setPw] = useState(""); const [busy, setBusy] = useState(false); const [m, setM] = useState<Msg>(null);
  const [captcha, setCaptcha] = useState<{ question: string; token: string } | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [twoFactorRequired, setTwoFactorRequired] = useState(false);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const loadCaptcha = async (onlyIfRequired = false) => {
    try {
      const r = await fetch("/api/admin/login/captcha", { signal: AbortSignal.timeout(10_000) });
      const j = await r.json();
      if (j.ok && (!onlyIfRequired || j.captchaRequired)) {
        setCaptcha({ question: j.question, token: j.token }); setCaptchaAnswer("");
      }
    } catch {}
  };
  // Show the verification question up front when failures have already
  // piled up, instead of only after a wasted first submit.
  useEffect(() => {
    loadCaptcha(true);
    try {
      if (sessionStorage.getItem("lc-admin-expired")) {
        sessionStorage.removeItem("lc-admin-expired");
        setM({ ok: false, text: "Your session has expired. Please sign in again." });
      }
    } catch {}
  }, []);
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setM(null);
    const j = await post("/api/admin/login", {
      password: pw,
      captchaToken: captcha?.token,
      captchaAnswer: captchaAnswer.trim(),
      twoFactorCode: twoFactorCode.trim(),
    });
    if (j.ok) { router.refresh(); return; }
    if (j.twoFactorRequired) setTwoFactorRequired(true);
    setM({ ok: false, text: j.message || "Sign-in failed." });
    if (j.captchaRequired) await loadCaptcha();
    setBusy(false);
  };
  return (
    <form onSubmit={go} style={{ maxWidth: 420 }}>
      <label htmlFor="adm-pw">Admin password</label>
      <input id="adm-pw" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
      {captcha && (
        <>
          <label htmlFor="adm-captcha" style={{ marginTop: 16, display: "block" }}>
            Verification: what is {captcha.question}?
          </label>
          <input
            id="adm-captcha"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={captchaAnswer}
            onChange={(e) => setCaptchaAnswer(e.target.value)}
            aria-label={`Verification question: what is ${captcha.question}?`}
          />
        </>
      )}
      {twoFactorRequired && (
        <>
          <label htmlFor="adm-2fa" style={{ marginTop: 16, display: "block" }}>
            Authenticator code
          </label>
          <input
            id="adm-2fa"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            placeholder="6-digit code, or a recovery code"
            value={twoFactorCode}
            onChange={(e) => setTwoFactorCode(e.target.value)}
            autoFocus
          />
        </>
      )}
      <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy || !pw || (!!captcha && !captchaAnswer.trim()) || (twoFactorRequired && !twoFactorCode.trim())}>{busy ? "Signing in…" : "Sign in"}</button>
      {m && <p className="msg err" role="alert">{m.text}</p>}
    </form>
  );
}
