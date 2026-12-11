// npm run lint: the pack's design/architecture scan over src/, then tsc.
import { execSync } from "node:child_process";
import { scanTree } from "../.claude/hooks/slop-scan.mjs";

const findings = scanTree("src");
if (findings.length > 0) {
  console.error("Design/architecture lint failed:");
  for (const finding of findings) console.error(`  ${finding}`);
  process.exitCode = 1;
} else {
  console.log("Design/architecture lint: clean");
}

execSync("corepack pnpm exec tsc --noEmit -p tsconfig.web.json", {
  stdio: "inherit",
});
