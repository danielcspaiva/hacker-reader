import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(
  new URL("../../scripts/app-version.mjs", import.meta.url)
);

test("every native project and manifest carries the same version and build", () => {
  // Exits non-zero, and so throws, on any mismatch.
  const output = execFileSync(process.execPath, [script], { encoding: "utf8" });
  assert.match(output, /ExpoWidgetsTarget\/Info\.plist/);
});
