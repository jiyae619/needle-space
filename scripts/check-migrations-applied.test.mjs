import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { migrationAdds, missingFrom } from "./check-migrations-applied.mjs";

// If the parser misses something a migration adds, the check passes a PR whose
// migration was never run: exactly the 2026-11-07 failure it exists to stop.
describe("check-migrations-applied", () => {
  it("finds every column the photo-mood migration adds", () => {
    const adds = migrationAdds(readFileSync("supabase/migrations/20261105000000_photo_mood.sql", "utf-8"));
    expect(adds).toEqual(["mood", "mood_photos", "mood_photos_at", "mood_tagged_at"].map((name) => ({ kind: "column", table: "cafes", name })));
  });

  it("finds tables and functions, ignores function bodies, comments and other schemas", () => {
    const adds = migrationAdds(`
      create table if not exists public.pipeline_gate_runs (id bigserial primary key);
      -- alter table cafes add column commented_out text;
      create or replace function public.rate_limit_hit(p int) returns boolean language plpgsql as $$
      begin alter table cafes add column inside_body text; return true; end $$;
      alter table storage.objects add column not_ours text;
      alter table cafes add column if not exists a text, add column b int;
    `);
    expect(adds).toEqual([
      { kind: "table", name: "pipeline_gate_runs" },
      { kind: "column", table: "cafes", name: "a" },
      { kind: "column", table: "cafes", name: "b" },
      { kind: "function", name: "rate_limit_hit" },
    ]);
  });

  it("reports what the live schema lacks", () => {
    const spec = { definitions: { cafes: { properties: { mood: {} } } }, paths: { "/rpc/match_cafes": {} } };
    const adds = [
      { kind: "column", table: "cafes", name: "mood" },
      { kind: "column", table: "cafes", name: "fake" },
      { kind: "column", table: "nope", name: "x" },
      { kind: "table", name: "cafes" },
      { kind: "function", name: "match_cafes" },
      { kind: "function", name: "missing_fn" },
    ];
    expect(missingFrom(spec, adds).map((m) => m.name)).toEqual(["fake", "x", "missing_fn"]);
  });
});
