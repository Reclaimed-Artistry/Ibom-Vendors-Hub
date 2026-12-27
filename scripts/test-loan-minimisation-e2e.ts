/**
 * Loan data-minimisation guard (migration 0049), against a real database.
 *
 * `scripts/test-compliance.ts` proves the migration *text* drops NOT NULL on the
 * fifteen optional sensitive fields and adds the consent columns. Text is not
 * behaviour. This suite proves the database actually changed, by:
 *
 *   1. reproducing production's pre-0049 condition (all fifteen NOT NULL, no
 *      consent columns) and showing an application that leaves them blank is
 *      genuinely refused — so the "after" state is measured against a real
 *      failure, not an assumed one;
 *   2. running 0049 and showing the same insert then succeeds with all fifteen
 *      stored as NULL;
 *   3. reading the consistency constraint's **definition** out of the catalogue
 *      rather than trusting its name, because a guard on a constraint's name
 *      proves existence and not content — 0047 once silently no-opped against a
 *      narrower production constraint that happened to share its name;
 *   4. proving the constraint actually rejects both inconsistent shapes;
 *   5. running 0049 a second time for idempotence.
 *
 * It leaves the database in the post-0049 state, which is the state production
 * will be in after `vercel-build`, so whatever runs next sees reality.
 *
 * Both transaction keywords are stripped, everywhere they sit on their own line
 * rather than only at the top of the file: stripped one way only, the migration
 * runs inside a transaction nobody commits, every read in this process still sees
 * the change through the pooled connection, the assertions pass, and it is all
 * rolled back on exit — a suite that proves nothing.
 */
import { existsSync, readFileSync } from "node:fs";
import { systemDb } from "../src/lib/db";

const MIGRATION = "supabase/migrations/0049_loan_optional_sensitive_fields.sql";
const SQL = readFileSync(MIGRATION, "utf8").replace(/^\s*(?:begin|commit)\s*;\s*$/gim, "");

const TEST_DOMAIN = "%@loan-minimisation-test.local";

/** The fifteen answers that became optional: five fields across three people. */
const SENSITIVE_COLUMNS = ["native_of", "religion", "worship_with", "post_position", "church_address"].flatMap(
  (field) => [field, `surety1_${field}`, `surety2_${field}`],
);

const CONSENT_CONSTRAINT = "loan_applications_sensitive_consent_consistent";

async function nullableState(): Promise<Record<string, string>> {
  const rows = await systemDb.query<{ column_name: string; is_nullable: string }>(
    `select column_name, is_nullable
       from information_schema.columns
      where table_schema = 'public'
        and table_name = 'loan_applications'
        and column_name = any($1::text[])`,
    [SENSITIVE_COLUMNS],
  );
  return Object.fromEntries(rows.map((row) => [row.column_name, row.is_nullable]));
}

async function consentColumns(): Promise<Array<{ column_name: string; column_default: string | null; is_nullable: string }>> {
  return systemDb.query(
    `select column_name, column_default, is_nullable
       from information_schema.columns
      where table_schema = 'public'
        and table_name = 'loan_applications'
        and column_name in ('sensitive_consent', 'sensitive_consent_at')
      order by column_name`,
  );
}

async function constraintDefinition(): Promise<string | null> {
  const row = await systemDb.maybeOne<{ definition: string }>(
    `select pg_get_constraintdef(oid) as definition
       from pg_constraint
      where conrelid = 'loan_applications'::regclass
        and conname = $1`,
    [CONSENT_CONSTRAINT],
  );
  return row?.definition ?? null;
}

/**
 * Insert an application that supplies every compulsory field and leaves all
 * fifteen sensitive ones out entirely — exactly what a borrower who declines to
 * share their religion submits. Returns the new id, or the Postgres error.
 */
async function insertWithoutSensitiveData(borrowerId: string): Promise<{ id: string } | { code: string; column: string | null }> {
  try {
    const row = await systemDb.one<{ id: string }>(
      `insert into loan_applications (
         user_id, user_role, full_name, lga, state, residential_address, phone_1,
         id_number, sex, date_of_birth, occupation,
         surety1_title, surety1_full_name, surety1_family, surety1_lga, surety1_state,
         surety1_address, surety1_phone_1, surety1_id_number, surety1_sex, surety1_date_of_birth,
         surety1_occupation,
         surety2_title, surety2_full_name, surety2_family, surety2_lga, surety2_state,
         surety2_address, surety2_phone_1, surety2_id_number, surety2_sex, surety2_date_of_birth,
         surety2_occupation,
         loan_amount_figures, loan_amount_words, interest_rate_monthly, repayment_frequency,
         loan_type, duration_months, status
       ) values (
         $1,'customer','Declined Sensitive','Uyo','Akwa Ibom','1 Test St','09000000010',
         'ID10','male','1990-01-01','Trader',
         'Mr','S One','Fam','Uyo','Akwa Ibom',
         '2 St','09000000011','ID11','male','1988-01-01',
         'Trader',
         'Mrs','S Two','Fam','Uyo','Akwa Ibom',
         '3 St','09000000012','ID12','female','1992-01-01',
         'Trader',
         100000,'One hundred thousand',10,'monthly',
         'pure_loan',4,'pending'
       ) returning id`,
      [borrowerId],
    );
    return { id: row.id };
  } catch (error) {
    const failure = error as { code?: string; column?: string; message?: string };
    return { code: failure.code ?? "unknown", column: failure.column ?? null };
  }
}

async function main() {
  let failures = 0;
  const check = (name: string, ok: boolean, detail?: unknown) => {
    if (!ok) failures += 1;
    console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  };

  console.log(`\nMigration under test: ${MIGRATION}`);
  check("the migration file exists", existsSync(MIGRATION), MIGRATION);

  console.log("\nReproduce production's pre-0049 condition");
  await systemDb.execute(`delete from loan_applications where user_id in (select id from users where email like '${TEST_DOMAIN}')`);
  await systemDb.execute(`delete from users where email like '${TEST_DOMAIN}'`);
  await systemDb.execute(`alter table loan_applications drop constraint if exists ${CONSENT_CONSTRAINT}`);
  await systemDb.execute(`alter table loan_applications drop column if exists sensitive_consent_at`);
  await systemDb.execute(`alter table loan_applications drop column if exists sensitive_consent`);
  for (const column of SENSITIVE_COLUMNS) {
    await systemDb.execute(`alter table loan_applications alter column ${column} set not null`);
    await systemDb.execute(`update loan_applications set ${column} = 'x' where ${column} is null`);
  }
  const before = await nullableState();
  check(
    "all fifteen sensitive columns are NOT NULL, as they are in production today",
    SENSITIVE_COLUMNS.every((column) => before[column] === "NO"),
    before,
  );
  check("the consent columns are absent", (await consentColumns()).length === 0);

  const borrower = await systemDb.one<{ id: string }>(
    `insert into users (email, full_name, password_hash, role, status)
     values ('decliner@loan-minimisation-test.local','Declined Sensitive','x','customer','active') returning id`,
  );

  const refused = await insertWithoutSensitiveData(borrower.id);
  check(
    "an application that leaves all fifteen blank is refused (23502 not_null_violation)",
    "code" in refused && refused.code === "23502",
    refused,
  );
  check(
    "and the refusal names a sensitive column, not an unrelated one",
    "column" in refused && (refused.column ? SENSITIVE_COLUMNS.includes(refused.column) : true),
    refused,
  );

  console.log("\nRun 0049");
  await systemDb.execute(SQL);
  const after = await nullableState();
  check(
    "all fifteen sensitive columns are now nullable",
    SENSITIVE_COLUMNS.every((column) => after[column] === "YES"),
    after,
  );

  const accepted = await insertWithoutSensitiveData(borrower.id);
  check("the identical application is now accepted", "id" in accepted, accepted);

  if ("id" in accepted) {
    const stored = await systemDb.one<Record<string, unknown>>(
      `select ${SENSITIVE_COLUMNS.join(", ")}, sensitive_consent, sensitive_consent_at
         from loan_applications where id = $1`,
      [accepted.id],
    );
    check(
      "every one of the fifteen is stored as NULL, not as an empty string",
      SENSITIVE_COLUMNS.every((column) => stored[column] === null),
      Object.fromEntries(SENSITIVE_COLUMNS.map((column) => [column, stored[column]])),
    );
    check("consent defaults to false", stored.sensitive_consent === false, stored.sensitive_consent);
    check("and carries no timestamp", stored.sensitive_consent_at === null, stored.sensitive_consent_at);
  }

  const columns = await consentColumns();
  check("both consent columns were added", columns.length === 2, columns.map((c) => c.column_name));
  check(
    "sensitive_consent defaults to false, so rows written before 0049 are not retroactively marked as consented",
    columns.some((c) => c.column_name === "sensitive_consent" && c.column_default === "false" && c.is_nullable === "NO"),
    columns,
  );

  // The definition, not the name: a same-named but narrower constraint on
  // production would pass a name check and enforce something else entirely.
  const definition = await constraintDefinition();
  check("the consistency constraint exists", definition !== null, definition);
  check(
    "and its definition binds the flag to the timestamp both ways",
    (definition ?? "").includes("sensitive_consent")
    && (definition ?? "").includes("sensitive_consent_at")
    && /IS NOT NULL/i.test(definition ?? ""),
    definition,
  );

  console.log("\nThe consistency constraint actually rejects both inconsistent shapes");
  if ("id" in accepted) {
    for (const [label, sql] of [
      ["consent true with no timestamp", `update loan_applications set sensitive_consent = true, sensitive_consent_at = null where id = $1`],
      ["a timestamp with consent false", `update loan_applications set sensitive_consent = false, sensitive_consent_at = now() where id = $1`],
    ] as const) {
      let code = "no-error";
      try {
        await systemDb.execute(sql, [accepted.id]);
      } catch (error) {
        code = (error as { code?: string }).code ?? "unknown";
      }
      check(`${label} is refused (23514 check_violation)`, code === "23514", { code });
    }
    await systemDb.execute(
      `update loan_applications set sensitive_consent = true, sensitive_consent_at = now() where id = $1`,
      [accepted.id],
    );
    const consented = await systemDb.one<{ sensitive_consent: boolean }>(
      `select sensitive_consent from loan_applications where id = $1`,
      [accepted.id],
    );
    check("a consistent pair is accepted", consented.sensitive_consent === true, consented);
  }

  console.log("\nRun 0049 a second time (idempotence)");
  await systemDb.execute(SQL);
  const twice = await nullableState();
  check(
    "still all fifteen nullable",
    SENSITIVE_COLUMNS.every((column) => twice[column] === "YES"),
    twice,
  );
  const definitions = await systemDb.query<{ conname: string }>(
    `select conname from pg_constraint
      where conrelid = 'loan_applications'::regclass and conname = $1`,
    [CONSENT_CONSTRAINT],
  );
  check("and still exactly one consistency constraint", definitions.length === 1, definitions);

  /**
   * Leave the database in the post-0049 state — the state production will be in
   * once `vercel-build` runs — so a suite that follows sees reality rather than
   * the artificial pre-migration condition this one started from.
   */
  console.log("\nClean up this suite's own rows only");
  await systemDb.execute(`delete from loan_applications where user_id in (select id from users where email like '${TEST_DOMAIN}')`);
  await systemDb.execute(`delete from users where email like '${TEST_DOMAIN}'`);
  const left = await nullableState();
  check(
    "the database is left with all fifteen columns nullable",
    SENSITIVE_COLUMNS.every((column) => left[column] === "YES"),
    left,
  );

  console.log(
    failures === 0
      ? "\n✅ 0049 makes all fifteen sensitive loan fields optional at the database, records explicit consent, and is idempotent"
      : `\n❌ ${failures} check(s) failed`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

