"use client";
import { adminFetch } from "./shared";
import { useCallback, useEffect, useState } from "react";

type Msg = { ok: boolean; text: string } | null;

async function post(body: unknown) {
  const r = await adminFetch("/api/admin/two-factor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return r.json().catch(() => ({ ok: false, message: "Network issue" }));
}

export default function TwoFactorSection() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [recoveryLeft, setRecoveryLeft] = useState(0);
  const [setup, setSetup] = useState<{ secret: string; qrDataUrl: string } | null>(null);
  const [code, setCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[] | null>(null);
  const [disablePw, setDisablePw] = useState("");
  const [confirmDisable, setConfirmDisable] = useState(false);
  const [busy, setBusy] = useState("");
  const [m, setM] = useState<Msg>(null);

  const load = useCallback(() => {
    adminFetch("/api/admin/two-factor")
      .then((r) => r.json())
      .then((j) => {
        if (j.ok) { setEnabled(Boolean(j.enabled)); setRecoveryLeft(Number(j.recoveryCodesLeft ?? 0)); }
      })
      .catch(() => {});
  }, []);
  useEffect(load, [load]);

  const begin = async () => {
    setBusy("begin"); setM(null); setRecoveryCodes(null);
    const j = await post({ action: "begin" });
    if (j.ok) setSetup({ secret: j.secret, qrDataUrl: j.qrDataUrl });
    else setM({ ok: false, text: j.message || "Could not start setup." });
    setBusy("");
  };

  const confirm = async () => {
    setBusy("confirm"); setM(null);
    const j = await post({ action: "confirm", code: code.trim() });
    if (j.ok) {
      setEnabled(true);
      setSetup(null);
      setCode("");
      setRecoveryCodes(j.recoveryCodes);
      setRecoveryLeft(j.recoveryCodes.length);
      setM({ ok: true, text: "Two-factor authentication is now on. From the next sign-in, you will need your password and the 6-digit code from your authenticator app." });
    } else setM({ ok: false, text: j.message || "That code did not match." });
    setBusy("");
  };

  const copyRecovery = async () => {
    if (!recoveryCodes) return;
    try {
      await navigator.clipboard.writeText(recoveryCodes.join("\n"));
      setM({ ok: true, text: "Recovery codes copied. Save them somewhere safe, away from this device." });
    } catch {
      setM({ ok: false, text: "Copy failed — write the codes down or screenshot them now; they will not be shown again." });
    }
  };

  const disable = async () => {
    setBusy("disable"); setM(null);
    const j = await post({ action: "disable", password: disablePw });
    if (j.ok) {
      setEnabled(false);
      setConfirmDisable(false);
      setDisablePw("");
      setRecoveryCodes(null);
      setM({ ok: true, text: "Two-factor authentication is off. Sign-in is password-only again." });
    } else setM({ ok: false, text: j.message || "Could not turn it off." });
    setBusy("");
  };

  return (
    <section className="adm-sec">
      <h2>Two-factor authentication</h2>
      {enabled === null ? (
        <p>Checking…</p>
      ) : enabled ? (
        <>
          <p>
            <strong>On.</strong> Signing in needs your password and the 6-digit code from your
            authenticator app. {recoveryLeft} recovery code{recoveryLeft === 1 ? "" : "s"} left —
            each one can be used once if you lose your phone.
          </p>
          {recoveryCodes && (
            <div className="adm-batch">
              <p className="adm-batch-t">
                <strong>Save these recovery codes now.</strong> They are shown only once. If you
                lose your phone, one of these codes will let you sign in.
              </p>
              <p className="adm-codes" style={{ whiteSpace: "pre-line" }}>{recoveryCodes.join("\n")}</p>
              <div className="adm-actions">
                <button type="button" className="btn btn-sm" onClick={copyRecovery}>Copy recovery codes</button>
                <button type="button" className="link-btn" onClick={() => setRecoveryCodes(null)}>I have saved them</button>
              </div>
            </div>
          )}
          {confirmDisable ? (
            <>
            <p className="adm-warn">Are you sure? Turning this off makes sign-in password-only again — anyone who learns the password could sign in without your phone.</p>
            <div className="adm-row">
              <div>
                <label htmlFor="adm-2fa-off-pw">Enter your admin password to turn it off</label>
                <input
                  id="adm-2fa-off-pw"
                  type="password"
                  autoComplete="current-password"
                  value={disablePw}
                  onChange={(e) => setDisablePw(e.target.value)}
                />
              </div>
              <button type="button" className="btn btn-primary" onClick={disable} disabled={busy === "disable" || !disablePw}>
                {busy === "disable" ? "Turning off…" : "Yes, turn it off"}
              </button>
              <button type="button" className="btn" onClick={() => { setConfirmDisable(false); setDisablePw(""); }}>Cancel</button>
            </div>
            </>
          ) : (
            <button type="button" className="btn" onClick={() => setConfirmDisable(true)}>Turn off two-factor authentication</button>
          )}
        </>
      ) : setup ? (
        <>
          <p>
            1. Open your authenticator app (Google Authenticator, Microsoft Authenticator or
            similar) and scan this QR code. If you cannot scan, add the key below by hand.
          </p>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setup.qrDataUrl}
            alt="QR code to set up two-factor authentication"
            width={240}
            height={240}
            style={{ maxWidth: "100%", height: "auto", background: "#fff", padding: 8, borderRadius: 8 }}
          />
          <p style={{ marginTop: 10 }}>
            Manual key: <strong style={{ wordBreak: "break-all" }}>{setup.secret}</strong>
          </p>
          <p>
            2. Enter the 6-digit code the app shows, then confirm. Nothing changes until the
            correct code is confirmed — if you stop here, sign-in stays password-only.
          </p>
          <div className="adm-row">
            <div>
              <label htmlFor="adm-2fa-code">6-digit code from the app</label>
              <input
                id="adm-2fa-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              />
            </div>
            <button type="button" className="btn btn-primary" onClick={confirm} disabled={busy === "confirm" || code.length !== 6}>
              {busy === "confirm" ? "Confirming…" : "Confirm and turn on"}
            </button>
            <button type="button" className="btn" onClick={() => { setSetup(null); setCode(""); }}>Cancel setup</button>
          </div>
        </>
      ) : (
        <>
          <p>
            <strong>Off.</strong> Add a second step to sign-in: after your password, a 6-digit
            code from an authenticator app on your phone. Even if someone learns the password,
            they cannot sign in without your phone.
          </p>
          <button type="button" className="btn btn-primary" onClick={begin} disabled={busy === "begin"}>
            {busy === "begin" ? "Starting…" : "Set up two-factor authentication"}
          </button>
        </>
      )}
      {m && <p className={`msg ${m.ok ? "ok" : "err"}`} role="status">{m.text}</p>}
    </section>
  );
}
