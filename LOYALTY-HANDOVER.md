# LOVE CANDLE — Parcel QR Loyalty: Handover

System ban gaya hai aur local test pass hai. Live karne ke liye tumhe sirf 3 cheezein karni hain: database banana, Vercel me env vars dalna, aur code push/deploy karna.

## 1. Database banao (tumhare apne account me, free)

**Neon (recommended — simple hai):**
1. https://neon.tech par apne email se sign up karo.
2. "New Project" banao, naam `lovecandle` rakho, region Singapore/Mumbai jo mile.
3. Project banne ke baad **Connection string** copy karo (postgresql://... wali). Yehi tumhara `DATABASE_URL` hai.
4. Neon ke **SQL Editor** me jaakar is repo ki `db/schema.sql` file ka poora text paste karke Run karo. 4 tables ban jayenge.

**Supabase (alternative):** supabase.com par project banao, Settings → Database → Connection string (URI) copy karo, SQL Editor me `db/schema.sql` chalao.

Dhyaan: connection string kisi ko mat bhejo, chat me bhi nahi. Sirf Vercel me dalni hai.

## 2. Vercel me environment variables dalo

Vercel project → Settings → Environment Variables me ye 3 add karo (Production + Preview dono):

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon/Supabase wali connection string |
| `ADMIN_PASSWORD` | Apna strong password (admin page ke liye) — kahin note karke rakho |
| `CLAIM_SECRET` | Koi lambi random string (30+ akshar). Ek baar set karke badalna mat, warna purane claim cookies toot jayenge |

Optional (na dalo to default chalega): `COUPON_VALUE=100`, `COUPON_MIN_ORDER=499`, `COUPON_EXPIRY_DAYS=30`, `NEXT_PUBLIC_SITE_URL=https://lovecandle.vercel.app`

Phir deploy karo (GitHub push karte hi Vercel auto-deploy karega).

## 3. Cards kaise banayein aur print karein

1. Site par `/admin` kholo, `ADMIN_PASSWORD` se sign in karo.
2. "Naye cards banao" me pehli baar **8** dalo (ek A4 sheet), "Codes banao" dabao.
3. "Print PDF download karo" — PDF me 85×55mm ke 8 cards honge, cut marks ke saath.
4. Ek sheet print karke apne phone se QR scan karo. Coupon page khulna chahiye. Sab theek ho to bada batch (100–500) banao.
5. Cards kaat kar har parcel me ek card dalo.

## 4. Coupon check aur redeem

Customer WhatsApp par coupon code bhejega (jaise `LOVEAG35BT`):
1. `/admin` → "Coupon check karo" me code dalo → **Check karo**. Valid hai to value/expiry dikhega.
2. Order pakka ho jaye aur payment/delivery confirm ho, tab **Redeem karo** dabao.
3. Redeem ke baad wahi coupon dobara nahi chalega — system rok dega.
4. Galti se redeem ho jaye to coupon wapas nahi khulta; customer ko naya card/code dena padega.

## 5. Coupon value / expiry badalna

Vercel env vars me `COUPON_VALUE`, `COUPON_MIN_ORDER`, `COUPON_EXPIRY_DAYS` badal kar redeploy karo. Dhyaan: naya value sirf naye coupons par lagega, purane coupons apne purane value par rahenge. Card par chhapa text naye batch se badlega.

## 6. Roz ka kaam

- **Stats:** /admin par generated/scanned/redeemed aur scan rate dikhta hai.
- **Customer list:** "Customer list CSV" se sirf consent dene walon ke number milenge.
- **Number delete:** koi customer bole to /admin ke aakhri section se uska number hata do.

## Kaise kaam karta hai (short me)

Har card ka QR ek unique code hai; database me uska hash store hota hai, asli code nahi. Pehle scan par coupon banta hai (database transaction se — ek QR = ek hi coupon, photo share karne se dusra nahi milega). Wahi phone dobara scan kare to wahi coupon dikhta hai; dusra phone scan kare to "pehle scan ho chuka" aata hai. Coupon 30 din valid rehta hai, phir expire.

## Files

- `lib/loyalty/` — config, crypto, db, service, pdf, http helpers
- `app/reward/[code]/` — customer reward page
- `app/admin/` — admin dashboard
- `app/api/reward/`, `app/api/admin/` — API routes
- `db/schema.sql` — database tables
- Shop page par manual code-entry box add hai (camera na chale to code type karke coupon milega)
