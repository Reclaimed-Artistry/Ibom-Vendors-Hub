-- ============================================================================
-- Ibom Vendors Hub — Content Creation category
-- ============================================================================
-- Migration 0052: idempotent, applied on every deploy via vercel-build.
--
-- Reference data only. This adds one marketplace category; it never creates
-- inventory, never recategorises an existing listing and never touches a store,
-- order or user row.
--
-- Content Creation is a SERVICE category, not a retail one, so it is configured
-- differently from the product categories around it:
--
--   * cart / stock / variants / delivery are OFF — there is nothing to ship and
--     no unit to hold in a warehouse. A creator sells time and finished files.
--   * serviceBooking, appointments and quotations are ON — a shoot is booked for
--     a date and place, and larger jobs (a wedding, a month of brand content) are
--     priced from a brief rather than off a fixed list.
--   * the workflow's ready stage is `production_completed`, because content
--     creation really is a production process: shoot, edit, finish. Fulfilment
--     maps `production_completed` to the buyer-verification card, so this is the
--     moment the customer enters their secret 6-digit Delivery PIN and the
--     creator's payout is released — the finished files are in the buyer's hands
--     first. A draft still under review stays at `in_service` and releases
--     nothing.
--
-- Every workflow key below is drawn from the existing orders.status CHECK
-- constraint in 0001_schema.sql — no new status value is introduced — and the
-- ordering satisfies scripts/test-fulfilment-flow.ts: a ready stage after
-- `accepted`, and `completed` after the ready stage.
--
-- `features` must stay byte-identical to the `service` profile in
-- src/lib/expanded-categories.ts; scripts/test-expanded-categories.ts asserts the
-- database row and the shipped definition agree.
-- ============================================================================

insert into store_categories (name, slug, description, icon, sort_order, features, attributes, workflow, is_active)
values
  (
    'Content Creation',
    'content-creation',
    'Mobile photographers, videographers and editors who shoot and cut content for social media, online stores, events and brands. Phone-first coverage, reels, product content, and photo or video editing.',
    'camera',
    29,
    '{
      "catalogue": true, "cart": false, "serviceBooking": true,
      "appointments": true, "quotations": true, "reviews": true
    }'::jsonb,
    '[
      {"key": "content_service", "type": "select", "label": "What this listing covers", "options": ["Mobile Photography", "Mobile Videography", "Photo Editing / Retouching", "Video Editing / Reels", "Photography + Editing Package", "Videography + Editing Package", "Ongoing Social Media Content"], "required": true},
      {"key": "shoot_location", "type": "select", "label": "Where the work happens", "options": ["On location (shop, event or venue)", "At the studio of the creator", "Remote (files sent by the buyer)", "Either, by arrangement"], "required": true},
      {"key": "deliverables", "type": "text", "label": "What the buyer receives", "required": true},
      {"key": "turnaround", "type": "select", "label": "Delivery time after the shoot or file handover", "options": ["Same day", "24 hours", "48 hours", "3 working days", "1 week"], "required": true},
      {"key": "revision_rounds", "type": "select", "label": "Revision rounds included", "options": ["1 round", "2 rounds", "3 rounds", "Unlimited within 14 days"], "required": true},
      {"key": "coverage_area", "type": "text", "label": "Towns or LGAs covered for on-location shoots", "required": false},
      {"key": "kit_and_devices", "type": "text", "label": "Phones, stabilisers, lighting and editing apps used", "required": false},
      {"key": "raw_files_included", "type": "boolean", "label": "Unedited originals are shared with the buyer", "required": false}
    ]'::jsonb,
    '[
      {"key": "placed", "label": "Content request received"},
      {"key": "payment_confirmed", "label": "Deposit or payment confirmed"},
      {"key": "accepted", "label": "Shoot date or brief confirmed"},
      {"key": "in_service", "label": "Shoot day or editing in progress"},
      {"key": "production_completed", "label": "Final files ready for handover"},
      {"key": "completed", "label": "Project closed"}
    ]'::jsonb,
    true
  )
on conflict (slug) do update set
  name = excluded.name,
  description = excluded.description,
  icon = excluded.icon,
  sort_order = excluded.sort_order,
  features = excluded.features,
  attributes = excluded.attributes,
  workflow = excluded.workflow,
  is_active = excluded.is_active;
