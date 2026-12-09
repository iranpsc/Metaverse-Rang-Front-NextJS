const fs = require("node:fs");
const path = require("node:path");

const strategy = process.env.LHCI_STRATEGY || "mobile";
if (!["mobile", "desktop"].includes(strategy)) {
  throw new Error(`Unsupported LHCI_STRATEGY: ${strategy}`);
}

const matrixPath = path.join(process.cwd(), ".lighthouseci", "route-matrix.json");
if (!fs.existsSync(matrixPath)) {
  throw new Error("Missing .lighthouseci/route-matrix.json. Run npm run test:lighthouse first.");
}
const matrix = JSON.parse(fs.readFileSync(matrixPath, "utf8"));
const urls = matrix.routes.map(({ url }) => `${url}${url.includes("?") ? "&" : "?"}lhci-device=${strategy}`);

module.exports = {
  ci: {
    collect: {
      url: urls,
      numberOfRuns: 1,
      startServerCommand: "node scripts/start-lighthouse-standalone.mjs",
      startServerReadyPattern: "Ready in",
      startServerReadyTimeout: 300000,
      settings: {
        // Lighthouse 13 accepts "desktop" and "perf" presets, not "mobile".
        // Keep Lighthouse's default mobile form factor for mobile runs and
        // explicitly select the supported desktop preset for desktop runs.
        ...(strategy === "desktop" ? { preset: "desktop" } : {}),
        throttlingMethod: "simulate",
        maxWaitForLoad: 45000,
        chromeFlags: "--no-sandbox",
      },
    },
    assert: {
      assertions: {
        "categories:performance": ["error", { minScore: 0.95 }],
        // Accessibility is enforced per audit by scripts/assert-lighthouse-accessibility.mjs
        // so the single explicitly waived link-in-text-block audit does not mask other failures.
        "link-in-text-block": ["warn"],
        "categories:best-practices": ["error", { minScore: 1 }],
        "categories:seo": ["error", { minScore: 1 }],
        "first-contentful-paint": ["warn", { maxNumericValue: 1800 }],
        "largest-contentful-paint": ["warn", { maxNumericValue: 2500 }],
        "total-blocking-time": ["warn", { maxNumericValue: 200 }],
        "cumulative-layout-shift": ["warn", { maxNumericValue: 0.1 }],
      },
    },
    upload: {
      target: "filesystem",
      outputDir: "lighthouse-reports",
      reportFilenamePattern: "%%HOSTNAME%%-%%PATHNAME%%-%%DATETIME%%.report.%%EXTENSION%%",
    },
  },
};
