import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

/**
 * A stand-in `bb` CLI for the board's automation read: it prints the list set
 * with `automations` (or fails after `automations("fail")`) and records its
 * arguments and BB_SERVER_URL. `stub` answers `bb.sdk.system.experimental_cliCommand`.
 */
export function fakeBbCli() {
  const dir = mkdtempSync(join(tmpdir(), "board-bb-cli-"));
  const path = join(dir, "bb");
  writeFileSync(path, '#!/bin/sh\necho "$BB_SERVER_URL $*" > "$0.args"\nexec cat "$0.json"\n');
  chmodSync(path, 0o755);
  const automations = (rows: Array<{ id: string; enabled: boolean }> | "fail") =>
    rows === "fail" ? rmSync(`${path}.json`, { force: true }) : writeFileSync(`${path}.json`, JSON.stringify(rows));
  automations([]);
  return {
    dir,
    automations,
    lastCall: () => readFileSync(`${path}.args`, "utf8").trim(),
    stub: async () => ({ installedPath: path, onPath: false, shadowedBy: null, supported: true }),
    dispose: () => rmSync(dir, { recursive: true, force: true }),
  };
}
