/**
 * End-to-end loan lifecycle verification against a running local server & PGlite DB.
 * Usage:
 *   DATABASE_URL=postgres://postgres@127.0.0.1:5544/postgres \
 *   AUTH_SECRET=... \
 *   MONIFY_WEBHOOK_SECRET=test_webhook_secret_123 \
 *   tsx scripts/test-loans-e2e.ts
 */
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import { request, type IncomingHttpHeaders } from "node:http";
import path from "node:path";
import { JSDOM } from "jsdom";
import { hashPassword } from "../src/lib/auth";
import { systemDb } from "../src/lib/db";

const BASE = process.env.LOAN_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const WEBHOOK_SECRET = process.env.MONIFY_WEBHOOK_SECRET ?? "test_webhook_secret_123";

// Minimal valid 1x1 PNG (68 bytes)
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

async function http(
  urlPath: string,
  options: {
    method?: string;
    formData?: FormData;
    json?: unknown;
    headers?: Record<string, string>;
    cookie?: string;
  } = {},
) {
  let body: Buffer | undefined;
  const headers: Record<string, string> = {
    ...(options.headers ?? {}),
  };
  if (options.cookie) headers.cookie = options.cookie;

  if (options.formData) {
    const encoded = new Request("http://local.test", {
      method: "POST",
      body: options.formData,
    });
    body = Buffer.from(await encoded.arrayBuffer());
    headers["content-type"] = encoded.headers.get("content-type")!;
    headers["content-length"] = String(body.length);
  } else if (options.json !== undefined) {
    body = Buffer.from(JSON.stringify(options.json));
    headers["content-type"] = "application/json";
    headers["content-length"] = String(body.length);
  }

  const target = new URL(urlPath, BASE);
  return new Promise<{ status: number; headers: IncomingHttpHeaders; text: string }>((resolve, reject) => {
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
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            text: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

function extractSessionCookie(headers: IncomingHttpHeaders): string | undefined {
  const cookies = headers["set-cookie"] ?? [];
  const raw = cookies.find((c) => c.startsWith("ivh_session_shared=") && !c.includes("signed-out"));
  return raw ? raw.split(";")[0] : undefined;
}

function buildActionForm(html: string, selector = "form") {
  const dom = new JSDOM(html);
  const forms = [...dom.window.document.querySelectorAll(selector)] as HTMLFormElement[];
  const target =
    forms.find((f) => f.querySelector('input[name^="$ACTION_"]')) ?? forms[0];
  assert(target, `Expected form matching ${selector}`);
  const data = new FormData();
  for (const input of target.querySelectorAll("input[name]")) {
    const el = input as HTMLInputElement;
    if (el.type === "file" || el.type === "submit") continue;
    if (el.type === "checkbox" || el.type === "radio") {
      if (el.checked) data.append(el.name, el.value || "on");
      continue;
    }
    data.append(el.name, el.value);
  }
  return data;
}

async function loginAs(email: string, password: string, expectedRedirect?: string) {
  const page = await http("/login");
  assert.equal(page.status, 200);
  const form = buildActionForm(page.text, 'form[aria-label="Sign in"]');
  form.set("email", email);
  form.set("password", password);
  const res = await http("/login", { method: "POST", formData: form });
  assert.equal(res.status, 303, `Expected 303 login redirect for ${email}, got ${res.status}`);
  if (expectedRedirect) {
    assert.equal(res.headers.location, expectedRedirect);
  }
  const cookie = extractSessionCookie(res.headers);
  assert(cookie, `Missing session cookie for ${email}`);
  return cookie;
}

async function main() {
  const runId = randomUUID().slice(0, 8);
  const testCustomerEmail = `loan-customer-${runId}@example.test`;
  const testNonAgentAdminEmail = `non-agent-admin-${runId}@example.test`;
  const password = "LoanTestPassword123!";
  const hash = await hashPassword(password);
  const createdUserIds: string[] = [];
  const uploadedFilesToRemove: string[] = [];
  let createdLoanId: string | null = null;

  try {
    // 1. Public & unauthenticated guard checks
    const home = await http("/");
    assert.equal(home.status, 200);
    assert(home.text.includes('href="/loan"'), "Homepage CTA should link to /loan");
    assert(home.text.includes("Take a loan"), "Homepage should display Take a loan");
    assert(home.text.includes("MONEY STEWARD"), "Footer should mention MONEY STEWARD");

    const publicLoanPage = await http("/loan");
    assert.equal(publicLoanPage.status, 200);
    assert(publicLoanPage.text.includes("Apply for a loan"));
    assert(publicLoanPage.text.includes("Sign in required to submit a loan application"));
    assert(publicLoanPage.text.includes("/login?next=/loan"));
    assert(publicLoanPage.text.includes('id="loan-terms-document"'));
    assert(publicLoanPage.text.includes("Loan Facility Terms &amp; Conditions"));
    assert(publicLoanPage.text.includes("Two Verifiable Sureties"));
    assert(publicLoanPage.text.includes('href="/loan/terms"'));

    const loanTermsPage = await http("/loan/terms");
    assert.equal(loanTermsPage.status, 200);
    assert(loanTermsPage.text.includes("Loan Terms &amp; Conditions"));
    assert(loanTermsPage.text.includes("Two Verifiable Sureties"));
    assert(loanTermsPage.text.includes("Default, Misrepresentation &amp; Recovery Remedies"));

    for (const protectedPath of [
      "/account/loans",
      "/account/track-loan",
      "/account/repay-loan",
      "/admin/loans",
      "/admin/loan-assessments",
      "/agent",
      "/agent/loans",
      "/agent/loan-assessments",
      "/agent/agents",
    ]) {
      const res = await http(protectedPath);
      assert.equal(res.status, 307, `Expected 307 on ${protectedPath}, got ${res.status}`);
      assert(
        res.headers.location?.includes("/login"),
        `Expected login redirect on ${protectedPath}, got ${res.headers.location}`,
      );
    }

    const robots = await http("/robots.txt", { headers: { host: "localhost:3000" } });
    assert.equal(robots.status, 200);
    assert(robots.text.includes("/agent"), "robots.txt must disallow /agent");
    assert(robots.text.includes("/admin"), "robots.txt must disallow /admin");
    console.log("PASS: public /loan discovery, footer, robots.txt, and unauthenticated route guards");

    // 2. Provision test users + ensure mixed-case loan officer & second officer exist locally
    const customerRow = await systemDb.one<{ id: string }>(
      `insert into users(email, password_hash, full_name, role, status, email_verified_at)
       values ($1, $2, 'Loan Test Customer', 'customer', 'active', now())
       returning id`,
      [testCustomerEmail, hash],
    );
    createdUserIds.push(customerRow.id);
    await systemDb.execute(`insert into customer_profiles(user_id) values ($1)`, [customerRow.id]);

    const nonAgentAdminRow = await systemDb.one<{ id: string }>(
      `insert into users(email, password_hash, full_name, role, status, email_verified_at)
       values ($1, $2, 'Non Agent Admin', 'admin', 'active', now())
       returning id`,
      [testNonAgentAdminEmail, hash],
    );
    createdUserIds.push(nonAgentAdminRow.id);

    // Upsert/temp-ensure two LOAN_AGENTS accounts locally (one mixed-case like production)
    const officer1Email = "Idyekong60@gmail.com";
    const officer2Email = "udottfestus@gmail.com";
    for (const [email, name] of [
      [officer1Email, "Idy Ekong"],
      [officer2Email, "Festus Udott"],
    ] as const) {
      const existing = await systemDb.maybeOne<{ id: string }>(
        `select id from users where lower(email) = lower($1)`,
        [email],
      );
      if (!existing) {
        const row = await systemDb.one<{ id: string }>(
          `insert into users(email, password_hash, full_name, role, status, email_verified_at)
           values ($1, $2, $3, 'admin', 'active', now())
           returning id`,
          [email, hash, name],
        );
        createdUserIds.push(row.id);
      } else {
        await systemDb.execute(
          `update users set password_hash = coalesce(password_hash, $2), status = 'active' where id = $1`,
          [existing.id, hash],
        );
      }
    }

    // 3. Customer signs in & submits loan application via progressive HTTP form POST /loan
    const customerCookie = await loginAs(testCustomerEmail, password, "/account");
    const authedLoanPage = await http("/loan", { cookie: customerCookie });
    assert.equal(authedLoanPage.status, 200);
    assert(
      !authedLoanPage.text.includes("Sign in required to submit a loan application"),
      "Signed-in customer should not see sign-in required banner",
    );
    assert(authedLoanPage.text.includes('value="Loan Test Customer"'), "Applicant name should pre-fill");

    const emptyLoans = await http("/account/loans", { cookie: customerCookie });
    assert.equal(emptyLoans.status, 200);
    assert(emptyLoans.text.includes("No loan applications yet"));

    const loanForm = buildActionForm(
      authedLoanPage.text,
      'form:has(input[name="loan_amount_figures"])',
    );
    const fields: Record<string, string> = {
      full_name: "Loan Test Customer",
      native_of: "Uyo",
      lga: "Uyo",
      state: "Akwa Ibom",
      residential_address: "10 Oron Road, Uyo",
      phone_1: "08031234567",
      id_number: "NIN1234567890",
      sex: "Male",
      date_of_birth: "1992-05-14",
      occupation: "Tailor",
      religion: "Christianity",
      worship_with: "Test Parish",
      post_position: "Member",
      church_address: "12 Church Street, Uyo",
      surety1_title: "Mr.",
      surety1_full_name: "First Surety",
      surety1_family: "Udoh",
      surety1_native_of: "Ikot Ekpene",
      surety1_lga: "Ikot Ekpene",
      surety1_state: "Akwa Ibom",
      surety1_address: "4 Aba Road",
      surety1_phone_1: "08030001111",
      surety1_id_number: "NIN0001112223",
      surety1_sex: "Male",
      surety1_date_of_birth: "1985-03-01",
      surety1_occupation: "Trader",
      surety1_religion: "Christianity",
      surety1_worship_with: "Test Parish",
      surety1_post_position: "Elder",
      surety1_church_address: "4 Aba Road",
      surety2_title: "Mrs.",
      surety2_full_name: "Second Surety",
      surety2_family: "Ekpo",
      surety2_native_of: "Eket",
      surety2_lga: "Eket",
      surety2_state: "Akwa Ibom",
      surety2_address: "8 Grace Bill Road",
      surety2_phone_1: "08030002222",
      surety2_id_number: "NIN0002223334",
      surety2_sex: "Female",
      surety2_date_of_birth: "1987-08-20",
      surety2_occupation: "Teacher",
      surety2_religion: "Christianity",
      surety2_worship_with: "Test Parish",
      surety2_post_position: "Deaconess",
      surety2_church_address: "8 Grace Bill Road",
      loan_amount_figures: "100000",
      loan_amount_words: "One Hundred Thousand Naira Only",
      loan_type: "pure_loan",
      duration_months: "2",
      repayment_frequency: "Monthly",
      date_received: new Date().toISOString().slice(0, 10),
      account_name: "Loan Test Customer",
      account_number: "0123456789",
      bank_name: "First Bank",
      terms_accepted: "on",
    };
    for (const [k, v] of Object.entries(fields)) loanForm.set(k, v);
    loanForm.set("applicant_passport", new File([TINY_PNG], "applicant.png", { type: "image/png" }));
    loanForm.set("surety1_passport", new File([TINY_PNG], "surety1.png", { type: "image/png" }));
    loanForm.set("surety2_passport", new File([TINY_PNG], "surety2.png", { type: "image/png" }));

    const submitLoan = await http("/loan", {
      method: "POST",
      formData: loanForm,
      cookie: customerCookie,
      headers: { origin: BASE },
    });
    assert.equal(submitLoan.status, 200);
    assert(
      submitLoan.text.includes("loan application has been submitted successfully"),
      "Expected confirmation message after submitting loan application",
    );

    const savedLoan = await systemDb.maybeOne<{
      id: string;
      status: string;
      assessment_status: string;
      agent_assigned: string;
      applicant_passport_url: string | null;
      surety1_passport_url: string | null;
      surety2_passport_url: string | null;
      total_repayable: number;
    }>(
      `select id, status, assessment_status, agent_assigned,
              applicant_passport_url, surety1_passport_url, surety2_passport_url,
              total_repayable
         from loan_applications
        where user_id = $1
        order by created_at desc limit 1`,
      [customerRow.id],
    );
    assert(savedLoan, "Expected saved loan_applications row");
    createdLoanId = savedLoan.id;
    assert.equal(savedLoan.status, "pending");
    assert.equal(savedLoan.assessment_status, "pending");
    assert.equal(Number(savedLoan.total_repayable), 120000);
    assert(savedLoan.agent_assigned === savedLoan.agent_assigned.toLowerCase());
    for (const urlPath of [
      savedLoan.applicant_passport_url,
      savedLoan.surety1_passport_url,
      savedLoan.surety2_passport_url,
    ]) {
      assert(urlPath?.startsWith("/uploads/loan-passports/"));
      uploadedFilesToRemove.push(path.join(process.cwd(), "public", urlPath!));
    }

    // Reassign this test loan explicitly to mixed-case officer1Email (lowercased) so we test case-insensitive match!
    await systemDb.execute(
      `update loan_applications set agent_assigned = $2, agent_name = 'Idy Ekong' where id = $1`,
      [createdLoanId, officer1Email.toLowerCase()],
    );
    console.log("PASS: customer /loan submission with passport uploads & loan row persistence");

    // 4. Loan officer login (mixed-case email) + RBAC boundaries
    const officer1Cookie = await loginAs(officer1Email, password, "/agent/loans");
    const agentRoot = await http("/agent", { cookie: officer1Cookie });
    assert.equal(agentRoot.status, 307);
    assert.equal(agentRoot.headers.location, "/agent/loans");

    const blockedAdminVendors = await http("/admin/vendors", { cookie: officer1Cookie });
    assert.equal(blockedAdminVendors.status, 307);
    assert.equal(blockedAdminVendors.headers.location, "/agent/loans");

    const nonAgentAdminCookie = await loginAs(testNonAgentAdminEmail, password, "/admin");
    const nonAgentOverview = await http("/admin", { cookie: nonAgentAdminCookie });
    assert.equal(nonAgentOverview.status, 200);
    assert(!nonAgentOverview.text.includes('href="/agent/loans"'), "Non-agent admin must not see My Loans link");
    const nonAgentForbidden = await http("/agent/loans", { cookie: nonAgentAdminCookie });
    assert.equal(nonAgentForbidden.status, 307);
    assert.equal(nonAgentForbidden.headers.location, "/forbidden");

    // Wrong loan agent cannot open officer1's assessment
    const officer2Cookie = await loginAs(officer2Email, password, "/agent/loans");
    const wrongAgentAssess = await http(`/agent/loan-assessments/${createdLoanId}`, { cookie: officer2Cookie });
    assert.equal(wrongAgentAssess.status, 307);
    assert.equal(wrongAgentAssess.headers.location, "/forbidden");

    // Assigned loan agent (mixed-case email!) sees the loan in /agent/loans and /agent/loan-assessments
    const officer1Loans = await http("/agent/loans", { cookie: officer1Cookie });
    assert.equal(officer1Loans.status, 200);
    assert(officer1Loans.text.includes("Loan Test Customer"));
    assert(officer1Loans.text.includes("First Surety"));
    assert(officer1Loans.text.includes("08030001111"));
    assert(officer1Loans.text.includes("Second Surety"));
    assert(!officer1Loans.text.includes("{agentEmail}"), "Must interpolate agentEmail");
    assert(!officer1Loans.text.includes("NaN%"), "Must not show NaN%");

    const officer1Queue = await http("/agent/loan-assessments", { cookie: officer1Cookie });
    assert.equal(officer1Queue.status, 200);
    assert(officer1Queue.text.includes("First Surety"));
    assert(officer1Queue.text.includes("08030002222"));

    const officer1AssessmentPage = await http(`/agent/loan-assessments/${createdLoanId}`, {
      cookie: officer1Cookie,
    });
    assert.equal(officer1AssessmentPage.status, 200);
    assert(officer1AssessmentPage.text.includes("Physical assessment"));

    const expectedSuretySnippets = [
      "First Surety (Guarantor)",
      "Second Surety (Guarantor)",
      "Udoh",
      "Ekpo",
      "Ikot Ekpene",
      "Eket",
      "4 Aba Road",
      "8 Grace Bill Road",
      "08030001111",
      "08030002222",
      "NIN0001112223",
      "NIN0002223334",
      "Trader",
      "Teacher",
      "Elder",
      "Deaconess",
      savedLoan.surety1_passport_url!,
      savedLoan.surety2_passport_url!,
      "First Bank",
      "0123456789",
    ];
    for (const snippet of expectedSuretySnippets) {
      assert(
        officer1AssessmentPage.text.includes(snippet),
        `Pending agent assessment page missing surety/bank detail: ${snippet}`,
      );
    }

    // Submit physical assessment with partial approved amount (50,000) & 8 inspection flags
    const assessForm = buildActionForm(
      officer1AssessmentPage.text,
      'form:has(textarea[name="assessment_notes"])',
    );
    assessForm.set("application_id", createdLoanId);
    assessForm.set("decision", "approve");
    assessForm.set("approved_amount", "50000");
    assessForm.set("assessment_notes", "Verified business premises and guarantor in person.");
    assessForm.set("proof_of_residence", "on");
    assessForm.set("proof_of_business_ownership", "on");
    assessForm.set("collateral", "on");
    assessForm.set("collateral_type", "Sewing Machine");
    assessForm.set("collateral_value", "150000");
    assessForm.set("applicant_identity", "on");
    assessForm.set("surety_contacts", "on");
    assessForm.set("business_premises_visited", "on");
    assessForm.set("physical_visit_date", new Date().toISOString().slice(0, 10));

    const assessRes = await http(`/agent/loan-assessments/${createdLoanId}`, {
      method: "POST",
      formData: assessForm,
      cookie: officer1Cookie,
      headers: { origin: BASE },
    });
    assert.equal(assessRes.status, 200);

    const afterAssess = await systemDb.one<{
      status: string;
      assessment_status: string;
      agent_decision: string;
      approved_amount: number;
      approved_total_repayable: number;
      repayment_schedule: unknown;
      proof_of_residence_verified: boolean;
      collateral_type: string | null;
      assessed_by: string | null;
    }>(
      `select status, assessment_status, agent_decision, approved_amount,
              approved_total_repayable, repayment_schedule, proof_of_residence_verified,
              collateral_type, assessed_by
         from loan_applications
        where id = $1`,
      [createdLoanId],
    );
    assert.equal(afterAssess.status, "approved");
    assert.equal(afterAssess.assessment_status, "completed");
    assert.equal(afterAssess.agent_decision, "approve");
    assert.equal(Number(afterAssess.approved_amount), 50000);
    assert.equal(Number(afterAssess.approved_total_repayable), 60000);
    assert.equal(afterAssess.proof_of_residence_verified, true);
    assert.equal(afterAssess.collateral_type, "Sewing Machine");
    assert(afterAssess.assessed_by, "assessed_by must be recorded");
    assert(Array.isArray(afterAssess.repayment_schedule), "repayment_schedule should be JSONB array");
    assert.equal((afterAssess.repayment_schedule as unknown[]).length, 2);

    // Confirm re-visiting completed assessment page renders safely (no jsonb JSON.parse crash!) and keeps surety details visible
    const completedAssessPage = await http(`/agent/loan-assessments/${createdLoanId}`, {
      cookie: officer1Cookie,
    });
    assert.equal(completedAssessPage.status, 200);
    assert(completedAssessPage.text.includes("Assessment already completed"));
    assert(completedAssessPage.text.includes("60,000"));
    for (const snippet of expectedSuretySnippets) {
      assert(
        completedAssessPage.text.includes(snippet),
        `Completed agent assessment page missing surety/bank detail: ${snippet}`,
      );
    }
    assert(completedAssessPage.text.includes("Surety contacts verified"));
    console.log("PASS: mixed-case loan officer RBAC, full surety details (pending + completed), physical assessment, jsonb schedule, and double-submit guard");

    // 5. Super admin views & disburses the loan
    const superAdminCookie = await loginAs("admin@ibomvendorshub.com", "Admin1234!", "/admin");
    for (const p of [
      "/admin",
      "/admin/loans",
      "/admin/loan-assessments",
      `/admin/loan-assessments/${createdLoanId}`,
    ]) {
      const res = await http(p, { cookie: superAdminCookie });
      assert.equal(res.status, 200, `Expected 200 on ${p}, got ${res.status}`);
    }

    const adminAssessDetail = await http(`/admin/loan-assessments/${createdLoanId}`, {
      cookie: superAdminCookie,
    });
    assert(adminAssessDetail.text.includes("Approved loan terms"));
    assert(adminAssessDetail.text.includes("Disbursement"));
    assert(adminAssessDetail.text.includes("First Surety (Guarantor)"));
    assert(adminAssessDetail.text.includes("NIN0001112223"));
    assert(adminAssessDetail.text.includes("NIN0002223334"));

    // Extract the disbursement form (the form containing action/input for disburse)
    const dom = new JSDOM(adminAssessDetail.text);
    const disburseFormEl = [...dom.window.document.querySelectorAll("form")].find((f) =>
      f.innerHTML.includes("Mark funds as disbursed"),
    );
    assert(disburseFormEl, "Expected disbursement form on admin assessment detail");
    const disburseData = new FormData();
    for (const input of disburseFormEl.querySelectorAll("input[name]")) {
      const el = input as HTMLInputElement;
      if (el.type === "submit") continue;
      disburseData.append(el.name, el.value);
    }
    const disburseRes = await http(`/admin/loan-assessments/${createdLoanId}`, {
      method: "POST",
      formData: disburseData,
      cookie: superAdminCookie,
      headers: { origin: BASE },
    });
    assert.equal(disburseRes.status, 200);

    const afterDisburse = await systemDb.one<{
      status: string;
      money_sent: boolean;
      disbursed_at: string | null;
      next_payment_due: string | null;
      monthly_repayment_amount: number | null;
    }>(
      `select status, money_sent, disbursed_at, next_payment_due, monthly_repayment_amount
         from loan_applications where id = $1`,
      [createdLoanId],
    );
    assert.equal(afterDisburse.status, "disbursed");
    assert.equal(afterDisburse.money_sent, true);
    assert(afterDisburse.disbursed_at, "disbursed_at must be set");
    assert(afterDisburse.next_payment_due, "next_payment_due must be set");
    assert.equal(Number(afterDisburse.monthly_repayment_amount), 30000);
    console.log("PASS: super admin loan overview, jsonb schedule view, and loan disbursement");

    // 6. Customer borrower dashboard + tracking + repayment + Monify webhook
    for (const p of ["/account", "/account/loans", "/account/track-loan", "/account/repay-loan"]) {
      const res = await http(p, { cookie: customerCookie });
      assert.equal(res.status, 200, `Expected 200 on ${p}, got ${res.status}`);
    }
    const accountPage = await http("/account", { cookie: customerCookie });
    assert(accountPage.text.includes("Make a repayment"));

    const customerLoansPage = await http("/account/loans", { cookie: customerCookie });
    assert(customerLoansPage.text.includes("60,000"));
    assert(customerLoansPage.text.includes("Make a repayment"));

    // Simulate two pending loan_repayments and Monify webhook callbacks (invalid sig -> 401, valid -> 200)
    const ref1 = `LR-TEST-1-${runId}`;
    const ref2 = `LR-TEST-2-${runId}`;
    await systemDb.execute(
      `insert into loan_repayments(loan_application_id, amount_due, due_date, status, payment_reference)
       values ($1, 30000, current_date, 'pending', $2),
              ($1, 30000, current_date, 'pending', $3)`,
      [createdLoanId, ref1, ref2],
    );

    const badSig = await http("/api/monify/webhook", {
      method: "POST",
      json: { data: { paymentReference: ref1, amount: 30000, status: "PAID" } },
      headers: { "x-monify-signature": "bad-signature" },
    });
    assert.equal(badSig.status, 401, "Invalid Monify webhook signature must be rejected");

    for (const [ref, expectedPaid, expectedStatus, expectedPaidOff] of [
      [ref1, 30000, "disbursed", false],
      [ref2, 60000, "repaid", true],
    ] as const) {
      const payload = { data: { paymentReference: ref, amount: 30000, status: "PAID" } };
      const sig = createHmac("sha256", WEBHOOK_SECRET)
        .update(JSON.stringify(payload))
        .digest("hex");
      const ok = await http("/api/monify/webhook", {
        method: "POST",
        json: payload,
        headers: { "x-monify-signature": sig },
      });
      assert.equal(ok.status, 200, `Expected 200 webhook for ${ref}, got ${ok.status}: ${ok.text}`);

      type LoanCheck = {
        amount_paid: number;
        status: string;
        loan_paid_off: boolean;
        next_payment_due: string | null;
      };
      const loanState: LoanCheck = await systemDb.one<LoanCheck>(
        `select amount_paid, status, loan_paid_off, next_payment_due from loan_applications where id = $1`,
        [createdLoanId],
      );
      assert.equal(Number(loanState.amount_paid), expectedPaid);
      assert.equal(loanState.status, expectedStatus);
      assert.equal(loanState.loan_paid_off, expectedPaidOff);
      if (expectedPaidOff) {
        assert.equal(loanState.next_payment_due, null);
      }
    }
    console.log("PASS: borrower /account/loans, /account/repay-loan, Monify HMAC webhook, and full payoff");

    console.log("\nALL LOAN E2E CHECKS PASSED!");
  } finally {
    if (createdLoanId) {
      await systemDb.execute(`delete from loan_repayments where loan_application_id = $1`, [createdLoanId]);
      await systemDb.execute(`delete from loan_applications where id = $1`, [createdLoanId]);
    }
    for (const uid of createdUserIds) {
      await systemDb.execute(`delete from customer_profiles where user_id = $1`, [uid]);
      await systemDb.execute(`delete from users where id = $1`, [uid]);
    }
    await systemDb.execute(`delete from email_logs where to_email like $1`, [`%${runId}%`]);
    for (const f of uploadedFilesToRemove) {
      await unlink(f).catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
