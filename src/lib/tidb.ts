/**
 * RASOI MESS persists only on TiDB Cloud (MySQL protocol).
 * SQLite, PostgreSQL, Neon, Supabase Database, and Firebase are not allowed as the primary store.
 */
export function assertTidbUrl(url?: string) {
  if (!url || !url.trim()) {
    throw new Error(
      "DATABASE_URL is missing. Paste the TiDB Cloud connection string (mysql://…:4000/…?sslaccept=strict) into .env.",
    );
  }
  const lower = url.toLowerCase();
  if (
    lower.startsWith("file:") ||
    lower.includes("sqlite") ||
    lower.startsWith("postgres") ||
    lower.startsWith("postgresql")
  ) {
    throw new Error(
      "Invalid DATABASE_URL. RASOI MESS uses TiDB Cloud only — not SQLite, PostgreSQL, Neon, or Supabase Database.",
    );
  }
  if (!lower.startsWith("mysql://")) {
    throw new Error("DATABASE_URL must be a mysql:// TiDB Cloud connection string.");
  }
}

export function tidbConnectionInfo(url: string) {
  try {
    const u = new URL(url.replace(/^mysql:\/\//, "http://"));
    return { host: u.hostname, port: u.port || "4000", database: u.pathname.replace(/^\//, "").split("?")[0] };
  } catch {
    return { host: "unknown", port: "4000", database: "unknown" };
  }
}
