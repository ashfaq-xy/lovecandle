import { randomBytes } from "node:crypto";
import { bad, clientIp, json } from "@/lib/loyalty/http";
import { dbRateLimited } from "@/lib/rate-limit";
import { saveComplaintTicket } from "@/lib/orders";

export const dynamic = "force-dynamic";

// POST { name, email?, message } → complaint ticket number. The contact
// form includes the ticket in the WhatsApp message so every complaint
// can be tracked (acknowledged within 48 hours, redressed within one
// month — see the contact page wording).
export async function POST(req: Request) {
  if (await dbRateLimited(`contact-ticket:${clientIp(req)}`, 10)) {
    return bad("Too many attempts. Please wait a little and try again.", 429);
  }
  let body: { name?: unknown; email?: unknown; message?: unknown };
  try { body = await req.json(); } catch { return bad("Invalid request"); }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!name || message.length < 5) return bad("Please enter your name and a message.");
  const ticket = `LC-T-${randomBytes(3).toString("hex").toUpperCase()}`;
  const saved = await saveComplaintTicket(ticket, name, email, message);
  return json({ ok: true, ticket, saved });
}
