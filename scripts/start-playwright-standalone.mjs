import { cp, mkdir, access } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = process.cwd();
const standaloneDir = path.join(projectRoot, ".next", "standalone");
const serverPath = path.join(standaloneDir, "server.js");

await access(serverPath);

const staticSource = path.join(projectRoot, ".next", "static");
const staticDestination = path.join(standaloneDir, ".next", "static");
await mkdir(path.dirname(staticDestination), { recursive: true });
await cp(staticSource, staticDestination, { recursive: true, force: true });

const publicSource = path.join(projectRoot, "public");
const publicDestination = path.join(standaloneDir, "public");
await cp(publicSource, publicDestination, { recursive: true, force: true });

const server = spawn(process.execPath, [serverPath], {
  cwd: projectRoot,
  env: {
    ...process.env,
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
  console.error("[playwright-standalone] Failed to start Next.js standalone server.", error);
  process.exitCode = 1;
});

server.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }
  process.exitCode = code ?? 1;
});
