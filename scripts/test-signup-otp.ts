/**
 * Signup one-time-code lifecycle (migration 0051), against a real database.
 *
 * `scripts/test-compliance.ts` proves the *source* keeps the gate: registration
 * writes no session, the code is compared before the cookie is set, the code is
 * stored hashed. Text is not behaviour. This suite proves the machinery actually
 * works, because every one of these properties fails silently in a way a reader
 * would not notice:
 *
 *   1. the CHECK constraint is read out of the catalogue by **definition**, not by
 *      name — a rename that silently no-ops is exactly how 0047 once passed
 *      against a narrower production constraint;
 *   2. the plaintext code appears nowhere in the stored row, and the code cannot
 *      be used as the lookup key (the challenge is a separate secret, so a leaked
 *      code cannot be replayed against a different pending signup);
 *   3. one account's challenge never resolves to another account;
 *   4. the attempt limit really destroys the code, and the counter lives in the
 *      row so it survives the instance rotation of a serverless deployment;
 *   5. a spent or expired code stops resolving;
 *   6. the resend cooldown really blocks, and rotating produces a code the old one
 *      no longer matches.
 *
 * Run against PGlite: `npm run dev:db` first, then `npm run test:signup-otp`.
 */
import { createHash, randomUUID } from "node:crypto";
import { systemDb } from "../src/lib/db";
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_SECONDS,
  consumeSignupOtp,
  createSignupOtp,
  findPendingSignup,
  generateChallenge,
  generateOtpCode,
  isValidOtpFormat,
  maskEmail,
  otpCodeMatches,
  registerOtpFailure,
  rotateSignupOtp,
} from "../src/lib/otp";
import { OTP_LENGTH } from "../src/lib/otp-config";

const TEST_DOMAIN = "%@signup-otp-test.local";
const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");
const CONSTRAINT = "auth_tokens_type_check";

async function main() {
  let failures = 0;
  const check = (name: string, ok: boolean, detail?: unknown) => {
    if (!ok) failures += 1;
    console.log(`  ${ok ? "✓" : "✗"} ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`);
  };

  const cleanup = async () => {
    await systemDb.execute(`delete from users where email like '${TEST_DOMAIN}'`);
  };
  const makeUser = async () => {
    const email = `otp-${randomUUID().slice(0, 8)}@signup-otp-test.local`;
    const row = await systemDb.one<{ id: string }>(
      `insert into users (email, password_hash, full_name, role, status)
       values ($1, 'x', $2, 'customer', 'active') returning id`,
      [email, `Test Person ${email.slice(4, 8)}`],
    );
    return { id: row.id, email, name: `Test Person ${email.slice(4, 8)}` };
  };

  await cleanup();

  /* ---------------------------------------------------------------------- */
  console.log("\n1. Migration 0051 changed the database, not just the file");

  const def = await systemDb.maybeOne<{ def: string }>(
    `select pg_get_constraintdef(oid) as def
       from pg_constraint
      where conrelid = 'public.auth_tokens'::regclass and conname = $1`,
    [CONSTRAINT],
  );
  check("the CHECK constraint still exists under its real name", Boolean(def), CONSTRAINT);
  for (const type of ["verify_email", "reset_password", "email_change", "signup_otp"]) {
    check(`its definition allows '${type}'`, Boolean(def?.def.includes(`'${type}'`)), def?.def);
  }

  const indexRow = await systemDb.maybeOne<{ indexdef: string }>(
    `select indexdef from pg_indexes where tablename = 'auth_tokens' and indexname = 'auth_tokens_pending_signup_idx'`,
  );
  check("the pending-signup index exists", Boolean(indexRow), "auth_tokens_pending_signup_idx");
  check(
    "and it is partial over unused, unexpired signup codes",
    Boolean(indexRow?.indexdef.includes("signup_otp") && /used_at is null/i.test(indexRow?.indexdef ?? "")),
    indexRow?.indexdef,
  );

  /* ---------------------------------------------------------------------- */
  console.log("\n2. Code shape");

  const samples = Array.from({ length: 400 }, () => generateOtpCode());
  check(`every generated code is exactly ${OTP_LENGTH} digits`, samples.every((code) => new RegExp(`^\\d{${OTP_LENGTH}}$`).test(code)), samples.slice(0, 5));
  check("codes are not all identical", new Set(samples).size > 50, new Set(samples).size);
  check("zero-padding is preserved", samples.every((code) => code.length === OTP_LENGTH));
  check("a 5-digit string is rejected", !isValidOtpFormat("12345"));
  check("a 7-digit string is rejected", !isValidOtpFormat("1234567"));
  check("letters are rejected", !isValidOtpFormat("12a456"));
  check("a well-formed code is accepted", isValidOtpFormat("000123"));
  check("the challenge is not a short guessable string", generateChallenge().length >= 32);
  check("the address is masked for display", maskEmail("someone@example.com") === "so*****@example.com", maskEmail("someone@example.com"));
  check("masking hides the middle of the local part", maskEmail("abcdef@example.com") === "ab****@example.com", maskEmail("abcdef@example.com"));
  check("masking still changes a two-character local part", maskEmail("ab@example.com") !== "ab@example.com", maskEmail("ab@example.com"));

  /* ---------------------------------------------------------------------- */
  console.log("\n3. The stored row holds no plaintext code, and the code is not the key");

  const alice = await makeUser();
  const first = await createSignupOtp({ userId: alice.id, email: alice.email, name: alice.name, next: "/checkout" });
  check("the code is 6 digits", isValidOtpFormat(first.code), first.code);

  const stored = await systemDb.one<{ payload: Record<string, unknown>; token_hash: string; type: string }>(
    `select payload, token_hash, type from auth_tokens where user_id = $1 and type = 'signup_otp' order by created_at desc limit 1`,
    [alice.id],
  );
  check("the row is typed signup_otp", stored.type === "signup_otp", stored.type);
  check("the payload stores a code hash", typeof stored.payload.code_hash === "string" && (stored.payload.code_hash as string).length === 64);
  check("the payload does not store the code itself", !JSON.stringify(stored.payload).includes(first.code), stored.payload);
  check(
    "the lookup key hashes the challenge, and NOT the code",
    stored.token_hash === sha256(first.challenge) && stored.token_hash !== sha256(first.code),
    { token_hash: stored.token_hash, challenge: sha256(first.challenge), code: sha256(first.code) },
  );
  check("attempts start at zero", stored.payload.attempts === 0, stored.payload.attempts);
  check("the redirect target survives in the payload", stored.payload.next === "/checkout", stored.payload.next);

  const byChallenge = await findPendingSignup(first.challenge);
  check("the challenge resolves to the pending signup", byChallenge?.userId === alice.id, byChallenge);
  check("and carries the address to be verified", byChallenge?.email === alice.email);
  const byCode = await findPendingSignup(first.code);
  check("the code itself is NOT a valid lookup key", byCode === null, byCode);
  check("an unknown challenge resolves to nothing", (await findPendingSignup(generateChallenge())) === null);
  check("a missing challenge resolves to nothing", (await findPendingSignup(null)) === null);
  check("the correct code matches its hash", otpCodeMatches(first.code, byChallenge!.codeHash));
  check("a wrong code does not", !otpCodeMatches("999999" === first.code ? "000000" : "999999", byChallenge!.codeHash));
  check("a malformed stored hash fails closed rather than throwing", !otpCodeMatches(first.code, "not-hex"));

  /* ---------------------------------------------------------------------- */
  console.log("\n4. One account's challenge never opens another's");

  const bob = await makeUser();
  const bobs = await createSignupOtp({ userId: bob.id, email: bob.email, name: bob.name });
  const resolvedAlice = await findPendingSignup(first.challenge);
  const resolvedBob = await findPendingSignup(bobs.challenge);
  check("Alice's challenge still resolves to Alice", resolvedAlice?.userId === alice.id, resolvedAlice?.userId);
  check("Bob's challenge resolves to Bob", resolvedBob?.userId === bob.id, resolvedBob?.userId);
  check("Bob's correct code does not satisfy Alice's challenge", !otpCodeMatches(bobs.code, resolvedAlice!.codeHash) || bobs.code === first.code);

  /* ---------------------------------------------------------------------- */
  console.log("\n5. The attempt limit destroys the code");

  const carol = await makeUser();
  const carolOtp = await createSignupOtp({ userId: carol.id, email: carol.email, name: carol.name });
  const wrongCode = carolOtp.code === "000000" ? "111111" : "000000";
  let destroyedAt: number | null = null;
  for (let attempt = 1; attempt <= OTP_MAX_ATTEMPTS; attempt += 1) {
    const pending = await findPendingSignup(carolOtp.challenge);
    if (!pending) {
      destroyedAt = attempt;
      break;
    }
    check(`guess ${attempt} is refused`, !otpCodeMatches(wrongCode, pending.codeHash));
    const remaining = await registerOtpFailure(pending);
    if (remaining === null) destroyedAt = attempt;
  }
  check(`the code is destroyed on guess ${OTP_MAX_ATTEMPTS}`, destroyedAt === OTP_MAX_ATTEMPTS, destroyedAt);
  check("a destroyed code no longer resolves", (await findPendingSignup(carolOtp.challenge)) === null);
  const carolRow = await systemDb.one<{ used_at: string | null }>(
    `select used_at from auth_tokens where user_id = $1 and type = 'signup_otp' limit 1`,
    [carol.id],
  );
  check("and the row is marked used", carolRow.used_at !== null, carolRow);
  const carolPayload = await systemDb.one<{ payload: { attempts?: number } }>(
    `select payload from auth_tokens where user_id = $1 and type = 'signup_otp' limit 1`,
    [carol.id],
  );
  check(
    "the row recorded every failed guess up to the limit",
    (carolPayload.payload.attempts ?? 0) === OTP_MAX_ATTEMPTS - 1,
    carolPayload.payload,
  );

  /* ---------------------------------------------------------------------- */
  console.log("\n6. A spent code cannot be replayed");

  const dave = await makeUser();
  const daveOtp = await createSignupOtp({ userId: dave.id, email: dave.email, name: dave.name });
  const davePending = await findPendingSignup(daveOtp.challenge);
  check("the code matches before it is spent", otpCodeMatches(daveOtp.code, davePending!.codeHash));
  const spent = await consumeSignupOtp(davePending!);
  check("consuming returns the verified signup", spent.userId === dave.id, spent);
  check("the challenge no longer resolves once spent", (await findPendingSignup(daveOtp.challenge)) === null);
  let replayThrew = false;
  try {
    await consumeSignupOtp(davePending!);
  } catch {
    replayThrew = true;
  }
  check("replaying a spent code throws instead of succeeding", replayThrew);

  /* ---------------------------------------------------------------------- */
  console.log("\n7. An expired code stops resolving");

  const erin = await makeUser();
  const erinOtp = await createSignupOtp({ userId: erin.id, email: erin.email, name: erin.name });
  check("the fresh code resolves", (await findPendingSignup(erinOtp.challenge)) !== null);
  await systemDb.execute(
    `update auth_tokens set expires_at = now() - interval '1 second' where user_id = $1 and type = 'signup_otp'`,
    [erin.id],
  );
  check("and stops resolving once expired", (await findPendingSignup(erinOtp.challenge)) === null);

  /* ---------------------------------------------------------------------- */
  console.log("\n8. Resend is cooled down, and rotating invalidates the old code");

  const frank = await makeUser();
  const frankOtp = await createSignupOtp({ userId: frank.id, email: frank.email, name: frank.name });
  const frankPending = await findPendingSignup(frankOtp.challenge);
  const tooSoon = await rotateSignupOtp(frankPending!);
  check("an immediate resend is refused", tooSoon === null, tooSoon);

  await systemDb.execute(
    `update auth_tokens set created_at = now() - make_interval(secs => $2) where id = $1`,
    [frankPending!.tokenId, OTP_RESEND_COOLDOWN_SECONDS + 1],
  );
  const rotated = await rotateSignupOtp((await findPendingSignup(frankOtp.challenge))!);
  check("a resend after the cooldown issues a new code", Boolean(rotated) && isValidOtpFormat(rotated!), rotated);
  check("the new code differs from the old one", rotated !== frankOtp.code, { rotated, old: frankOtp.code });

  const afterRotate = await findPendingSignup(frankOtp.challenge);
  check("the same challenge still resolves (the cookie is unchanged)", afterRotate !== null);
  check("the old code no longer matches", !otpCodeMatches(frankOtp.code, afterRotate!.codeHash));
  check("the new code matches", otpCodeMatches(rotated!, afterRotate!.codeHash));
  check("the attempt counter is reset by a rotation", afterRotate!.attempts === 0, afterRotate!.attempts);

  /* ---------------------------------------------------------------------- */
  console.log("\n9. An unknown token type is still refused by the database");

  const grace = await makeUser();
  let rejectedUnknown = false;
  try {
    await systemDb.execute(
      `insert into auth_tokens (user_id, type, token_hash, expires_at)
       values ($1, 'not_a_real_type', 'deadbeef', now() + interval '10 minutes')`,
      [grace.id],
    );
  } catch (error) {
    rejectedUnknown = String((error as { code?: string }).code ?? error).includes("23514");
  }
  check("inserting an unlisted type is refused (23514)", rejectedUnknown);

  await cleanup();
  const left = await systemDb.maybeOne<{ n: number }>(
    `select count(*)::int as n from users where email like '${TEST_DOMAIN}'`,
  );
  check("the suite leaves no test users behind", left?.n === 0, left);

  console.log(
    failures === 0
      ? "\n✅ the signup one-time code is hashed at rest, keyed by a separate challenge, isolated per account, attempt-limited, single-use, expiry-bound, and cooled down on resend"
      : `\n❌ ${failures} check(s) failed`,
  );
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
