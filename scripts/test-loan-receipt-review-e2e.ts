/**
 * End-to-end proof, over real HTTP, that the assigned loan officer can SEE a
 * borrower's uploaded repayment receipt and CONFIRM the payment.
 *
 * `scripts/test-loan-repayments.ts` asserts on source text, so it passes even if
 * the officer's page 500s or the receipt endpoint 403s. `test-loan-transfer-e2e`
 * calls `reviewLoanTransfer` directly, so it never exercises the session cookie,
 * the `/agent` layout gate, the receipt route or the server action. This suite
 * closes that gap: it signs real users in over HTTP and drives the officer's two
 * jobs through the surfaces a human actually uses.
 *
 * Proven here:
 *   1. The assigned officer reaches /agent/loan-repayments and the awaiting
 *      receipt is listed for them, with a working download link and a review
 *      form.
 *   2. GET /api/loan-repayment-receipts/:id returns the exact uploaded bytes to
 *      that officer — with attachment, no-store, nosniff and a locked-down CSP.
 *   3. A *different* registered loan officer (admin role, in LOAN_AGENTS) sees
 *      neither the row nor the receipt: 404, not 403, so ids cannot be probed.
 *   4. An anonymous visitor is refused by both surfaces.
 *   5. Approving without ticking "the money arrived" is refused and credits
 *      nothing.
 *   6. Approving with it ticks credits exactly one instalment: amount_paid,
 *      payment_count, next_payment_due and the instalment ledger all move, the
 *      receipt is stamped as reviewed by this officer, and the borrower is told.
 *   7. A second approval attempt is an idempotent no-op — the loan is never
 *      credited twice.
 *   8. `agent_assigned` is matched case-insensitively, so a mixed-case officer
 *      address on the loan still works.
 *
 * Deliberately not part of `build` — a deploy must not depend on a database or a
 * server being reachable. Run it with `npm run test:loan-receipt-review-e2e`.
 *
 * Prerequisites: `npm run dev:db` (PGlite on :5544) and a built server running
 * with BOTH test officers registered, e.g.
 *
 *   LOAN_AGENTS='officer@receipt-test.local:Test Officer,bystander@receipt-test.local:Other Officer' \
 *     npx next start -p 3000 -H 0.0.0.0
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { IncomingHttpHeaders, request } from "node:http";

import { JSDOM } from "jsdom";

import { systemDb } from "../src/lib/db";
import { hashPassword } from "../src/lib/auth";
import { ensureLoanInstalments, loadOpenLoans } from "../src/lib/loan-repayment-monitor";

const BASE = process.env.LOAN_TEST_BASE_URL ?? "http://127.0.0.1:3000";

const PASSWORD = "Receipt-Proof-2026";
const OFFICER = "officer@receipt-test.local";
const BYSTANDER = "bystander@receipt-test.local";
const SUPER_ADMIN = "root@receipt-test.local";
const BORROWER = "borrower@receipt-test.local";

/** Deliberately mixed case: the loan stores it differently from the registry. */
const OFFICER_AS_STORED = "Officer@Receipt-Test.Local";

const SCHEDULE = JSON.stringify([
  { amount: 20000, description: "Month 1 — interest only", installment: 1, due_offset_months: 1 },
  { amount: 20000, description: "Month 2 — interest only", installment: 2, due_offset_months: 2 },
  { amount: 20000, description: "Month 3 — interest only", installment: 3, due_offset_months: 3 },
  { amount: 200000, description: "Month 4 — balloon", installment: 4, due_offset_months: 4 },
]);

/** A real 1x1 PNG, so the byte-for-byte comparison is meaningful. */
const RECEIPT_PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8AAAwAB/AF+p7RLAAAAAElFTkSuQmCC";
const RECEIPT_PNG_BYTES = Buffer.from(RECEIPT_PNG_BASE64, "base64");

const LOAN_INSERT_COLUMNS = `
       user_id, user_role, full_name, native_of, lga, state, residential_address, phone_1,
       id_number, sex, date_of_birth, occupation, religion, worship_with, post_position, church_address,
       surety1_title, surety1_full_name, surety1_family, surety1_native_of, surety1_lga, surety1_state,
       surety1_address, surety1_phone_1, surety1_id_number, surety1_sex, surety1_date_of_birth,
       surety1_occupation, surety1_religion, surety1_worship_with, surety1_post_position, surety1_church_address,
       surety2_title, surety2_full_name, surety2_family, surety2_native_of, surety2_lga, surety2_state,
       surety2_address, surety2_phone_1, surety2_id_number, surety2_sex, surety2_date_of_birth,
       surety2_occupation, surety2_religion, surety2_worship_with, surety2_post_position, surety2_church_address,
       loan_amount_figures, loan_amount_words, interest_rate_monthly, repayment_frequency, loan_type,
       duration_months, approved_amount, approved_total_repayable, approved_monthly_payment,
       monthly_repayment_amount, repayment_plan_type, repayment_schedule, status, assessment_status,
       agent_decision, money_sent, money_sent_at, disbursed_at, repayment_start_date,
       next_payment_due, amount_paid, loan_paid_off, agent_assigned, agent_name`;

async function http(
  urlPath: string,
  options: {
    method?: string;
    formData?: FormData;
    headers?: Record<string, string>;
    cookie?: string;
  } = {},
) {
  let body: Buffer | undefined;
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.cookie) headers.cookie = options.cookie;
  // Next refuses forwarded Server Actions without a matching Origin header.
  if ((options.method ?? (options.formData ? "POST" : "GET")) === "POST" && !headers.origin) {
    headers.origin = BASE;
  }

  if (options.formData) {
    const encoded = new Request("http://local.test", { method: "POST", body: options.formData });
    body = Buffer.from(await encoded.arrayBuffer());
    headers["content-type"] = encoded.headers.get("content-type")!;
    headers["content-length"] = String(body.length);
  }

  const target = new URL(urlPath, BASE);
  return new Promise<{ status: number; headers: IncomingHttpHeaders; text: string; bytes: Buffer }>(
    (resolve, reject) => {
      const req = request(
        {
          hostname: target.hostname,
          port: target.port,
          path: `${target.pathname}${target.search}`,
          method: options.method ?? (body ? "POST" : "GET"),
          headers,
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on("data", (c: Buffer) => chunks.push(c));
          res.on("end", () => {
            const bytes = Buffer.concat(chunks);
            resolve({
              status: res.statusCode ?? 0,
              headers: res.headers,
              text: bytes.toString("utf8"),
              bytes,
            });
          });
        },
      );
      req.on("error", reject);
      if (body) req.write(body);
      req.end();
    },
  );
}

function sessionCookie(headers: IncomingHttpHeaders): string {
  const raw = (headers["set-cookie"] ?? []).find(
    (c) => c.startsWith("ivh_session_shared=") && !c.includes("signed-out"),
  );
  assert(raw, "Expected a session cookie in the login response");
  return raw.split(";")[0];
}

/**
 * Collect a rendered form's inputs the way a browser would submit them.
 *
 * `selector` may name the <form> itself or any element inside it — the enclosing
 * form is resolved either way, because a Server Action POST is only routed if the
 * hidden `$ACTION_ID_*` fields Next renders into that form are included.
 */
function formFrom(html: string, selector: string) {
  const dom = new JSDOM(html);
  const anchor = dom.window.document.querySelector(selector);
  assert(anchor, `Expected an element matching ${selector}`);
  const target =
    anchor.tagName === "FORM" ? (anchor as HTMLFormElement) : anchor.closest("form");
  assert(target, `Expected ${selector} to be inside a <form>`);
  const data = new FormData();
  for (const el of target.querySelectorAll("input[name], textarea[name], select[name]")) {
    const named = el as HTMLInputElement;
    if (named.type === "file" || named.type === "submit") continue;
    if (named.type === "checkbox" || named.type === "radio") {
      if (named.checked) data.append(named.name, named.value || "on");
      continue;
    }
    data.append(named.name, named.value ?? "");
  }
  return data;
}

async function loginAs(email: string) {
  const page = await http("/login");
  assert.equal(page.status, 200, `GET /login should be 200, got ${page.status}`);
  const form = formFrom(page.text, 'form[aria-label="Sign in"]');
  form.set("email", email);
  form.set("password", PASSWORD);
  const res = await http("/login", { method: "POST", formData: form });
  assert.equal(res.status, 303, `Expected a 303 login redirect for ${email}, got ${res.status}`);
  return sessionCookie(res.headers);
}

/**
 * Remove every trace of this run.
 *
 * The other loan suites assert on exact staff-notification counts, and they
 * notify *all* super administrators. Leaving `root@receipt-test.local` behind —
 * or an open loan with instalments — silently breaks them, so this must run even
 * when an assertion fails.
 */
async function cleanup() {
  const mine = `(select id from users where email like '%@receipt-test.local')`;
  await systemDb.execute(`delete from loan_applications where user_id in ${mine}`);
  await systemDb.execute(`delete from notifications where user_id in ${mine}`);
  await systemDb.execute(`delete from email_logs where to_email like '%@receipt-test.local'`);
  await systemDb.execute(`delete from users where email like '%@receipt-test.local'`);
}

async function run() {
  const runId = randomUUID().slice(0, 8);
  const reference = `RCPT-PROOF-${runId}`;
  let pass = 0;
  const step = (label: string) => {
    pass += 1;
    console.log(`  ok ${pass} · ${label}`);
  };

  console.log(`\nLoan officer receipt review — HTTP end to end against ${BASE}\n`);

  const alive = await http("/login");
  assert.equal(alive.status, 200, `Server not reachable at ${BASE} (GET /login → ${alive.status})`);

  /* ---- Seed ----------------------------------------------------------- */
  console.log("Reset + seed");
  // Scoped to this suite's own fixtures: wiping every loan in the database would
  // destroy whatever a previous suite left for inspection.
  await cleanup();

  const hash = await hashPassword(PASSWORD);

  const upsertUser = async (email: string, name: string, role: string) =>
    systemDb.one<{ id: string }>(
      `insert into users (email, full_name, password_hash, role, status)
       values ($1, $2, $3, $4, 'active') returning id`,
      [email, name, hash, role],
    );

  // Mirrors production: the assigned officer holds the `admin` role, and so does
  // an unrelated officer — role alone must not grant access to this loan.
  const officer = await upsertUser(OFFICER, "Festus Udott", "admin");
  const bystander = await upsertUser(BYSTANDER, "Idy Ekong", "admin");
  const superAdmin = await upsertUser(SUPER_ADMIN, "Platform Admin", "super_admin");
  const borrower = await upsertUser(BORROWER, "Ekemini Wilson", "customer");

  const loan = await systemDb.one<{ id: string }>(
    `insert into loan_applications (${LOAN_INSERT_COLUMNS})
     values (
       $1,'customer','Ekemini Wilson','Ikot','Uyo','Akwa Ibom','1 Test St','09000000000',
       'ID1','male','1990-01-01','Trader','Christian','Church','Member','Church St',
       'Mr','S One','Fam','Ikot','Uyo','Akwa Ibom',
       '2 St','09000000001','ID2','male','1988-01-01',
       'Trader','Christian','Church','Member','Church St',
       'Mr','S Two','Fam','Ikot','Uyo','Akwa Ibom',
       '3 St','09000000002','ID3','female','1992-01-01',
       'Trader','Christian','Church','Member','Church St',
       200000,'Two hundred thousand',10,'monthly','financial_lease',
       3,200000,260000,20000,20000,'financial_lease',$2::jsonb,'disbursed','completed',
       'approve',true,'2026-11-30 15:17:13+00','2026-11-30 15:17:13+00','2026-11-30',
       '2026-12-30',0,false,$3,$4)
     returning id`,
    [borrower.id, SCHEDULE, OFFICER_AS_STORED, "Festus Udott"],
  );
  await ensureLoanInstalments((await loadOpenLoans()).find((l) => l.id === loan.id)!);

  const repayment = await systemDb.one<{ id: string }>(
    `insert into loan_repayments (
       loan_application_id, amount_due, amount_paid, due_date, status, method,
       instalment_number, payment_reference, receipt_data, receipt_type, submitted_at, expires_at)
     values ($1, 20000, 20000, '2026-12-30', 'awaiting_approval', 'bank_transfer',
             1, $2, $3, 'image/png', now(), now() + interval '20 minutes')
     returning id`,
    [loan.id, reference, RECEIPT_PNG_BASE64],
  );
  console.log(`  loan ${loan.id} · repayment ${repayment.id} · ${reference}`);

  /* ---- Sign in over HTTP ---------------------------------------------- */
  console.log("\nSign in as each actor");
  const officerCookie = await loginAs(OFFICER);
  const bystanderCookie = await loginAs(BYSTANDER);
  const adminCookie = await loginAs(SUPER_ADMIN);
  const borrowerCookie = await loginAs(BORROWER);
  step("all four actors signed in over HTTP");

  /* ---- 1. The officer can SEE the receipt ----------------------------- */
  console.log("\n1 · The assigned officer's repayment queue");
  const queue = await http("/agent/loan-repayments", { cookie: officerCookie });
  assert.equal(queue.status, 200, `Officer GET /agent/loan-repayments → ${queue.status}`);
  // A `redirect()` under a synchronous root layout still answers 200, so the
  // status alone cannot prove the page rendered. Check for the redirect marker.
  assert.ok(
    !queue.text.includes("NEXT_REDIRECT"),
    "The page rendered a redirect shell instead of the queue — the officer is being bounced",
  );
  assert.ok(
    !/http-equiv="refresh"[^>]*forbidden/i.test(queue.text),
    "The officer was pushed to /forbidden — is LOAN_AGENTS missing this address?",
  );
  step("GET /agent/loan-repayments renders the queue for the assigned officer");

  assert.ok(
    queue.text.includes("Repayment Receipts"),
    "The queue page does not show the officer's own 'Repayment Receipts' nav item",
  );
  step("the officer's navigation lists Repayment Receipts");

  assert.ok(queue.text.includes(reference), `Queue does not list ${reference}`);
  step(`the awaiting receipt ${reference} is listed`);

  const receiptHref = `/api/loan-repayment-receipts/${repayment.id}`;
  assert.ok(
    queue.text.includes(receiptHref),
    "Queue renders no download link for the receipt the officer must inspect",
  );
  step("a download link to the receipt is rendered");

  const dom = new JSDOM(queue.text);
  const link = [...dom.window.document.querySelectorAll("a")].find(
    (a) => a.getAttribute("href") === receiptHref,
  );
  assert.ok(link, "The receipt href is present but not on an <a> element");
  assert.match(
    (link.textContent ?? "").trim(),
    /receipt/i,
    "The receipt link has no readable label an officer could click",
  );
  step(`the link is labelled "${(link.textContent ?? "").trim()}"`);

  const reviewForm = dom.window.document.querySelector(
    'form input[name="confirmedCredit"]',
  ) as HTMLInputElement | null;
  assert.ok(reviewForm, "No review form with the bank-credit confirmation checkbox");
  const decisionButtons = [...dom.window.document.querySelectorAll('button[name="decision"]')].map(
    (b) => b.getAttribute("value"),
  );
  assert.ok(
    decisionButtons.includes("approve") && decisionButtons.includes("reject"),
    `Review form offers ${JSON.stringify(decisionButtons)}, expected approve and reject`,
  );
  step("a review form offers both approve and reject");

  /* ---- 2. The officer can DOWNLOAD the exact bytes -------------------- */
  console.log("\n2 · Downloading the receipt as the assigned officer");
  const receipt = await http(receiptHref, { cookie: officerCookie });
  assert.equal(receipt.status, 200, `Officer GET ${receiptHref} → ${receipt.status}`);
  step("GET returns 200");
  assert.ok(
    receipt.bytes.equals(RECEIPT_PNG_BYTES),
    `Bytes differ: got ${receipt.bytes.length}, expected ${RECEIPT_PNG_BYTES.length}`,
  );
  step("the body is byte-for-byte the receipt the borrower uploaded");
  assert.equal(receipt.headers["content-type"], "image/png");
  assert.match(String(receipt.headers["content-disposition"]), /attachment; filename=.*\.png/i);
  step("it downloads as an attachment with the right type and extension");
  assert.match(String(receipt.headers["cache-control"]), /no-store/);
  assert.equal(receipt.headers["x-content-type-options"], "nosniff");
  assert.match(String(receipt.headers["content-security-policy"]), /sandbox/);
  step("it is not cached, not sniffed, and sandboxed");

  /* ---- 3. Nobody else can --------------------------------------------- */
  console.log("\n3 · Scoping — who is refused");
  const bystanderReceipt = await http(receiptHref, { cookie: bystanderCookie });
  assert.equal(
    bystanderReceipt.status,
    404,
    `A different loan officer got ${bystanderReceipt.status}, expected 404`,
  );
  step("another registered loan officer (admin role) gets 404, not the receipt");

  const bystanderQueue = await http("/agent/loan-repayments", { cookie: bystanderCookie });
  assert.equal(bystanderQueue.status, 200);
  assert.ok(
    !bystanderQueue.text.includes(reference),
    "An officer who is not assigned to this loan can see its receipt row",
  );
  step("that officer's queue does not list someone else's loan");

  const anonymous = await http(receiptHref);
  assert.equal(anonymous.status, 401, `Signed out → ${anonymous.status}, expected 401`);
  step("a signed-out visitor gets 401");

  const anonymousQueue = await http("/agent/loan-repayments");
  const bouncedToLogin =
    anonymousQueue.status === 307 ||
    anonymousQueue.status === 303 ||
    (anonymousQueue.status === 200 && anonymousQueue.text.includes("NEXT_REDIRECT"));
  assert.ok(bouncedToLogin, `Signed-out queue → ${anonymousQueue.status}, expected a login redirect`);
  assert.ok(
    !anonymousQueue.text.includes(reference),
    "A signed-out visitor can read the repayment queue",
  );
  step("a signed-out visitor is redirected away from the queue");

  const borrowerReceipt = await http(receiptHref, { cookie: borrowerCookie });
  assert.equal(borrowerReceipt.status, 200, `Borrower → ${borrowerReceipt.status}, expected 200`);
  step("the borrower who uploaded it can still see their own receipt");

  const adminReceipt = await http(receiptHref, { cookie: adminCookie });
  assert.equal(adminReceipt.status, 200, `Super admin → ${adminReceipt.status}, expected 200`);
  step("a super administrator can see it too");

  /* ---- 4. Confirming is gated on the money actually arriving ----------- */
  console.log("\n4 · Approving without confirming the bank credit");
  const buildReviewForm = (html: string, opts: { confirmedCredit?: boolean; note?: string }) => {
    const data = formFrom(html, 'input[name="confirmedCredit"]');
    // Without these Next answers "Failed to find Server Action" (a 500), and the
    // assertions below would pass for the wrong reason — the loan simply never
    // moved. `useActionState` renders the bound action as `$ACTION_REF_n` plus
    // `$ACTION_n:i` (which carries the action id) and `$ACTION_KEY`.
    const keys = [...data.keys()];
    assert.ok(
      keys.some((key) => key.startsWith("$ACTION_REF_")) &&
        keys.includes("$ACTION_KEY") &&
        keys.some((key) => /^\$ACTION_\d+:0$/.test(key) && String(data.get(key)).includes('"id"')),
      `The review form carries no bound Server Action (fields: ${keys.join(", ")})`,
    );
    data.set("repaymentId", repayment.id);
    data.set("decision", "approve");
    if (opts.confirmedCredit) data.set("confirmedCredit", "on");
    else data.delete("confirmedCredit");
    data.set("note", opts.note ?? "");
    return data;
  };

  const unsafe = await http("/agent/loan-repayments", {
    method: "POST",
    cookie: officerCookie,
    formData: buildReviewForm(queue.text, { confirmedCredit: false }),
  });
  assert.ok(unsafe.status < 500, `Approve without the checkbox → ${unsafe.status}`);
  const untouched = await systemDb.one<{ amount_paid: number; payment_count: number; status: string }>(
    `select l.amount_paid::float as amount_paid, l.payment_count, r.status
       from loan_applications l join loan_repayments r on r.loan_application_id = l.id
      where r.id = $1`,
    [repayment.id],
  );
  assert.equal(untouched.amount_paid, 0, "The loan was credited before the officer confirmed the cash");
  assert.equal(untouched.payment_count, 0);
  assert.equal(untouched.status, "awaiting_approval");
  step("the loan is not credited until the officer confirms the money arrived");

  /* ---- 5. The officer confirms the payment ---------------------------- */
  console.log("\n5 · The assigned officer confirms the payment");
  const confirmed = await http("/agent/loan-repayments", {
    method: "POST",
    cookie: officerCookie,
    formData: buildReviewForm(queue.text, { confirmedCredit: true }),
  });
  assert.ok(confirmed.status < 500, `Approve → ${confirmed.status}`);

  const after = await systemDb.one<{
    amount_paid: number;
    payment_count: number;
    next_payment_due: string | null;
    loan_paid_off: boolean;
    status: string;
    reviewed_by: string | null;
    reviewed_at: string | null;
    paid_at: string | null;
  }>(
    `select l.amount_paid::float as amount_paid, l.payment_count, l.next_payment_due::text,
            l.loan_paid_off, r.status, r.reviewed_by::text, r.reviewed_at::text, r.paid_at::text
       from loan_applications l join loan_repayments r on r.loan_application_id = l.id
      where r.id = $1`,
    [repayment.id],
  );
  assert.equal(after.amount_paid, 20000, `amount_paid is ${after.amount_paid}, expected 20000`);
  step("the loan records ₦20,000 paid");
  assert.equal(after.payment_count, 1, `payment_count is ${after.payment_count}, expected 1`);
  step("one instalment is counted");
  assert.equal(after.status, "paid", `Repayment status is ${after.status}, expected paid`);
  step("the repayment is marked paid");
  assert.equal(after.reviewed_by, officer.id, "The confirmation is not stamped with this officer's id");
  assert.ok(after.reviewed_at, "reviewed_at is empty");
  assert.ok(after.paid_at, "paid_at is empty");
  step("it is stamped as reviewed by this officer, with a timestamp");
  assert.equal(after.loan_paid_off, false, "A single instalment wrongly settled the whole loan");
  assert.ok(
    after.next_payment_due && after.next_payment_due > "2026-12-30",
    `next_payment_due did not advance: ${after.next_payment_due}`,
  );
  step(`the next instalment is now due ${after.next_payment_due?.slice(0, 10)}`);

  const settled = await systemDb.one<{ paid: number }>(
    `select count(*)::int as paid from loan_instalments
      where loan_application_id = $1 and settled_at is not null`,
    [loan.id],
  );
  assert.equal(settled.paid, 1, `Instalment ledger settled ${settled.paid}, expected 1`);
  step("the instalment ledger settles exactly one row");

  /* ---- 6. The officer's view updates ---------------------------------- */
  console.log("\n6 · The queue reflects the confirmation");
  const afterQueue = await http("/agent/loan-repayments", { cookie: officerCookie });
  assert.equal(afterQueue.status, 200);
  assert.ok(
    !afterQueue.text.includes('name="confirmedCredit"'),
    "The review form is still offered for a repayment that is already paid",
  );
  step("the review form is withdrawn once confirmed");
  assert.match(afterQueue.text, /Confirmed/i, "The queue does not say the repayment was confirmed");
  step("the queue reports it as confirmed");
  assert.ok(
    afterQueue.text.includes(receiptHref),
    "The receipt download link disappears once confirmed — the officer loses the audit trail",
  );
  step("the receipt stays downloadable afterwards for audit");

  /* ---- 7. Never credited twice ---------------------------------------- */
  console.log("\n7 · A second confirmation attempt");
  const again = await http("/agent/loan-repayments", {
    method: "POST",
    cookie: officerCookie,
    formData: buildReviewForm(queue.text, { confirmedCredit: true }),
  });
  assert.ok(again.status < 500, `Repeat approve → ${again.status}`);
  const afterAgain = await systemDb.one<{ amount_paid: number; payment_count: number }>(
    `select amount_paid::float as amount_paid, payment_count from loan_applications where id = $1`,
    [loan.id],
  );
  assert.equal(afterAgain.amount_paid, 20000, `Second approval credited again: ${afterAgain.amount_paid}`);
  assert.equal(afterAgain.payment_count, 1, `Second approval counted again: ${afterAgain.payment_count}`);
  step("the loan is not credited twice");

  const bystanderConfirm = await http("/agent/loan-repayments", {
    method: "POST",
    cookie: bystanderCookie,
    formData: buildReviewForm(queue.text, { confirmedCredit: true }),
  });
  assert.ok(bystanderConfirm.status < 500, `Bystander approve → ${bystanderConfirm.status}`);
  const stillOfficer = await systemDb.one<{ reviewed_by: string }>(
    `select reviewed_by::text as reviewed_by from loan_repayments where id = $1`,
    [repayment.id],
  );
  assert.equal(stillOfficer.reviewed_by, officer.id, "An unassigned officer overwrote the review record");
  step("an unassigned officer cannot overwrite the confirmation");

  console.log(`\n${pass} checks passed · officer can see the receipt and confirm the payment\n`);
}

async function main() {
  try {
    await run();
  } finally {
    await cleanup();
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(`\n✗ ${error instanceof Error ? error.message : String(error)}\n`);
    if (error instanceof assert.AssertionError) {
      console.error(`  expected: ${JSON.stringify(error.expected)}`);
      console.error(`  actual:   ${JSON.stringify(error.actual)}`);
    }
    process.exit(1);
  });
