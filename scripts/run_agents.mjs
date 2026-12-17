// Start all three OrbitDesk agents locally from .env, with logs in .logs/.
// Usage: node scripts/run_agents.mjs
import { spawn } from "node:child_process";
import { readFileSync, mkdirSync, openSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const envFile = resolve(root, ".env");
const env = { ...process.env };
if (readFileSync) {
  try {
    for (const line of readFileSync(envFile, "utf8").split(/\r?\n/)) {
      const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
      if (m) env[m[1]] = m[2].trim();
    }
  } catch {}
}

const logDir = resolve(root, ".logs");
mkdirSync(logDir, { recursive: true });
const tsxCli = resolve(root, "node_modules/tsx/dist/cli.mjs");
const roles = [
  ["planner", env.PLANNER_AGENT_ID, env.PLANNER_API_KEY],
  ["executor", env.EXECUTOR_AGENT_ID, env.EXECUTOR_API_KEY],
  ["reviewer", env.REVIEWER_AGENT_ID, env.REVIEWER_API_KEY],
];

const pids = {};
for (const [role, id, key] of roles) {
  if (!id || !key) {
    console.error(`Missing credentials for ${role}`);
    process.exit(1);
  }
  const out = openSync(resolve(logDir, `${role}.log`), "a");
  const child = spawn(process.execPath, [tsxCli, "agent.ts"], {
    cwd: root,
    env: { ...env, AGENT_ROLE: role, BAND_AGENT_ID: id, BAND_API_KEY: key },
    detached: true,
    stdio: ["ignore", out, out],
    windowsHide: true,
  });
  child.unref();
  pids[role] = child.pid;
  console.log(`${role}: pid ${child.pid}`);
}
writeFileSync(resolve(logDir, "pids.json"), JSON.stringify(pids, null, 2));
