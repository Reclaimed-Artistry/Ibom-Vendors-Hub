-- Simplified vendor fulfilment flow: every category workflow needs a "ready"
-- stage so the vendor can answer "Is the product ready?" and share the pickup /
-- handover date and location before the customer-handover PIN step.
--
-- Categories seeded with a stored workflow that has none of
-- (ready_for_pickup | ready_for_dispatch | production_completed) get a
-- ready_for_pickup stage inserted immediately before the first of
-- (dispatched | delivered | completed). Categories with an empty workflow
-- array fall back to the default workflow in src/lib/storefront.ts, which is
-- updated in the same change.

do $$
declare
  cat record;
  wf jsonb;
  new_wf jsonb;
  pos int;
  i int;
begin
  for cat in
    select id, workflow
      from store_categories
     where jsonb_typeof(workflow) = 'array'
       and workflow <> '[]'::jsonb
       and workflow::text !~ 'ready_for_pickup|ready_for_dispatch|production_completed'
  loop
    wf := cat.workflow;
    pos := -1;
    for i in 0 .. jsonb_array_length(wf) - 1 loop
      if wf->i->>'key' in ('dispatched', 'delivered', 'completed') then
        pos := i;
        exit;
      end if;
    end loop;

    new_wf := '[]'::jsonb;
    for i in 0 .. jsonb_array_length(wf) - 1 loop
      if i = pos then
        new_wf := new_wf || jsonb_build_array(
          jsonb_build_object('key', 'ready_for_pickup', 'label', 'Ready for handover')
        );
      end if;
      new_wf := new_wf || jsonb_build_array(wf->i);
    end loop;
    if pos = -1 then
      new_wf := new_wf || jsonb_build_array(
        jsonb_build_object('key', 'ready_for_pickup', 'label', 'Ready for handover')
      );
    end if;

    update store_categories set workflow = new_wf where id = cat.id;
  end loop;
end $$;
