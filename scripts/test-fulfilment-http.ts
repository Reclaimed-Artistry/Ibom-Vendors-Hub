/**
 * Real HTTP coverage for the simplified vendor fulfilment journey:
 * accept → "Is the product ready?" (Yes: date/time + location) → verify the
 * customer's 6-digit PIN → completed, plus the "Not yet" expected-ready-date
 * branch. Never run mutating fixtures against production.
 *
 * Run: `npm run test:fulfilment:http` with the local dev server on :3000.
 */
import assert from "node:assert/strict";
import { request } from "node:http";
import { JSDOM } from "jsdom";
import { createSessionToken } from "../src/lib/auth";
import { systemDb } from "../src/lib/db";

const BASE = process.env.FULFILMENT_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const HOST = "www.ibomvendorshub.com";

async function http(
  url: string,
  method = "GET",
  body?: Buffer,
  cookie = "",
  extra: Record<string, string> = {},
) {
  return new Promise<{
    status: number;
    body: Buffer;
    headers: Record<string, string | string[] | undefined>;
  }>((resolve, reject) => {
    const req = request(
      new URL(url, BASE),
      {
        method,
        headers: {
          host: HOST,
          origin: `https://${HOST}`,
          cookie,
          ...(body ? { "content-length": String(body.length) } : {}),
          ...extra,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
        res.on("end", () =>
          resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks), headers: res.headers }),
        );
        res.on("error", reject);
      },
    );
    req.setTimeout(60000, () => req.destroy(new Error(`Fulfilment HTTP timeout: ${url}`)));
    req.on("error", reject);
    req.end(body);
  });
}

/** Progressive-enhancement form: copy every rendered control (incl. $ACTION_* ids). */
function formFor(html: string, selector: string) {
  const dom = new JSDOM(html);
  const element = dom.window.document.querySelector(selector)?.closest("form");
  assert(element, `no form containing ${selector}`);
  const data = new FormData();
  for (const [key, value] of new dom.window.FormData(element).entries()) {
    if (typeof value === "string") data.append(key, value);
  }
  dom.window.close();
  return data;
}

async function submit(url: string, data: FormData, cookie: string) {
  const encoded = new Request("http://local.test", { method: "POST", body: data });
  return http(url, "POST", Buffer.from(await encoded.arrayBuffer()), cookie, {
    "content-type": encoded.headers.get("content-type")!,
  });
}

async function main() {
  assert(
    ["localhost", "127.0.0.1"].includes(new URL(BASE).hostname),
    "Local HTTP server only",
  );
  assert(
    ["localhost", "127.0.0.1"].includes(
      new URL(process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/postgres").hostname,
    ),
    "Local database only",
  );
  delete process.env.SMTP_HOST;
  // tsx does not load .env.local; match the dev server's local secret so the
  // minted session cookie verifies (same approach as test-vendor-media-http).
  process.env.AUTH_SECRET =
    process.env.FULFILMENT_TEST_AUTH_SECRET ?? "local-category-preview-auth-secret-only";

  // An existing active, unsuspended vendor store (no expired subscription).
  const store = await systemDb.maybeOne<{
    id: string;
    owner_id: string;
    slug: string;
    email: string;
    full_name: string;
  }>(
    `select s.id, s.owner_id, s.slug, u.email, u.full_name
       from stores s join users u on u.id = s.owner_id
      where s.status = 'active'
        and s.manual_suspension is not true
        and u.status = 'active'
        and not exists (
          select 1 from subscriptions sub where sub.store_id = s.id and sub.status = 'expired'
        )
      order by s.created_at
      limit 1`,
  );
  assert(store, "need an active fixture store");
  const cookie = `ivh_session_shared=${await createSessionToken({
    sub: store.owner_id,
    email: store.email,
    role: "vendor",
    name: store.full_name ?? "Vendor",
  })}`;

  const stamp = Date.now();
  const customerEmail = `e2e-fulfilment-${stamp}@example.test`;

  // Pre-clean any fixture rows left by an earlier failed run.
  await systemDb.execute(
    `delete from activity_logs where entity_type = 'order' and entity_id in (
       select id::text from orders where checkout_reference like 'e2e-fulfilment-%')`,
  );
  await systemDb.execute(`delete from orders where checkout_reference like 'e2e-fulfilment-%'`);
  await systemDb.execute(`delete from email_logs where to_email like 'e2e-fulfilment-%'`);
  const inserted = await systemDb.one<{ id: string; reference: string; delivery_pin: string }>(
    `insert into orders
       (checkout_reference, store_id, customer_name, customer_email, customer_phone,
        status, payment_status, fulfilment_type, pickup_location)
     values ($1, $2, 'E2E Fulfilment Customer', $3, '08030000000',
             'payment_confirmed', 'paid', 'pickup', null)
     returning id, reference, delivery_pin`,
    [`e2e-fulfilment-${stamp}`, store.id, customerEmail],
  );
  const orderId = inserted.id;

  const getOrder = () =>
    systemDb.one<{
      status: string;
      fulfilment_expected_at: string | null;
      lagos_at: string | null;
      fulfilment_timing_note: string | null;
      pickup_location: string | null;
      estimated_completion_date: string | null;
      ready_at: string | null;
      delivery_confirmed_by: string | null;
      payout_released: boolean;
      completed_at: string | null;
    }>(
      `select status,
              fulfilment_expected_at::text as fulfilment_expected_at,
              (fulfilment_expected_at at time zone 'Africa/Lagos')::text as lagos_at,
              fulfilment_timing_note,
              pickup_location,
              estimated_completion_date::text as estimated_completion_date,
              ready_at::text as ready_at,
              delivery_confirmed_by,
              payout_released,
              completed_at::text as completed_at
         from orders where id = $1`,
      [orderId],
    );

  const getPage = async () => {
    const res = await http(`/vendor/orders/${orderId}`, "GET", undefined, cookie);
    assert.equal(res.status, 200, `page status ${res.status}: ${res.body.toString().slice(0, 400)}`);
    return res.body.toString();
  };

  // 1. Paid, unaccepted → accept/reject card only.
  let html = await getPage();
  assert(html.includes("Accept or reject"), "stage 1 must offer accept/reject");
  assert(!html.includes("Is the product ready?"), "ready question must wait for acceptance");

  let data = formFor(html, 'button[name="action"][value="accept"]');
  data.set("action", "accept"); // submitter values are not part of FormData(form)
  let res = await submit(`/vendor/orders/${orderId}`, data, cookie);
  assert([200, 303].includes(res.status), `accept returned ${res.status}`);
  assert.equal((await getOrder()).status, "accepted", "accept must move the order to accepted");

  // 2. Accepted → "Is the product ready?" with date/time + location fields.
  html = await getPage();
  assert(html.includes("Is the product ready?"), "stage 2 must ask the ready question");
  assert(html.includes('type="datetime-local"'), "Yes branch must offer a date & time input");
  assert(html.includes('name="pickupLocation"'), "Yes branch must offer a location input");

  const lagosDate = new Date(Date.now() + 2 * 86400000).toLocaleDateString("en-CA", {
    timeZone: "Africa/Lagos",
  });
  data = formFor(html, 'input[name="readyChoice"]');
  data.set("action", "ready");
  data.set("eta", `${lagosDate}T15:30`);
  data.set("pickupLocation", "12 Oron Road, Uyo");
  data.set("note", "Ready for pickup from 3:30 pm.");
  res = await submit(`/vendor/orders/${orderId}`, data, cookie);
  assert([200, 303].includes(res.status), `ready returned ${res.status}`);

  let order = await getOrder();
  assert.equal(order.status, "ready_for_pickup", "Yes branch must mark the order ready");
  assert(order.fulfilment_expected_at, "shared pickup time must be stored");
  assert.equal(order.lagos_at?.slice(0, 10), lagosDate, "stored in Nigeria time on the right day");
  assert.equal(order.pickup_location, "12 Oron Road, Uyo", "pickup location must be stored");
  assert.equal(order.estimated_completion_date, lagosDate, "expected date must be stored");
  assert(order.ready_at, "ready timestamp must be set");
  assert.equal(order.fulfilment_timing_note, "Ready for pickup from 3:30 pm.");

  const readyMail = await systemDb.maybeOne<{ html: string | null }>(
    `select html from email_logs
      where to_email = $1 and template = 'ready_for_pickup'
      order by created_at desc limit 1`,
    [customerEmail],
  );
  assert(readyMail, "customer must be emailed that the order is ready");
  assert(readyMail.html?.includes("12 Oron Road"), "ready email must include the location");
  const expectedEtaLabel =
    new Intl.DateTimeFormat("en-NG", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Africa/Lagos",
    }).format(new Date(`${lagosDate}T15:30:00+01:00`)) + " WAT";
  assert(
    readyMail.html?.includes(expectedEtaLabel),
    `ready email must include the date (expected "${expectedEtaLabel}")`,
  );

  // 3. Ready → PIN card; wrong PIN is rejected, right PIN completes.
  html = await getPage();
  assert(html.includes("Hand over"), "stage 3 must ask for the customer PIN");
  assert(html.includes('name="deliveryPin"'), "PIN input must be rendered");

  data = formFor(html, 'input[name="deliveryPin"]');
  data.set("action", "complete");
  data.set("deliveryPin", inserted.delivery_pin === "111111" ? "222222" : "111111");
  res = await submit(`/vendor/orders/${orderId}`, data, cookie);
  order = await getOrder();
  assert.equal(order.status, "ready_for_pickup", "a wrong PIN must not complete the order");
  assert(
    res.body.toString().includes("valid 6-digit"),
    "wrong PIN must surface the validation error",
  );

  html = await getPage();
  data = formFor(html, 'input[name="deliveryPin"]');
  data.set("action", "complete");
  data.set("deliveryPin", inserted.delivery_pin);
  res = await submit(`/vendor/orders/${orderId}`, data, cookie);
  order = await getOrder();
  assert.equal(
    order.status,
    "completed",
    `correct PIN must complete the order — submit ${res.status}`,
  );
  assert.equal(order.delivery_confirmed_by, "pin", "completion must be recorded as PIN-verified");
  assert.equal(order.payout_released, true, "payout must be released");
  assert(order.completed_at, "completed timestamp must be set");

  const deliveredMail = await systemDb.maybeOne<{ html: string | null }>(
    `select html from email_logs
      where to_email = $1 and template = 'order_delivered'
      order by created_at desc limit 1`,
    [customerEmail],
  );
  assert(deliveredMail, "customer must be emailed that the vendor says delivered");
  assert(deliveredMail.html?.includes("#reviews"), "delivered email must link to the review form");
  assert(
    deliveredMail.html?.toLowerCase().includes("leave a review"),
    "delivered email must prompt for a review",
  );

  // 4. "Not yet" branch: status unchanged, expected-ready date shared by email.
  const second = await systemDb.one<{ id: string; delivery_pin: string }>(
    `insert into orders
       (checkout_reference, store_id, customer_name, customer_email, customer_phone,
        status, payment_status, fulfilment_type, pickup_location)
     values ($1, $2, 'E2E Fulfilment Customer', $3, '08030000000',
             'payment_confirmed', 'paid', 'pickup', null)
     returning id, delivery_pin`,
    [`e2e-fulfilment-later-${stamp}`, store.id, customerEmail],
  );
  const secondId = second.id;

  let secondPage = await http(`/vendor/orders/${secondId}`, "GET", undefined, cookie);
  assert.equal(secondPage.status, 200);
  let secondHtml = secondPage.body.toString();
  data = formFor(secondHtml, 'button[name="action"][value="accept"]');
  data.set("action", "accept");
  await submit(`/vendor/orders/${secondId}`, data, cookie);

  secondPage = await http(`/vendor/orders/${secondId}`, "GET", undefined, cookie);
  secondHtml = secondPage.body.toString();
  assert(secondHtml.includes("Is the product ready?"));
  data = formFor(secondHtml, 'input[name="readyChoice"]');
  data.set("action", "eta");
  data.set("eta", lagosDate);
  data.set("note", "Still finishing the batch.");
  res = await submit(`/vendor/orders/${secondId}`, data, cookie);
  assert([200, 303].includes(res.status), `eta returned ${res.status}`);

  const later = await systemDb.one<{
    status: string;
    fulfilment_expected_at: string | null;
    lagos_at: string | null;
    estimated_completion_date: string | null;
  }>(
    `select status,
            fulfilment_expected_at::text as fulfilment_expected_at,
            (fulfilment_expected_at at time zone 'Africa/Lagos')::text as lagos_at,
            estimated_completion_date::text as estimated_completion_date
       from orders where id = $1`,
    [secondId],
  );
  assert.equal(later.status, "accepted", "Not-yet branch must not change the status");
  assert.equal(later.estimated_completion_date, lagosDate, "expected ready date must be stored");
  assert.equal(later.lagos_at?.slice(0, 10), lagosDate, "shared time must be stored in Nigeria time");

  const etaMail = await systemDb.maybeOne<{ html: string | null }>(
    `select html from email_logs
      where to_email = $1 and template = 'eta_updated'
      order by created_at desc limit 1`,
    [customerEmail],
  );
  assert(etaMail, "customer must be emailed the updated timeline");
  assert(
    etaMail.html?.includes("Still finishing the batch."),
    "timeline email must include the vendor's note",
  );

  // 5. Cleanup: never leave fixture rows behind (test:db checks paid orders).
  await systemDb.execute(`delete from activity_logs where entity_type = 'order' and entity_id = any($1::text[])`, [
    [orderId, secondId],
  ]);
  await systemDb.execute(`delete from orders where id = any($1::uuid[])`, [[orderId, secondId]]);
  await systemDb.execute(`delete from email_logs where to_email = $1`, [customerEmail]);

  console.log(
    "PASS: accept → ready(date+location) → PIN completion, wrong-PIN rejection, review email and not-yet timeline branch",
  );
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
