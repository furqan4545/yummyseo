// Rebrands the OpenSEO code base as YummySEO. Run it from the repository root
// after every merge from upstream (github.com/every-app/open-seo):
//
//   node scripts/yummyseo/rebrand.mjs          # rewrite files
//   node scripts/yummyseo/rebrand.mjs --check  # list files it would change, exit 1 if any
//
// It changes only what people see: the product name and the openseo.so
// domains. Code identifiers (createOpenSeoMcpServer), env vars (OPENSEO_*),
// package and Worker names (open-seo, open-seo-audit), cookie names and test
// hosts (open-seo.test) keep their upstream names so upstream merges stay small.
// Running it twice changes nothing the second time.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

// Folders the script rewrites. plugins/, docs/ and web/ are left alone for now:
// the plugin and docs need their own YummySEO versions, and web/ is upstream's
// marketing site, which YummySEO doesn't deploy.
// The app bundles some files from outside src/: setup-openseo's SKILL.md is
// the setup prompt people paste into their agent, the public skills are what
// the in-app assistant (SAM) and the agent plugin run, and the widget plugin
// writes the MCP widget page's <title>. Internal repo-dev skills stay out.
const PUBLIC_SKILLS = [
  "ai-prompt-research",
  "ai-visibility-audit",
  "competitive-landscape",
  "competitor-analysis",
  "keyword-clustering",
  "keyword-research",
  "link-prospecting",
  "local-seo",
  "seo-audit",
  "seo-coach",
  "seo-project-setup",
  "seo-report",
  "setup-openseo",
];
const SCOPE = [
  "src",
  "tests",
  "vite-plugin-mcp-widgets.ts",
  ...PUBLIC_SKILLS.map((name) => `.agents/skills/${name}`),
];
const SKIP = [/^src\/worker-configuration\.d\.ts$/, /^tests\/badseo\//];

// Order matters: specific hosts before the bare domain.
const RULES = [
  [/app\.openseo\.so/g, "yummyseo.com"],
  [/www\.openseo\.so/g, "www.yummyseo.com"],
  [/openseo\.so/g, "yummyseo.com"],
  // The same domains written with escaped dots, as in regexes (app\.openseo\.so).
  [/openseo(\\+)\.so/g, "yummyseo$1.com"],
  // The product name as a word, never inside an identifier like OpenSEOFoo.
  [/(?<![A-Za-z0-9_$])OpenSEO(?![A-Za-z0-9_$])/g, "YummySEO"],
  [/(?<![A-Za-z0-9_$])Open SEO(?![A-Za-z0-9_$])/g, "YummySEO"],
  // ...including right after a \n or \t escape inside a string.
  [/(?<=\\[nt])OpenSEO(?![A-Za-z0-9_$])/g, "YummySEO"],
  // "an OpenSEO account" reads "a YummySEO account".
  [/\b([Aa])n YummySEO/g, "$1 YummySEO"],
  // yummyseo.com's blog lives at /blog/, not upstream's /blogs/.
  [/yummyseo\.com\/blogs\//g, "yummyseo.com/blog/"],
  [/#update-openseo\b/g, "#update-yummyseo"],
];

const check = process.argv.includes("--check");
const files = execFileSync("git", ["ls-files", "-z", "--", ...SCOPE], {
  encoding: "utf8",
})
  .split("\0")
  .filter((f) => f && !SKIP.some((re) => re.test(f)));

const changed = [];
for (const file of files) {
  const buf = readFileSync(file);
  if (buf.includes(0)) continue; // binary
  const before = buf.toString("utf8");
  let after = before;
  for (const [re, to] of RULES) after = after.replace(re, to);
  if (after === before) continue;
  changed.push(file);
  if (!check) writeFileSync(file, after);
}

// Names and domains change length, so let Prettier re-wrap the changed lines.
if (!check && changed.length) {
  execFileSync(
    "pnpm",
    [
      "exec",
      "prettier",
      "--write",
      "--ignore-unknown",
      "--log-level",
      "warn",
      ...changed,
    ],
    {
      stdio: "inherit",
    },
  );
}

console.log(`${check ? "Would change" : "Changed"} ${changed.length} files`);
if (check) {
  for (const f of changed) console.log(`  ${f}`);
  process.exitCode = changed.length ? 1 : 0;
}
