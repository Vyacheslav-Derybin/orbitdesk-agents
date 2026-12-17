# Demo video

File: [`demo.mp4`](demo.mp4) — 48 seconds, 1440×900, H.264/AAC, 2.4 MB.

## What it shows

1. **Interactive protocol demo** (`docs/index.html`): one request runs Planner → Executor → Reviewer in the browser, ending with an approved invoice draft.
2. **Live BAND room** (`OrbitDesk Agents: Dark Factory live demo`, room `2e471332-bfc5-4263-b641-b31bcc548910`):
   - human mentions **@Orbit Planner**: `Invoice Northstar Studio for 240 XLM: analytics dashboard sprint`
   - **Orbit Planner** replies with a PLAN to **@Orbit Executor**
   - **Orbit Executor** replies with an INVOICE draft to **@Orbit Reviewer**
   - **Orbit Reviewer** replies to the human:
     `APPROVED — Invoice OD-A5F69C66 for Northstar Studio (240 XLM) is valid: unique memo, positive amount and matching SEP-7 URI. Draft only: no payment was sent.`
3. Outro card with the repository and live demo URLs.

## How it was recorded

- Playwright (Chromium, `en-US`, headless) with the operator's BAND session cookies, viewport 1440×900.
- Three local agent processes started from this repo with `node scripts/run_agents.mjs` (credentials in `.env`, never committed).
- English voiceover generated with Microsoft Zira (Windows SAPI) and laid over the recording with `ffmpeg`.

## Reproduce the live run

```bash
npm install
# create .env with PLANNER_*, EXECUTOR_*, REVIEWER_* credentials (see README)
node scripts/run_agents.mjs
# in a BAND room with the three agents, mention @Orbit Planner:
# Invoice Northstar Studio for 240 XLM: analytics dashboard sprint
```

The reviewer's reply is logged in `.logs/reviewer.log`.
