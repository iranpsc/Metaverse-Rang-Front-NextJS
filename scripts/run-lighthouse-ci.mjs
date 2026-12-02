import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";

const isWindows = process.platform === "win32";
const npx = isWindows ? "npx.cmd" : "npx";
const cli = ["--yes", "@lhci/cli@0.16.1"];
const baseEnv = { ...process.env };

await mkdir("lighthouse-reports", { recursive: true });

function run(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(npx, [...cli, ...args], {
      env: { ...baseEnv, ...env },
      stdio: "inherit",
      shell: isWindows,
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`LHCI command failed (exit=${code}, signal=${signal ?? "none"}): ${args.join(" ")}`));
    });
  });
}

const config = "--config=.lighthouserc.cjs";
console.log("Collecting mobile Lighthouse reports...");
await run(["collect", config], { LHCI_STRATEGY: "mobile" });

console.log("Collecting desktop Lighthouse reports without clearing mobile results...");
await run(["collect", config, "--additive", "--settings.preset=desktop"], { LHCI_STRATEGY: "desktop" });

console.log("Applying the Issue #126 category quality gates...");
await run(["assert", config]);

console.log("Writing Lighthouse reports to lighthouse-reports/...");
await run(["upload", config, "--target=filesystem", "--outputDir=./lighthouse-reports"]);
