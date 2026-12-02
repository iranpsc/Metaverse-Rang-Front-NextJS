import { cp, mkdir, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const projectRoot = process.cwd();
const standaloneDir = path.join(projectRoot, ".next", "standalone");
const serverPath = path.join(standaloneDir, "server.js");

await access(serverPath);
await mkdir(path.join(standaloneDir, ".next"), { recursive: true });
await cp(path.join(projectRoot, ".next", "static"), path.join(standaloneDir, ".next", "static"), { recursive: true, force: true });
await cp(path.join(projectRoot, "public"), path.join(standaloneDir, "public"), { recursive: true, force: true });

const inheritedNodeOptions = process.env.NODE_OPTIONS || "";
const guardOption = "--import=./scripts/e2e-network-guard.mjs";
const nodeOptions = inheritedNodeOptions.includes(guardOption)
  ? inheritedNodeOptions
  : [inheritedNodeOptions, guardOption].filter(Boolean).join(" ");

const server = spawn(process.execPath, [serverPath], {
  cwd: projectRoot,
  env: {
    ...process.env,
    NODE_OPTIONS: nodeOptions,
    HOSTNAME: process.env.HOSTNAME || "127.0.0.1",
    PORT: process.env.PORT || "5175",
  },
  stdio: "inherit",
});

const forwardSignal = (signal) => {
  if (!server.killed) server.kill(signal);
};
process.on("SIGINT", () => forwardSignal("SIGINT"));
process.on("SIGTERM", () => forwardSignal("SIGTERM"));

server.on("error", (error) => {
  console.error("[lighthouse-standalone] Failed to start the Next.js standalone server.", error);
  process.exitCode = 1;
});
server.on("exit", (code, signal) => {
  process.exitCode = signal ? (signal === "SIGINT" ? 130 : 143) : (code ?? 1);
});
