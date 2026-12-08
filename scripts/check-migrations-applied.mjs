/**
 * Fails when a pull request's migration files add tables, columns or
 * functions that the live Supabase database doesn't have yet.
 *
 * Migrations are run by hand in the Supabase SQL editor, and previews, staging
 * and the daily pipeline all use the live database. Code merged before its
 * migration runs breaks them (2026-11-07: photo mood, PR #35).
 *
 *   node scripts/check-migrations-applied.mjs              # migrations changed vs origin/<base>
 *   node scripts/check-migrations-applied.mjs <file.sql>…  # these files
 *
 * Read-only: one GET of the database's API description (PostgREST's OpenAPI
 * listing), which shows every table, column and function the service role
 * can use. Something missing there is either not created or not granted to
 * service_role; both need the migration run.
 *
 * Limits: it checks that things exist, not that a `create or replace
 * function` carries the new body, and it ignores drops and renames.
 */

import { readFileSync } from "fs";
import { execFileSync } from "child_process";
import { env } from "./_env.mjs";

// What a migration adds: [{ kind: "table"|"column"|"function", table?, name }].
export function migrationAdds(sql) {
  const text = sql
    .replace(/\$(\w*)\$[\s\S]*?\$\1\$/g, "") // function bodies
    .replace(/--.*$/gm, "")
    .toLowerCase();
  const bare = (n) => n.replace(/^public\./, "").replace(/"/g, "");
  const adds = [];
  for (const [, name] of text.matchAll(/create\s+(?:or\s+replace\s+)?(?:table|view)\s+(?:if\s+not\s+exists\s+)?([\w."]+)/g))
    adds.push({ kind: "table", name: bare(name) });
  for (const [, table, body] of text.matchAll(/alter\s+table\s+(?:if\s+exists\s+)?(?:only\s+)?([\w."]+)([^;]*);/g))
    for (const [, col] of body.matchAll(/add\s+column\s+(?:if\s+not\s+exists\s+)?([\w"]+)/g))
      adds.push({ kind: "column", table: bare(table), name: bare(col) });
  for (const [, name] of text.matchAll(/create\s+(?:or\s+replace\s+)?function\s+([\w."]+)/g))
    adds.push({ kind: "function", name: bare(name) });
  // Only the public schema is served to the app; skip storage.*, extensions.* etc.
  return adds.filter((a) => !(a.table ?? a.name).includes("."));
}

// Which of `adds` the live schema (PostgREST OpenAPI document) lacks.
export function missingFrom(spec, adds) {
  const defs = spec.definitions ?? {};
  const paths = spec.paths ?? {};
  return adds.filter((a) =>
    a.kind === "table" ? !defs[a.name]
    : a.kind === "column" ? !defs[a.table]?.properties?.[a.name]
    : !paths[`/rpc/${a.name}`]);
}

function changedMigrations() {
  const base = `origin/${env.GITHUB_BASE_REF || "main"}`;
  const out = execFileSync("git", ["diff", "--name-only", "--diff-filter=AM", `${base}...HEAD`, "--", "supabase/migrations/*.sql"], { encoding: "utf-8" });
  return out.split("\n").filter(Boolean);
}

async function main() {
  const files = process.argv.length > 2 ? process.argv.slice(2) : changedMigrations();
  if (files.length === 0) { console.log("No migration files changed. Nothing to check."); return; }

  const url = env.NEXT_PUBLIC_SUPABASE_URL, key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error("Can't check migrations: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (GitHub repository secrets in CI).");
    process.exit(1);
  }
  const res = await fetch(`${url}/rest/v1/`, { headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: "application/openapi+json" } });
  if (!res.ok) { console.error(`Can't read the live database's schema (HTTP ${res.status}).`); process.exit(1); }
  const spec = await res.json();

  let failed = false;
  for (const file of files) {
    const adds = migrationAdds(readFileSync(file, "utf-8"));
    const missing = missingFrom(spec, adds);
    if (missing.length === 0) { console.log(`✓ ${file}: applied (${adds.length} things checked)`); continue; }
    failed = true;
    const what = missing.map((m) => m.kind === "column" ? `column ${m.table}.${m.name}` : `${m.kind} ${m.name}`).join(", ");
    console.error(`✗ Run ${file} in the Supabase SQL editor before merging.\n  The live database doesn't have: ${what}`);
    if (env.GITHUB_ACTIONS) console.log(`::error file=${file}::Run ${file} in the Supabase SQL editor before merging. Missing: ${what}`);
  }
  if (failed) process.exit(1);
}

if (import.meta.url === `file://${process.argv[1]}`) main();
