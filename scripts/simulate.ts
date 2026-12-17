// Local simulation of the same protocol, useful for tests/demo and CI without Band credentials.
import { buildInvoice, buildPlan, parseInvoiceRequest, reviewInvoice } from "../src/protocol.ts";

const request = process.argv.slice(2).join(" ") || "Invoice Acme Studio for 125 XLM — landing page redesign";
const parsed = parseInvoiceRequest(request);
if (!parsed.ok) {
  console.log("Planner -> Human: I can draft a Stellar invoice, but I need an XLM amount. (" + parsed.error + ")");
  process.exit(1);
}
const requester = { id: "human-demo", name: "Demo Builder" };
const plan = buildPlan(parsed, requester);
console.log("Human   -> @Orbit Planner: " + request);
console.log("Planner -> @Orbit Executor: PLAN " + JSON.stringify(plan));
const invoice = buildInvoice(plan);
console.log("Executor -> @Orbit Reviewer: INVOICE " + JSON.stringify(invoice));
const review = reviewInvoice(invoice);
console.log("Reviewer -> @Demo Builder: " + (review.approved ? "APPROVED — " : "FIX_REQUIRED — ") + review.summary);
if (!review.approved) process.exit(2);
console.log("\nChannel: Planner -> Executor -> Reviewer -> Human. All messages routed by @mentions through BAND.");
