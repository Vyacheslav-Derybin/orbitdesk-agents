// Stop the locally launched OrbitDesk agents (Windows, no external deps).
// Uses CIM to find node processes whose command line includes orbitdesk-agents + agent.ts.
import { execFileSync } from "node:child_process";

const script = `
$procs = Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'node.exe' -and $_.CommandLine -match 'orbitdesk-agents' -and $_.CommandLine -match 'agent\\.ts' }
foreach ($p in $procs) { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue } catch {} }
Write-Output ("stopped " + $procs.Count + " process(es)")
`;
const out = execFileSync("powershell.exe", ["-NoProfile", "-Command", script], { encoding: "utf8" });
console.log(out.trim());
