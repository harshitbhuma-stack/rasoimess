import { copyFileSync, existsSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const src = join(root, "prisma", "dev.db");
const outDir = join(root, "backups");
const dest = join(outDir, `sqlite-dev-${new Date().toISOString().replace(/[:.]/g, "-")}.db`);

if (!existsSync(src)) {
  console.log("No local SQLite file found at prisma/dev.db — nothing to back up.");
  process.exit(0);
}

mkdirSync(outDir, { recursive: true });
copyFileSync(src, dest);
console.log("SQLite backup written to", dest);
console.log("Import into TiDB only after verifying this copy. Do not delete live customer or payment rows.");
