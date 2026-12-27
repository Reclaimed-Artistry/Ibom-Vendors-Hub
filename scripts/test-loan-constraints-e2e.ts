/**
 * The loan_repayments status CHECK, validated against PRODUCTION's constraint
 * set rather than the one these migration files produce.
 *
 * They are not the same, and the difference is expensive. Production carries
 * three CHECK constraints that no migration in this repository creates —
 * `amount_due > 0`, `amount_paid >= 0`, and a status check limited to
 * ('pending','paid','overdue') — added outside the migration history. Migration
 * 0047 guarded its own status constraint with
 * `if not exists (... conname = 'loan_repayments_status_check')`, found
 * production's same-named constraint, and skipped the replacement. The deploy
 * reported success and the bank-transfer flow was still unusable, because every
 * 'awaiting_transfer' insert violated the narrower list.
 *
 * A local database built from these files has no such constraint, so nothing run
 * against PGlite could have caught it. This script reproduces production's real
 * set first, then proves 0048 repairs it, is idempotent, catches a stale check
 * under a different name, and leaves constraints it was not asked about alone.
 *
 * Needs a database, so it is in `npm test` and not in `build`.
 */
import { readFileSync } from "node:fs";
import { systemDb } from "../src/lib/db";

/**
 * The file's own transaction control has to be removed, and removed wherever it
 * sits in the file rather than only at the top.
 *
 * Anchoring that strip to the start and end of the file silently fails here:
 * this file, like 0047, opens with a block of comments, so an anchored
 * `^begin;` never matches. Anchored that way the opening keyword survives while
 * the closing one is removed, and the migration runs inside a transaction nobody
 * commits. Every read in this script still sees the repair, because they share
 * the pooled connection that holds the open transaction; the assertions pass;
 * and the change is rolled back when the process exits. Stripping both keywords
 * on their own line anywhere in the file is what makes this validate the SQL
 * rather than an illusion of it.
 *
 * `scripts/migrate.ts` had exactly this bug and was fixed to strip globally.
 * It is not merely cosmetic there: a surviving inner `commit;` — which 0033 and
 * 0049 both had, because each closes with a comment footer — committed the
 * wrapper transaction in the middle of the file, leaving the `schema_migrations`
 * bookkeeping row to be inserted outside any transaction.
 */

const SQL = readFileSync("supabase/migrations/0048_loan_repayment_status_constraint.sql", "utf8")
  .replace(/^\s*(?:begin|commit)\s*;\s*$/gim, "");

async function states() {
  const rows = await systemDb.query<{ conname: string; definition: string }>(
    `select conname, pg_get_constraintdef(oid) as definition from pg_constraint
      where conrelid = 'loan_repayments'::regclass and contype = 'c' order by conname`,
  );
  return rows;
}

async function main() {
  let failures = 0;
  const check = (name: string, ok: boolean, detail?: unknown) => {
    if (!ok) failures += 1;
    console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  };

  console.log("\nReproduce production's condition: constraints no migration creates");
  for (const c of await states()) {
    if (c.definition.includes("status")) {
      await systemDb.execute(`alter table loan_repayments drop constraint ${c.conname}`);
    }
  }
  await systemDb.execute(
    `alter table loan_repayments add constraint loan_repayments_status_check
       check (status = ANY (ARRAY['pending','paid','overdue']))`,
  );
  // Production also carries two amount checks that no migration in this
  // repository creates. Reproduce them so this validates against production's
  // real constraint set, not the local one, and so 0048 has to prove it leaves
  // constraints it was not asked about alone.
  //
  // Dropped first if present: PostgreSQL has no `add constraint if not exists`,
  // and a second run of this script would otherwise fail on the constraints the
  // first run added. A validator that only works once is a validator nobody runs.
  for (const name of ["loan_repayments_amount_due_check", "loan_repayments_amount_paid_check"]) {
    const present = await systemDb.maybeOne<{ conname: string }>(
      `select conname from pg_constraint
        where conrelid = 'loan_repayments'::regclass and conname = $1`,
      [name],
    );
    if (present) await systemDb.execute(`alter table loan_repayments drop constraint ${name}`);
  }
  await systemDb.execute(
    `alter table loan_repayments add constraint loan_repayments_amount_due_check check (amount_due > 0)`,
  );
  await systemDb.execute(
    `alter table loan_repayments add constraint loan_repayments_amount_paid_check check (amount_paid >= 0)`,
  );
  let now = await states();
  check("the stale check is in place", now.some((c) => c.definition.includes("'overdue'")), now);
  check("it does not allow awaiting_transfer", !now.some((c) => c.definition.includes("awaiting_transfer")), now);

  console.log("\nRun 0048");
  await systemDb.execute(SQL);
  now = await states();
  const statusCheck = now.find((c) => c.definition.includes("status"));
  check("a status check exists", Boolean(statusCheck), now);
  check("it allows awaiting_transfer", statusCheck?.definition.includes("awaiting_transfer") ?? false, statusCheck);
  check("it allows awaiting_approval", statusCheck?.definition.includes("awaiting_approval") ?? false, statusCheck);
  check("it allows rejected", statusCheck?.definition.includes("rejected") ?? false, statusCheck);
  check("it allows expired", statusCheck?.definition.includes("expired") ?? false, statusCheck);
  check("it still allows pending and paid", (statusCheck?.definition.includes("pending") ?? false) && (statusCheck?.definition.includes("paid") ?? false), statusCheck);
  check("the stale 'overdue' state is gone", !(statusCheck?.definition.includes("'overdue'") ?? false), statusCheck);
  check("exactly one status check remains", now.filter((c) => c.definition.includes("status")).length === 1, now);
  check("the other checks survived", now.length === 5, now.map((c) => c.conname));
  check("the amount_paid check is intact", now.some((c) => c.conname === "loan_repayments_amount_paid_check"), now);
  check("amount_due check intact", now.some((c) => c.conname === "loan_repayments_amount_due_check"), now);
  check("method check intact", now.some((c) => c.conname === "loan_repayments_method_check"), now);
  check("receipt_type check intact", now.some((c) => c.conname === "loan_repayments_receipt_type_check"), now);

  console.log("\nRun 0048 a second time (idempotence)");
  await systemDb.execute(SQL);
  const again = await states();
  check("still exactly one status check", again.filter((c) => c.definition.includes("status")).length === 1, again);
  check("and the same five constraints", again.length === 5, again.map((c) => c.conname));

  console.log("\nA differently-named stale check is caught too");
  await systemDb.execute(`alter table loan_repayments drop constraint loan_repayments_status_check`);
  await systemDb.execute(
    `alter table loan_repayments add constraint some_other_name
       check (status in ('pending','paid'))`,
  );
  await systemDb.execute(SQL);
  const renamed = await states();
  check("the odd-named stale check was dropped", !renamed.some((c) => c.conname === "some_other_name"), renamed);
  check("and replaced by the six-state list", renamed.some((c) => c.definition.includes("awaiting_transfer")), renamed);
  check("still exactly five constraints", renamed.length === 5, renamed.map((c) => c.conname));

  /**
   * Leave the local database holding the constraint the rest of the suite needs.
   * Without this a failed run here silently breaks test-loan-transfer-e2e next in
   * the chain, and the failure surfaces as an unrelated insert violation.
   */
  console.log("\nRestore the six-state check for the tests that run next");
  await systemDb.execute(SQL);
  const restored = (await states()).find((c) => c.definition.includes("status"));
  check(
    "the database is left with the six-state check",
    (restored?.definition.includes("awaiting_transfer") ?? false),
    restored,
  );

  console.log(failures === 0 ? "\n✅ 0048 repairs the constraint and is idempotent" : `\n❌ ${failures} check(s) failed`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
