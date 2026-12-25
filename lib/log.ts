import "server-only";
import { structuredLogLine, type LogFields } from "./reel32-core";

// Structured server logging: one JSON line per event, personal data
// redacted (see redactForLog). Use these instead of console.* in
// server code so log search stays reliable and customer details
// never land in platform logs.
export function logError(event: string, err?: unknown, fields?: LogFields): void {
  console.error(structuredLogLine("error", event, err, fields));
}

export function logWarn(event: string, err?: unknown, fields?: LogFields): void {
  console.warn(structuredLogLine("warn", event, err, fields));
}
