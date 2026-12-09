/**
 * Safe backup helper for TiDB Cloud.
 * Never overwrites or deletes customer / payment rows.
 *
 * Set DATABASE_URL, then:
 *   npm run db:backup
 *
 * Requires the mysql client (mysqldump) on PATH, or export from TiDB Cloud Console → Data → Backup.
 */
import { existsSync, mkdirSync, writeFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envFile = join(root, ".env");
if (existsSync(envFile)) {
  const text = (await import("fs")).readFileSync(envFile, "utf8");
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^"|"$/g, "");
  }
}

const url = process.env.DATABASE_URL || "";
if (!url.startsWith("mysql://")) {
  console.error("DATABASE_URL must be a TiDB Cloud mysql:// connection string.");
  process.exit(1);
}

const outDir = join(root, "backups");
mkdirSync(outDir, { recursive: true });
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const dest = join(outDir, `tidb-${stamp}.sql`);

const u = new URL(url.replace(/^mysql:\/\//, "http://"));
const user = decodeURIComponent(u.username);
const pass = decodeURIComponent(u.password);
const host = u.hostname;
const port = u.port || "4000";
const db = u.pathname.replace(/^\//, "").split("?")[0];

const dump = spawnSync(
  "mysqldump",
  ["-h", host, "-P", port, "-u", user, `-p${pass}`, "--ssl-mode=REQUIRED", "--single-transaction", "--routines", db],
  { encoding: "utf8", maxBuffer: 50 * 1024 * 1024 },
);

if (dump.error || dump.status !== 0) {
  writeFileSync(
    join(outDir, `BACKUP-INSTRUCTIONS-${stamp}.txt`),
    `mysqldump was not available or failed (${dump.stderr || dump.error || "unknown"}).

Take a verified backup from TiDB Cloud Console before any destructive change:
1. Open the cluster → Backup / Import
2. Create a snapshot
3. Do not drop tables that hold customers, subscriptions, payments, or tiffin_transactions

Connection used: ${user}@${host}:${port}/${db}
`,
  );
  console.log("mysqldump not used. Instructions written under backups/. Export from TiDB Cloud Console instead.");
  process.exit(0);
}

writeFileSync(dest, dump.stdout);
console.log("TiDB dump written to", dest);
console.log("Keep this file before switching clusters or running migrations. Do not delete live customer or payment rows.");
