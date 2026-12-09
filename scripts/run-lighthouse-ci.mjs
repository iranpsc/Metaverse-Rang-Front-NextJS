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

function runNode(script) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script], {
      env: baseEnv,
      stdio: "inherit",
    });
    child.once("error", reject);
    child.once("exit", (code, signal) => {
      if (code === 0) resolve();
      else reject(new Error(`Node validation failed (exit=${code}, signal=${signal ?? "none"}): ${script}`));
    });
  });
}

const config = "--config=.lighthouserc.cjs";
let pipelineError;

try {
  console.log("Collecting mobile Lighthouse reports...");
  await run(["collect", config], { LHCI_STRATEGY: "mobile" });

  console.log("Collecting desktop Lighthouse reports without clearing mobile results...");
  await run(["collect", config, "--additive", "--settings.preset=desktop"], { LHCI_STRATEGY: "desktop" });

  console.log("Applying the Issue #126 Performance, Best Practices and SEO quality gates...");
  await run(["assert", config]);
} catch (error) {
  pipelineError = error;
} finally {
  console.log("Exporting every collected Lighthouse report to lighthouse-reports/...");
  try {
    await run(["upload", config, "--target=filesystem", "--outputDir=./lighthouse-reports"]);
  } catch (uploadError) {
    if (pipelineError) {
      console.error("Lighthouse report export also failed:", uploadError);
    } else {
      pipelineError = uploadError;
    }
  }
}

try {
  console.log("Validating the 100% Accessibility category score and every automated Accessibility audit (no exceptions)...");
  await runNode("scripts/assert-lighthouse-accessibility.mjs");
} catch (accessibilityError) {
  if (pipelineError) {
    console.error("Accessibility validation also failed:", accessibilityError);
  } else {
    pipelineError = accessibilityError;
  }
}

if (pipelineError) throw pipelineError;
