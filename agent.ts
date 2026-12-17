// OrbitDesk Agents — three BAND agents sharing one room:
// Planner -> Executor -> Reviewer. No agent calls another agent directly;
// they mention each other and Band routes the messages.
import { Agent, GenericAdapter, loadAgentConfigFromEnv } from "@band-ai/sdk";
import {
  buildInvoice,
  buildPlan,
  extractPayload,
  parseInvoiceRequest,
  reviewInvoice,
  type InvoiceDraft,
  type Plan,
  type Requester,
} from "./src/protocol.ts";

const role = (process.env.AGENT_ROLE || "").toLowerCase();
if (!["planner", "executor", "reviewer"].includes(role)) {
  throw new Error("Set AGENT_ROLE=planner|executor|reviewer");
}

const LEADING_MENTIONS = /^\s*(?:@\S+\s*)+/;
const cleanText = (s: string) => String(s ?? "").replace(LEADING_MENTIONS, "").trim();

type Participant = { id: string; name?: string; handle?: string | null };
type MentionRef = { id: string; handle?: string; name?: string };
type Tools = {
  getParticipants(): Promise<Participant[]>;
  sendMessage(content: string, mentions?: MentionRef[]): Promise<unknown>;
};

function fmtMentions(participants: Participant[]) {
  return participants.map((p) => `${p.name || "?"} <${p.handle || "?"}> ${p.id.slice(0, 8)}`).join("; ");
}

async function findPeer(tools: Tools, needle: string) {
  const participants = await tools.getParticipants();
  console.log(`[${role}] participants: ${fmtMentions(participants)}`);
  return participants.find((p) => {
    const h = String(p.handle || "").toLowerCase();
    const n = String(p.name || "").toLowerCase();
    return h.endsWith(`/${needle}`) || h === needle || n.includes(needle.replace("-", " "));
  });
}

function mentionFor(p: Participant): MentionRef {
  return { id: p.id, handle: p.handle || undefined, name: p.name };
}

const adapter = new GenericAdapter(async ({ message, tools }) => {
  const text = cleanText(message.content);
  const sender = { id: message.senderId, name: message.senderName || "requester" };
  console.log(`[${role}] <- ${sender.name} (${sender.id.slice(0, 8)}): ${text.slice(0, 160)}`);

  try {
    if (role === "planner") {
      const parsed = parseInvoiceRequest(text);
      if (!parsed.ok) {
        await tools.sendMessage(
          `I can draft a Stellar invoice, but I need an XLM amount. Try: "Invoice Acme Studio for 125 XLM - landing page redesign". (${parsed.error})`,
          [{ id: sender.id }]
        );
        return;
      }
      const plan = buildPlan(parsed, { id: sender.id, name: sender.name });
      const executor = await findPeer(tools as Tools, "orbit-executor");
      if (!executor) {
        await tools.sendMessage(`PLAN: ${JSON.stringify(plan)}\nExecutor is not in this room yet.`, [{ id: sender.id }]);
        return;
      }
      await tools.sendMessage(`PLAN: ${JSON.stringify(plan)}`, [mentionFor(executor)]);
      console.log(`[${role}] -> sent PLAN to ${executor.name}`);
      return;
    }

    if (role === "executor") {
      const plan = extractPayload<Plan>(text, "PLAN") || extractPayload<Plan>(text, "FIX_REQUIRED");
      if (!plan || !plan.customer || !plan.amountXlm) {
        await tools.sendMessage("Executor: no PLAN payload received; nothing to draft.", [{ id: sender.id }]);
        return;
      }
      const invoice = buildInvoice(plan);
      const reviewer = await findPeer(tools as Tools, "orbit-reviewer");
      if (!reviewer) {
        await tools.sendMessage(`INVOICE: ${JSON.stringify(invoice)}\nReviewer is not in this room yet.`, [{ id: sender.id }]);
        return;
      }
      await tools.sendMessage(`INVOICE: ${JSON.stringify(invoice)}`, [mentionFor(reviewer)]);
      console.log(`[${role}] -> sent INVOICE to ${reviewer.name}`);
      return;
    }

    // reviewer
    const invoice = extractPayload<InvoiceDraft>(text, "INVOICE");
    if (!invoice) {
      await tools.sendMessage("Reviewer: no INVOICE payload received.", [{ id: sender.id }]);
      return;
    }
    const review = reviewInvoice(invoice);
    const requester: Requester = invoice.requester || sender;
    if (!review.approved) {
      const executor = await findPeer(tools as Tools, "orbit-executor");
      const mentions = executor ? [mentionFor(executor)] : [{ id: sender.id }];
      await tools.sendMessage(`FIX_REQUIRED: ${JSON.stringify({ ...invoice, issues: review.issues })}\n${review.summary}`, mentions);
      console.log(`[${role}] -> sent FIX_REQUIRED`);
      return;
    }
    await tools.sendMessage(
      `APPROVED — ${review.summary}\nDraft only: no payment was sent. Hand-off chain: Planner -> Executor -> Reviewer.`,
      [{ id: requester.id, name: requester.name }]
    );
    console.log(`[${role}] -> sent APPROVED to requester`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[${role}] handler error: ${msg}`);
    try {
      await tools.sendMessage(`[${role}] error: ${msg}`, [{ id: sender.id }]);
    } catch (e2) {
      console.error(`[${role}] could not report error: ${e2 instanceof Error ? e2.message : String(e2)}`);
    }
  }
});

const agent = Agent.create({ adapter, config: loadAgentConfigFromEnv() });
console.log(`OrbitDesk agent starting: role=${role}`);
await agent.run();
