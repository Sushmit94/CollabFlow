import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Minimal .env loader so the server, Prisma Client, and seed script pick up the
// monorepo root .env without pulling in dotenv. Existing process env vars win.
function loadEnvFile(path: string) {
  if (!existsSync(path)) return;
  for (const rawLine of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let value = line.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const here = dirname(fileURLToPath(import.meta.url));
// Works from apps/server/src (dev) and apps/server/dist (build), plus cwd.
for (const candidate of [
  resolve(here, '../.env'),
  resolve(here, '../../.env'),
  resolve(here, '../../../.env'),
  resolve(process.cwd(), '.env'),
]) {
  loadEnvFile(candidate);
}
