# OrbitDesk Agents — three BAND agents, one invoice workflow

**Starfield Labs Dark Factory Hackathon 2026** · online · Dec 14–21, 2026

OrbitDesk Agents is a small multi-agent room built on **BAND** (Runtime Collaboration). Three agents — **Planner**, **Executor** and **Reviewer** — collaborate on a Stellar invoice request: each agent decides whom to mention next, and Band routes the message. No agent calls another agent's code directly.

```
Human -> @Orbit Planner   "Invoice Acme Studio for 125 XLM — landing page redesign"
Planner -> @Orbit Executor  PLAN {...}    parse, normalise amount, make plan
Executor -> @Orbit Reviewer INVOICE {...} unique memo OD-XXXXXXXX, SEP-7 URI, draft
Reviewer -> @Human          APPROVED — checks amount, memo, customer/description, merchant and SEP-7 consistency
```

If the request has no XLM amount, Planner asks the human for one. If Reviewer finds a mismatch, it mentions Executor with `FIX_REQUIRED` and the issues. The normal path ends with an explicit **Draft only: no payment was sent** note.

## Live demo

Static interactive demo (the same protocol, illustrated in the browser — no wallet needed):

**https://vyacheslav-derybin.github.io/orbitdesk-agents/**

Repo: **https://github.com/Vyacheslav-Derybin/orbitdesk-agents**

Demo video: [`docs/demo.mp4`](docs/demo.mp4) (48 s, shows the interactive demo and a live BAND room run; notes in [`docs/DEMO_VIDEO.md`](docs/DEMO_VIDEO.md)).

The real agents run locally with the Band TypeScript SDK (`@band-ai/sdk` 4.0.0) and their own `BAND_AGENT_ID` / `BAND_API_KEY` credentials. Credentials are never committed.

## Verified live run

On 17 Dec 2026 we created three remote BAND agents (`@neuroexpertv.d/orbit-planner`, `@neuroexpertv.d/orbit-executor`, `@neuroexpertv.d/orbit-reviewer`) and ran each role as its own local process. Results from two real room runs:

| Room | Request | Memo | Result |
|---|---|---|---|
| `50d973ac-c4f7-4f04-87bc-c992b0fb28a1` | Invoice Acme Studio for 125 XLM - landing page redesign | `OD-F5EA39AC` | APPROVED |
| `2e471332-bfc5-4263-b641-b31bcc548910` | Invoice Northstar Studio for 240 XLM: analytics dashboard sprint | `OD-A5F69C66` | APPROVED |

Screenshot of the first room: [`docs/band-room.png`](docs/band-room.png). The agent log line from the Reviewer is:

```
[reviewer] -> sent APPROVED to requester
```

No agent calls another agent directly: Planner mentions Executor, Executor mentions Reviewer, Reviewer mentions the requester. The room-creation and inspection helpers used by the operator are in `scripts/band_room.ts` and `scripts/band_room_watch.ts`.

## Agents and channels

| Agent | Handle | Role |
|---|---|---|
| **Orbit Planner** | `neuroexpertv.d/orbit-planner` | Parses the request in English/Russian, normalises XLM to max 7 decimals, builds a PLAN and hands off to Executor. Rejects a request without an amount by asking the human. |
| **Orbit Executor** | `neuroexpertv.d/orbit-executor` | Takes PLAN, creates an invoice draft: `OD-` + 8 hex memo, SEP-7 `web+stellar:pay` URI with destination/amount/memo, status `DRAFT`; hands off to Reviewer. |
| **Orbit Reviewer** | `neuroexpertv.d/orbit-reviewer` | Independent check: amount > 0, memo matches `OD-XXXXXXXX`, customer/description limits, merchant StrKey shape, SEP-7 protocol/destination/amount/memo consistency. Sends `FIX_REQUIRED` back to Executor or `APPROVED` to the requester. |

## Why it matters

Freelancers and studios need a reliable way to turn a chat request into a payable Stellar invoice without trusting a browser click. OrbitDesk Agents separates **planning**, **execution** and **review**: Reviewer checks the draft before the human sees an approval, so arithmetic, memo and SEP-7 mistakes are caught before a payment link goes out. It is an open, model-agnostic workflow: the protocol in `src/protocol.ts` is deterministic and testable; agents can be hosted on any open-weight model or run as a rules-based BAND crew.

## How to run with Band

1. Create three remote agents in the Band web app (`app.band.ai` → Agents → Connect remote agent):
   `Orbit Planner`, `Orbit Executor`, `Orbit Reviewer` (handles `orbit-planner`, `orbit-executor`, `orbit-reviewer`).
   Keep Personal Registry Access enabled so they can discover each other.
2. Save each agent's UUID and API key locally (never commit): copy `agent_config.example.yaml` to `agent_config.yaml`, or use environment variables.
3. Install and start each agent in its own terminal:

```bash
npm install

# terminal 1
$env:AGENT_ROLE="planner"; $env:BAND_AGENT_ID="<planner-uuid>"; $env:BAND_API_KEY="<planner-key>"; npm start

# terminal 2
$env:AGENT_ROLE="executor"; $env:BAND_AGENT_ID="<executor-uuid>"; $env:BAND_API_KEY="<executor-key>"; npm start

# terminal 3
$env:AGENT_ROLE="reviewer"; $env:BAND_AGENT_ID="<reviewer-uuid>"; $env:BAND_API_KEY="<reviewer-key>"; npm start
```

(`npm start` runs `npx tsx agent.ts`.)

4. In Band create a room with **Orbit Planner**, **Orbit Executor**, **Orbit Reviewer**, then mention `@Orbit Planner` with:

   `Invoice Acme Studio for 125 XLM — landing page redesign`

5. Watch the hand-off: Planner mentions Executor → Executor mentions Reviewer → Reviewer replies to you with `APPROVED`.

## Local simulation (no credentials)

```bash
npx tsx scripts/simulate.ts "Invoice Acme Studio for 125 XLM — landing page redesign"
# or Russian: npx tsx scripts/simulate.ts "Счёт для ООО Ромашка на 4500 XLM за парсер прайсов"
```

It exercises the same `src/protocol.ts` functions as the agents: parse → plan → invoice draft → independent review. The demo web page in `docs/` implements the same flow in browser JavaScript for anyone without a Band account.

## Architecture

```
agent.ts              Band TypeScript SDK GenericAdapter + role router
src/protocol.ts       request parser, amount normaliser, plan/invoice builders, reviewer, SEP-7 URI
scripts/simulate.ts   local multi-agent transcript (no network/keys)
scripts/run_agents.mjs  starts all three local agents from .env (logs in .logs/)
scripts/stop_agents.mjs stops the local agents
scripts/band_room.ts  operator helper: create room with Planner + Executor + Reviewer + human
scripts/band_room_watch.ts  operator helper: list room participants and messages
docs/index.html       static interactive live demo (GitHub Pages)
docs/demo.mp4         demo video (interactive demo + live BAND room run)
agent_config.example.yaml
```

- **No private keys, no custody:** the output is an invoice draft (`status: DRAFT`) with a memo and SEP-7 URI; no payment is sent.
- **Mention routing only:** the code never calls another agent; every hand-off is a `tools.sendMessage` with a mention, and `tools.getParticipants()` resolves the peer by handle.
- **Deterministic core:** parsing, stroop/exponent-safe amount normalization, memo generation and review checks have no external dependencies and are portable.

## Hackathon checklist (Dark Factory)

- [x] ≥3 agents (Planner, Executor, Reviewer) plan, hand off and check work through BAND.
- [x] Public GitHub repo with full source and README (this file).
- [x] Live demo URL: https://vyacheslav-derybin.github.io/orbitdesk-agents/
- [x] Demo video recorded from the running BAND room: [`docs/demo.mp4`](docs/demo.mp4) (see `docs/DEMO_VIDEO.md`).
- [x] Model-agnostic: deterministic protocol; Band agents can run with any model; no required vendor key.
- [x] MIT license.

## Limitations and next steps

- The browser demo simulates the protocol; real BAND execution requires the three agent credentials.
- Invoice numbers are deterministic demo hashes (8 hex), not a production ledger; plug into the OrbitDesk Stellar verification service for payment matching.
- Next: connect Executor to OrbitDesk's live testnet proof and add x402/MPP payment links so Reviewer can verify an on-chain payment.
