/**
 * Simplified vendor fulfilment flow coverage:
 *  1. every category workflow (stored + default) has a "ready" stage,
 *  2. the accept → ready → PIN transition is forward-legal for every workflow,
 *  3. fulfilmentStage maps every order status onto the right card,
 *  4. the Nigeria date-time parser used by the "Yes, it's ready" branch works.
 * Run: `npm run test:fulfilment` against the local fixture database.
 */
import assert from "node:assert/strict";
import { systemDb } from "../src/lib/db";
import { fulfilmentStage } from "../src/lib/orders";
import { workflowFor } from "../src/lib/storefront";
import { parseOrderTiming } from "../src/lib/order-timing";
import type { StoreCategory } from "../src/lib/types";

const READY_KEYS = ["ready_for_pickup", "ready_for_dispatch", "production_completed"];

function readyTargetOf(workflow: Array<{ key: string }>): string {
  const keys = workflow.map((stage) => stage.key);
  return READY_KEYS.find((key) => keys.includes(key)) ?? "ready_for_pickup";
}

function assertWorkflow(label: string, workflow: Array<{ key: string }>) {
  const keys = workflow.map((stage) => stage.key);
  const ready = readyTargetOf(workflow);
  assert(keys.includes(ready), `${label}: workflow must contain a ready stage (${ready})`);

  // accept → ready must be a forward move (isAfter in src/lib/orders.ts).
  const acceptedIdx = keys.indexOf("accepted");
  const readyIdx = keys.indexOf(ready);
  if (acceptedIdx !== -1) {
    assert(readyIdx > acceptedIdx, `${label}: ready stage must come after accepted`);
  }

  // ready → completed (PIN completion) must be forward-legal too.
  const completedIdx = keys.indexOf("completed");
  if (completedIdx !== -1) {
    assert(completedIdx > readyIdx, `${label}: completed must come after the ready stage`);
  }

  // Stage mapping across every status in the workflow.
  for (const key of keys) {
    const stage = fulfilmentStage(key, workflow);
    if (["placed", "payment_confirmed", "awaiting_payment"].includes(key)) {
      assert.equal(stage, "accept", `${label}: ${key}`);
    } else if (["completed", "cancelled", "rejected", "refunded", "expired"].includes(key)) {
      assert.equal(stage, "closed", `${label}: ${key}`);
    } else if ([ready, "dispatched", "delivered"].includes(key)) {
      assert.equal(stage, "verify", `${label}: ${key}`);
    } else {
      assert.equal(stage, "prepare", `${label}: ${key}`);
    }
  }

  // Out-of-workflow statuses still land somewhere sensible.
  assert.equal(fulfilmentStage("cancelled", workflow), "closed", `${label}: cancelled`);
  assert.equal(fulfilmentStage("completed", workflow), "closed", `${label}: completed`);
  assert.equal(fulfilmentStage("placed", workflow), "accept", `${label}: placed`);
}

async function main() {
  const host = new URL(
    process.env.DATABASE_URL ?? "postgres://postgres@127.0.0.1:5544/postgres",
  ).hostname;
  assert(["localhost", "127.0.0.1"].includes(host), "Only run against the local fixture database");

  // 1. Default workflow (categories with an empty stored workflow).
  assertWorkflow("default", workflowFor(null));

  // 2. Every stored category workflow.
  const categories = await systemDb.query<StoreCategory>(
    `select * from store_categories where is_active`,
  );
  assert(categories.length > 0, "expected seeded categories");
  for (const category of categories) {
    const workflow = workflowFor(category);
    if ((category.workflow as Array<{ key: string }> | null)?.length) {
      assertWorkflow(category.slug, workflow);
    } else {
      // Empty stored workflow → default, still needs a ready stage.
      assert(
        workflow.some((stage) => READY_KEYS.includes(stage.key)),
        `${category.slug}: default workflow must offer a ready stage`,
      );
    }
  }

  // 3. Statuses used by the simplified journey on a category without stored
  //    production stages must still map onto the right cards.
  const retail = categories.find((row) => row.slug === "general-retail");
  if (retail) {
    const workflow = workflowFor(retail);
    assert.equal(fulfilmentStage("accepted", workflow), "prepare");
    assert.equal(fulfilmentStage("preparing", workflow), "prepare");
    assert.equal(fulfilmentStage(readyTargetOf(workflow), workflow), "verify");
    assert.equal(fulfilmentStage("dispatched", workflow), "verify");
    assert.equal(fulfilmentStage("delivered", workflow), "verify");
  }

  // 4. Nigeria date-time parsing for the ready branch.
  const sample = "2027-06-15T15:30";
  const iso = parseOrderTiming(sample);
  assert.equal(iso, "2027-06-15T14:30:00.000Z", "datetime-local is Nigeria time (UTC+1)");
  assert.throws(() => parseOrderTiming("2030-01-15"), /date and time/i);
  assert.throws(() => parseOrderTiming("2020-01-15T10:00"), /future/i);

  console.log("PASS: simplified fulfilment stages, category ready stages and Nigeria date-time parsing");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
