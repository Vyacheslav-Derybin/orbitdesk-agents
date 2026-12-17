// Shared, dependency-free protocol for the OrbitDesk Agents room.
// Three roles: Planner (parse + plan) -> Executor (invoice draft) -> Reviewer (check + approve).

export type JsonMap = Record<string, unknown>;

export interface Requester {
  id: string;
  name: string;
}

export interface Plan {
  requestId: string;
  customer: string;
  description: string;
  amountXlm: string;
  currency: "XLM";
  requester: Requester;
  steps: string[];
}

export interface InvoiceDraft {
  invoiceId: string;
  memo: string;
  customer: string;
  description: string;
  amountXlm: string;
  currency: "XLM";
  merchant: string;
  sep7Uri: string;
  status: "DRAFT";
  requester: Requester;
}

export interface ReviewResult {
  approved: boolean;
  issues: string[];
  summary: string;
}

const AMOUNT_RE = /(\d+(?:[.,]\d{1,7})?)\s*(xlm|xlms|люмен(?:а|ов)?|lumen(?:s)?)(?=\s|$|[.,;:!?)]|\u2014|\u2013|-)/i;
const LEAD_RE = /^(?:(?:invoice|bill)(?=\s|:|,|-|$)|(?:счёт|счет)(?=\s|:|,|-|$))[\s:,-]*/i;
const TRAIL_PREP_RE = /(?:(?:\bfor)\s*|(?:для|на|за)\s*)$/i;
const LEAD_PREP_RE = /^(?:(?:for)\s+|(?:для|на|за|клиент)\s*[:,-]?\s*)/i;
const DESC_LEAD_RE = /^(?:for|за|на|—|–|-|:)\s*/i;

// Public testnet merchant used only in the demo/simulation; never a secret.
export const DEMO_MERCHANT = "GA7LMMU272TSWULLLBZ7W5Z5DPLNTSSRG572SZB2RYVDNGP6RHYXJ54Z";

export function normalizeAmount(value: string): string {
  const s = String(value ?? "").trim().replace(",", ".");
  if (!/^\d+(?:\.\d+)?$/.test(s)) throw new Error("amount must be a positive number");
  const [whole, fracRaw = ""] = s.split(".");
  if (fracRaw.length > 7) throw new Error("XLM supports at most 7 decimal places");
  const frac = (fracRaw + "0000000").slice(0, 7).replace(/0+$/, "");
  const wholeTrim = String(BigInt(whole));
  const normalized = frac ? `${wholeTrim}.${frac}` : wholeTrim;
  if (Number(normalized) <= 0) throw new Error("amount must be greater than zero");
  return normalized;
}

export function parseInvoiceRequest(text: string, fallbackCustomer = "Customer"): { ok: true; customer: string; description: string; amountXlm: string } | { ok: false; error: string } {
  const raw = String(text ?? "").trim();
  if (!raw) return { ok: false, error: "empty request" };
  const m = raw.match(AMOUNT_RE);
  if (!m) return { ok: false, error: "no XLM amount found" };
  let amountXlm: string;
  try {
    amountXlm = normalizeAmount(m[1]);
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "invalid amount" };
  }
  const before = raw
    .slice(0, m.index)
    .replace(/\s+/g, " ")
    .trim()
    .replace(LEAD_RE, "")
    .replace(TRAIL_PREP_RE, "")
    .trim()
    .replace(LEAD_PREP_RE, "")
    .trim();
  const after = raw
    .slice((m.index ?? 0) + m[0].length)
    .replace(/\s+/g, " ")
    .trim()
    .replace(DESC_LEAD_RE, "")
    .trim();
  const customer = (before || fallbackCustomer).slice(0, 80);
  const description = (after || "Stellar invoice").slice(0, 240);
  return { ok: true, customer, description, amountXlm };
}

export function shortId(seed?: string): string {
  const base = (seed || String(Date.now()) + Math.random().toString(16).slice(2)).toLowerCase();
  let h = 2166136261;
  for (let i = 0; i < base.length; i++) {
    h ^= base.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 8);
}

export function makeMemo(invoiceId: string): string {
  return `OD-${invoiceId.toUpperCase()}`;
}

export function makeSep7Uri(invoice: Pick<InvoiceDraft, "amountXlm" | "memo">, merchant = DEMO_MERCHANT): string {
  const params = new URLSearchParams({
    destination: merchant,
    amount: invoice.amountXlm,
    memo: invoice.memo,
    memo_type: "MEMO_TEXT",
  });
  return `web+stellar:pay?${params.toString()}`;
}

export function buildPlan(parsed: { customer: string; description: string; amountXlm: string }, requester: Requester): Plan {
  const requestId = shortId(requester.id + parsed.customer + parsed.amountXlm);
  return {
    requestId,
    customer: parsed.customer,
    description: parsed.description,
    amountXlm: parsed.amountXlm,
    currency: "XLM",
    requester,
    steps: ["parse request", "create invoice draft with unique memo", "review amount, memo and SEP-7 URI"],
  };
}

export function buildInvoice(plan: Plan, merchant = DEMO_MERCHANT): InvoiceDraft {
  const invoiceId = shortId(plan.requestId + plan.customer + plan.amountXlm);
  const memo = makeMemo(invoiceId);
  return {
    invoiceId,
    memo,
    customer: plan.customer,
    description: plan.description,
    amountXlm: plan.amountXlm,
    currency: "XLM",
    merchant,
    sep7Uri: makeSep7Uri({ amountXlm: plan.amountXlm, memo }, merchant),
    status: "DRAFT",
    requester: plan.requester,
  };
}

export function reviewInvoice(invoice: InvoiceDraft): ReviewResult {
  const issues: string[] = [];
  if (!invoice) return { approved: false, issues: ["missing invoice"], summary: "No invoice payload" };
  const amount = Number(invoice.amountXlm);
  if (!Number.isFinite(amount) || amount <= 0) issues.push("amount must be > 0");
  if (!/^OD-[A-F0-9]{8}$/.test(invoice.memo || "")) issues.push("memo must match OD-XXXXXXXX");
  if (!invoice.customer || invoice.customer.length > 80) issues.push("customer missing or too long");
  if (!invoice.description || invoice.description.length > 240) issues.push("description missing or too long");
  if (!/^G[A-Z2-7]{55}$/.test(invoice.merchant || "")) issues.push("merchant public key looks invalid");
  try {
    const uri = new URL(invoice.sep7Uri);
    if (uri.protocol !== "web+stellar:") issues.push("SEP-7 protocol mismatch");
    if (uri.searchParams.get("destination") !== invoice.merchant) issues.push("SEP-7 destination mismatch");
    if (uri.searchParams.get("amount") !== invoice.amountXlm) issues.push("SEP-7 amount mismatch");
    if (uri.searchParams.get("memo") !== invoice.memo) issues.push("SEP-7 memo mismatch");
  } catch {
    issues.push("SEP-7 URI is invalid");
  }
  const approved = issues.length === 0;
  return {
    approved,
    issues,
    summary: approved
      ? `Invoice ${invoice.memo} for ${invoice.customer} (${invoice.amountXlm} XLM) is valid: unique memo, positive amount and matching SEP-7 URI.`
      : `Invoice ${invoice.memo || "?"} needs fixes: ${issues.join("; ")}.`,
  };
}

export function extractPayload<T>(content: string, kind: "PLAN" | "INVOICE" | "FIX_REQUIRED"): T | null {
  const marker = `${kind}:`;
  const idx = content.toUpperCase().indexOf(marker);
  if (idx < 0) return null;
  const jsonStart = content.indexOf("{", idx);
  const jsonEnd = content.lastIndexOf("}");
  if (jsonStart < 0 || jsonEnd <= jsonStart) return null;
  try {
    return JSON.parse(content.slice(jsonStart, jsonEnd + 1)) as T;
  } catch {
    return null;
  }
}
