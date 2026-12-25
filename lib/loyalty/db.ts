import "server-only";
import { pgPool, useMemoryDb } from "@/lib/db";
import { loyaltyConfig } from "./config";
import { logWarn } from "@/lib/log";

export type QrStatus = "unused" | "scanned" | "redeemed" | "expired";
export type CouponStatus = "active" | "redeemed" | "expired";

export interface QrRow { id: number; code_hash: string; status: QrStatus; batch_id: string; created_at: string; scanned_at: string | null; redeemed_at: string | null; }
export interface CouponRow { id: number; qr_code_id: number; code: string; value: number; min_order: number; expiry: string; status: CouponStatus; created_at: string; redeemed_at: string | null; }
export interface CustomerRow { id: number; phone: string; consent: boolean; qr_code_hash: string; created_at: string; }

export interface Store {
  createBatch(hashes: string[], batchId: string): Promise<void>;
  claim(hash: string, makeCoupon: () => string): Promise<{ kind: "claimed" | "already" | "redeemed" | "invalid"; coupon?: CouponRow }>;
  couponForQr(hash: string): Promise<CouponRow | null>;
  couponByCode(code: string): Promise<CouponRow | null>;
  redeem(code: string): Promise<"redeemed" | "not_found" | "already_redeemed" | "expired">;
  saveCustomer(hash: string, phone: string, consent: boolean): Promise<boolean>;
  deleteCustomer(phone: string): Promise<number>;
  audit(action: string, couponCode: string): Promise<void>;
  stats(): Promise<{ generated: number; scanned: number; redeemed: number; coupons: number; liveCoupons: number }>;
  batches(limit: number): Promise<Array<{ batch_id: string; created_at: string; total: number; scanned: number; redeemed: number }>>;
  recentScans(limit: number): Promise<Array<{ scanned_at: string; coupon_code: string; coupon_status: string; coupon_expiry: string; phone: string | null }>>;
  consentedCustomers(): Promise<CustomerRow[]>;
}

const expiryIso = () => new Date(Date.now() + loyaltyConfig.couponExpiryDays * 86400_000).toISOString();

// ---------- Postgres store ----------

const pgStore: Store = {
  async createBatch(hashes, batchId) {
    const client = await pgPool().connect();
    try {
      await client.query("BEGIN");
      for (const h of hashes) await client.query("INSERT INTO qr_codes (code_hash, batch_id) VALUES ($1,$2) ON CONFLICT (code_hash) DO NOTHING", [h, batchId]);
      await client.query("COMMIT");
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  },
  async claim(hash, makeCoupon) {
    const client = await pgPool().connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM qr_codes WHERE code_hash=$1 FOR UPDATE", [hash]);
      if (!rows.length) { await client.query("ROLLBACK"); return { kind: "invalid" }; }
      const qr = rows[0] as QrRow;
      if (qr.status === "redeemed") { await client.query("ROLLBACK"); return { kind: "redeemed" }; }
      if (qr.status === "scanned" || qr.status === "expired") {
        const c = await client.query("SELECT * FROM coupons WHERE qr_code_id=$1", [qr.id]);
        await client.query("COMMIT");
        return { kind: "already", coupon: c.rows[0] };
      }
      // unused -> claim exactly once (row lock + unique qr_code_id on coupons)
      const code = makeCoupon();
      const ins = await client.query(
        "INSERT INTO coupons (qr_code_id, code, value, min_order, expiry) VALUES ($1,$2,$3,$4,$5) RETURNING *",
        [qr.id, code, loyaltyConfig.couponValue, loyaltyConfig.couponMinOrder, expiryIso()]
      );
      await client.query("UPDATE qr_codes SET status='scanned', scanned_at=now() WHERE id=$1", [qr.id]);
      await client.query("COMMIT");
      return { kind: "claimed", coupon: ins.rows[0] };
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  },
  async couponForQr(hash) {
    const { rows } = await pgPool().query("SELECT c.* FROM coupons c JOIN qr_codes q ON q.id=c.qr_code_id WHERE q.code_hash=$1", [hash]);
    return rows[0] ?? null;
  },
  async couponByCode(code) {
    const { rows } = await pgPool().query("SELECT * FROM coupons WHERE code=$1", [code.trim().toUpperCase()]);
    return rows[0] ?? null;
  },
  async redeem(code) {
    const client = await pgPool().connect();
    try {
      await client.query("BEGIN");
      const { rows } = await client.query("SELECT * FROM coupons WHERE code=$1 FOR UPDATE", [code.trim().toUpperCase()]);
      if (!rows.length) { await client.query("ROLLBACK"); return "not_found"; }
      const c = rows[0] as CouponRow;
      if (c.status === "redeemed") { await client.query("ROLLBACK"); return "already_redeemed"; }
      if (c.status === "expired" || new Date(c.expiry) < new Date()) { await client.query("ROLLBACK"); return "expired"; }
      await client.query("UPDATE coupons SET status='redeemed', redeemed_at=now() WHERE id=$1", [c.id]);
      await client.query("UPDATE qr_codes SET status='redeemed', redeemed_at=now() WHERE id=$1", [c.qr_code_id]);
      await client.query("COMMIT");
      return "redeemed";
    } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }
  },
  async saveCustomer(hash, phone, consent) {
    if (!consent) return false; // never store a number without consent
    const client = await pgPool().connect();
    try {
      await client.query("BEGIN");
      // One row per (card, phone); cap distinct numbers per card so a
      // leaked card code cannot stuff the customer list.
      const existing = await client.query(
        "SELECT id FROM customers WHERE qr_code_hash=$1 AND phone=$2 FOR UPDATE", [hash, phone]);
      if (existing.rows.length) {
        await client.query("UPDATE customers SET consent=true WHERE id=$1", [existing.rows[0].id]);
        await client.query("COMMIT");
        return true;
      }
      const { rows } = await client.query(
        "SELECT count(DISTINCT phone)::int AS n FROM customers WHERE qr_code_hash=$1", [hash]);
      if (Number(rows[0]?.n ?? 0) >= 3) { await client.query("ROLLBACK"); return false; }
      await client.query("INSERT INTO customers (phone, consent, qr_code_hash) VALUES ($1,true,$2)", [phone, hash]);
      await client.query("COMMIT");
      return true;
    } catch (e) { await client.query("ROLLBACK").catch(() => {}); throw e; } finally { client.release(); }
  },
  async deleteCustomer(phone) {
    const r = await pgPool().query("DELETE FROM customers WHERE phone=$1", [phone]);
    return r.rowCount ?? 0;
  },
  async audit(action, couponCode) {
    await pgPool().query("INSERT INTO admin_audit_log (action, coupon_code) VALUES ($1,$2)", [action, couponCode]);
    // Retention: keep one year of audit history (DPDP security logs),
    // pruned opportunistically so no cron is needed.
    if (Math.random() < 0.01) {
      pgPool().query("DELETE FROM admin_audit_log WHERE created_at < now() - interval '1 year'").catch(() => {});
    }
  },
  async stats() {
    const { rows } = await pgPool().query(
      "SELECT (SELECT count(*) FROM qr_codes) AS generated, (SELECT count(*) FROM qr_codes WHERE scanned_at IS NOT NULL) AS scanned, (SELECT count(*) FROM coupons WHERE status='redeemed') AS redeemed, (SELECT count(*) FROM coupons) AS coupons, (SELECT count(*) FROM coupons WHERE status='active' AND expiry > now()) AS live_coupons"
    );
    const r = rows[0];
    return { generated: +r.generated, scanned: +r.scanned, redeemed: +r.redeemed, coupons: +r.coupons, liveCoupons: +r.live_coupons };
  },
  async batches(limit) {
    const { rows } = await pgPool().query(
      `SELECT batch_id, min(created_at) AS created_at, count(*) AS total, count(scanned_at) AS scanned, count(redeemed_at) AS redeemed
       FROM qr_codes GROUP BY batch_id ORDER BY min(created_at) DESC LIMIT $1`, [limit]);
    return rows.map((r: { batch_id: string; created_at: string; total: string; scanned: string; redeemed: string }) => ({
      batch_id: r.batch_id, created_at: r.created_at, total: +r.total, scanned: +r.scanned, redeemed: +r.redeemed,
    }));
  },
  async recentScans(limit) {
    const { rows } = await pgPool().query(
      `SELECT q.scanned_at, c.code AS coupon_code, c.status AS coupon_status, c.expiry AS coupon_expiry, (SELECT phone FROM customers cu WHERE cu.qr_code_hash=q.code_hash AND cu.consent ORDER BY cu.id DESC LIMIT 1) AS phone
       FROM qr_codes q JOIN coupons c ON c.qr_code_id=q.id WHERE q.scanned_at IS NOT NULL ORDER BY q.scanned_at DESC LIMIT $1`, [limit]);
    return rows;
  },
  async consentedCustomers() {
    const { rows } = await pgPool().query("SELECT * FROM customers WHERE consent ORDER BY created_at DESC");
    return rows;
  },
};

// ---------- In-memory fallback (local dev only) ----------
class MemoryStore implements Store {
  qrs = new Map<string, QrRow>(); coupons = new Map<string, CouponRow>(); byQr = new Map<number, CouponRow>();
  customers: CustomerRow[] = []; auditLog: Array<{ action: string; coupon_code: string }> = []; seq = 1;
  async createBatch(hashes: string[], batchId: string) {
    for (const h of hashes) if (!this.qrs.has(h)) this.qrs.set(h, { id: this.seq++, code_hash: h, status: "unused", batch_id: batchId, created_at: new Date().toISOString(), scanned_at: null, redeemed_at: null });
  }
  async claim(hash: string, makeCoupon: () => string) {
    const qr = this.qrs.get(hash);
    if (!qr) return { kind: "invalid" as const };
    if (qr.status === "redeemed") return { kind: "redeemed" as const };
    if (qr.status !== "unused") return { kind: "already" as const, coupon: this.byQr.get(qr.id) };
    const coupon: CouponRow = { id: this.seq++, qr_code_id: qr.id, code: makeCoupon(), value: loyaltyConfig.couponValue, min_order: loyaltyConfig.couponMinOrder, expiry: expiryIso(), status: "active", created_at: new Date().toISOString(), redeemed_at: null };
    qr.status = "scanned"; qr.scanned_at = new Date().toISOString();
    this.coupons.set(coupon.code, coupon); this.byQr.set(qr.id, coupon);
    return { kind: "claimed" as const, coupon };
  }
  async couponForQr(hash: string) { const q = this.qrs.get(hash); return q ? this.byQr.get(q.id) ?? null : null; }
  async couponByCode(code: string) { return this.coupons.get(code.trim().toUpperCase()) ?? null; }
  async redeem(code: string) {
    const c = await this.couponByCode(code);
    if (!c) return "not_found" as const;
    if (c.status === "redeemed") return "already_redeemed" as const;
    if (new Date(c.expiry) < new Date()) return "expired" as const;
    c.status = "redeemed"; c.redeemed_at = new Date().toISOString();
    const qr = [...this.qrs.values()].find((q) => q.id === c.qr_code_id);
    if (qr) { qr.status = "redeemed"; qr.redeemed_at = c.redeemed_at; }
    return "redeemed" as const;
  }
  async saveCustomer(hash: string, phone: string, consent: boolean) {
    if (!consent) return false;
    const existing = this.customers.find((c) => c.qr_code_hash === hash && c.phone === phone);
    if (existing) { existing.consent = true; return true; }
    if (new Set(this.customers.filter((c) => c.qr_code_hash === hash).map((c) => c.phone)).size >= 3) return false;
    this.customers.push({ id: this.seq++, phone, consent: true, qr_code_hash: hash, created_at: new Date().toISOString() });
    return true;
  }
  async deleteCustomer(phone: string) { const n = this.customers.length; this.customers = this.customers.filter((c) => c.phone !== phone); return n - this.customers.length; }
  async audit(action: string, couponCode: string) { this.auditLog.push({ action, coupon_code: couponCode }); }
  async stats() {
    const qrs = [...this.qrs.values()];
    const coupons = [...this.coupons.values()];
    return { generated: qrs.length, scanned: qrs.filter((q) => q.scanned_at).length, redeemed: coupons.filter((c) => c.status === "redeemed").length, coupons: this.coupons.size, liveCoupons: coupons.filter((c) => c.status === "active" && new Date(c.expiry) > new Date()).length };
  }
  async batches(limit: number) {
    const byBatch = new Map<string, QrRow[]>();
    for (const q of this.qrs.values()) byBatch.set(q.batch_id, [...(byBatch.get(q.batch_id) ?? []), q]);
    return [...byBatch.entries()]
      .map(([batch_id, rows]) => ({
        batch_id,
        created_at: rows.map((r) => r.created_at).sort()[0],
        total: rows.length,
        scanned: rows.filter((r) => r.scanned_at).length,
        redeemed: rows.filter((r) => r.redeemed_at).length,
      }))
      .sort((a, b) => (b.created_at > a.created_at ? 1 : -1))
      .slice(0, limit);
  }
  async recentScans(limit: number) {
    return [...this.qrs.values()].filter((q) => q.scanned_at).sort((a, b) => (b.scanned_at! > a.scanned_at! ? 1 : -1)).slice(0, limit)
      .map((q) => ({ scanned_at: q.scanned_at!, coupon_code: this.byQr.get(q.id)?.code ?? "", coupon_status: this.byQr.get(q.id)?.status ?? "", coupon_expiry: this.byQr.get(q.id)?.expiry ?? "", phone: this.customers.filter((c) => c.qr_code_hash === q.code_hash && c.consent).at(-1)?.phone ?? null }));
  }
  async consentedCustomers() { return this.customers.filter((c) => c.consent); }
}

const g = globalThis as unknown as { __lcMemoryStore?: MemoryStore };
export function store(): Store {
  if (process.env.DATABASE_URL) return pgStore;
  if (!useMemoryDb()) throw new Error("DATABASE_URL is not set (required in production)");
  if (!g.__lcMemoryStore) { g.__lcMemoryStore = new MemoryStore(); logWarn("[loyalty] DATABASE_URL unset — using in-memory store (dev only, data lost on restart)"); }
  return g.__lcMemoryStore;
}
export const usingMemoryStore = () => !process.env.DATABASE_URL;
