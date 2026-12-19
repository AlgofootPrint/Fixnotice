// Minimal .env loader for the CLI scripts (no dependency). Looks in the project and its parent.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export function loadEnv() {
  for (const dir of [process.cwd(), path.dirname(process.cwd())]) {
    for (const f of [".env.local", ".env"]) {
      const p = path.join(dir, f);
      if (!existsSync(p)) continue;
      for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
        const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
        if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  }
}
