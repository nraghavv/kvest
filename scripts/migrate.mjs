#!/usr/bin/env node
// Kvest migration runner.
// Applies supabase/migrations/*.sql in order, once each, tracked in public.kvest_migrations.
// Runs automatically before `next build` (so a Vercel deploy keeps the database schema current).
// If no database URL is configured, it skips with a warning (unless --required is passed).

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import pg from "pg";

const required = process.argv.includes("--required");
const dir = path.join(process.cwd(), "supabase", "migrations");

const url =
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL;

if (!url) {
  const msg = "[kvest:migrate] No database URL (SUPABASE_DB_URL / POSTGRES_URL_NON_POOLING / DATABASE_URL). Skipping migrations.";
  if (required) {
    console.error(msg);
    process.exit(1);
  }
  console.warn(msg);
  process.exit(0);
}

function connectionConfig(raw) {
  const u = new URL(raw);
  const local = ["localhost", "127.0.0.1"].includes(u.hostname) || u.searchParams.get("sslmode") === "disable";
  // pg treats sslmode=require as verify-full; Supabase poolers use certificates that
  // aren't in Node's default store, so we handle TLS explicitly.
  u.searchParams.delete("sslmode");
  u.searchParams.delete("supa");
  u.searchParams.delete("pgbouncer");
  return {
    connectionString: u.toString(),
    ssl: local ? false : { rejectUnauthorized: false },
    connectionTimeoutMillis: 20000,
  };
}

const client = new pg.Client(connectionConfig(url));

async function main() {
  await client.connect();
  await client.query("select pg_advisory_lock(727001)");
  try {
    await client.query(`create table if not exists public.kvest_migrations (
      name text primary key, checksum text not null, applied_at timestamptz not null default now())`);
    await client.query("alter table public.kvest_migrations enable row level security");

    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();
    const { rows } = await client.query("select name, checksum from public.kvest_migrations");
    const applied = new Map(rows.map((r) => [r.name, r.checksum]));

    for (const file of files) {
      const sql = fs.readFileSync(path.join(dir, file), "utf8");
      const checksum = crypto.createHash("sha256").update(sql).digest("hex");
      if (applied.has(file)) {
        if (applied.get(file) !== checksum) {
          console.warn(`[kvest:migrate] ${file} changed after it was applied — leaving it as is. Add a new migration instead.`);
        }
        continue;
      }
      process.stdout.write(`[kvest:migrate] applying ${file} … `);
      await client.query("begin");
      try {
        await client.query(sql);
        await client.query("insert into public.kvest_migrations (name, checksum) values ($1, $2)", [file, checksum]);
        await client.query("commit");
        console.log("done");
      } catch (err) {
        await client.query("rollback");
        console.log("failed");
        throw err;
      }
    }

    // Bootstrap content admins from ADMIN_EMAILS (comma separated emails and/or usernames)
    const admins = (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean);
    if (admins.length) {
      // new sign-ups with these emails become admins automatically (see handle_new_user)
      await client.query(
        `insert into public.app_settings (key, value) values ('admin_emails', $1)
         on conflict (key) do update set value = excluded.value`,
        [admins.join(",")]
      );
      const hasAuth = await client.query(
        "select 1 from information_schema.tables where table_schema='auth' and table_name='users'"
      );
      if (hasAuth.rowCount) {
        const res = await client.query(
          `insert into public.admin_roles (user_id, role)
           select u.id, 'admin' from auth.users u
           left join public.profiles p on p.id = u.id
           where lower(u.email) = any($1::text[]) or lower(p.username) = any($1::text[])
           on conflict (user_id) do nothing`,
          [admins]
        );
        if (res.rowCount) console.log(`[kvest:migrate] granted admin to ${res.rowCount} user(s)`);
      }
    }
    console.log("[kvest:migrate] database is up to date");
  } finally {
    await client.query("select pg_advisory_unlock(727001)").catch(() => {});
    await client.end();
  }
}

main().catch((err) => {
  console.error("[kvest:migrate] migration failed:", err.message);
  process.exit(1);
});
