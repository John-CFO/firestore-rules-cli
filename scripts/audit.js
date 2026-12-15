const { spawnSync } = require("node:child_process");

const ACCEPTED_ADVISORIES = new Set(["GHSA-C6WH-W8C3-CV3G"]);

const SEVERITY_LEVELS = {
  low: 1,
  moderate: 2,
  high: 3,
  critical: 4,
};

const result = spawnSync(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["audit", "--json"],
  {
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
    shell: process.platform === "win32",
  },
);

if (result.error) {
  console.error("Failed to execute npm audit:", result.error.message);
  process.exit(1);
}

let report;

try {
  report = JSON.parse(result.stdout);
} catch {
  console.error("Failed to parse npm audit JSON output.");
  console.error(result.stderr || result.stdout);
  process.exit(1);
}

if (!report.vulnerabilities || !report.metadata?.vulnerabilities) {
  console.error("Unexpected npm audit report structure.");
  process.exit(1);
}

const accepted = new Set();
const rejected = [];

for (const vulnerability of Object.values(report.vulnerabilities)) {
  const severity = vulnerability.severity;
  const level = SEVERITY_LEVELS[severity];

  if (level === undefined) {
    rejected.push(`${vulnerability.name}: unknown severity "${severity}"`);
    continue;
  }

  if (level < SEVERITY_LEVELS.moderate) {
    continue;
  }

  // String entries represent dependency paths to another
  // vulnerability, not separate security advisories.
  const advisories = vulnerability.via.filter(
    (entry) => typeof entry === "object" && entry !== null,
  );

  for (const advisory of advisories) {
    const match = advisory.url?.match(/GHSA-[a-z0-9-]+/i);
    const advisoryId = match?.[0]?.toUpperCase();

    if (!advisoryId || !ACCEPTED_ADVISORIES.has(advisoryId)) {
      rejected.push(
        `${vulnerability.name}: ${advisoryId || "unknown advisory"} (${severity})`,
      );
      continue;
    }

    accepted.add(advisoryId);
  }
}

if (rejected.length > 0) {
  console.error("Unaccepted security vulnerabilities found:");

  for (const finding of rejected) {
    console.error(`- ${finding}`);
  }

  process.exit(1);
}

const counts = report.metadata.vulnerabilities;

console.log("Security audit completed.");
console.log(`Accepted advisories: ${[...accepted].join(", ") || "none"}`);
console.log(
  `Findings: ${counts.low} low, ${counts.moderate} moderate, ` +
    `${counts.high} high, ${counts.critical} critical`,
);
