import assert from "node:assert/strict";
import { withPublic } from "../src/lib/db";
import { EXPANDED_CATEGORIES } from "../src/lib/expanded-categories";
import { productGuide, selectionKind, productQuestions, agricultureSelection } from "../src/lib/product-guide";
import { getCategoryBookingProfile } from "../src/lib/artisan-bookings";
async function main() {
  assert.equal(Object.keys(EXPANDED_CATEGORIES).length,13);
  const rows=await withPublic(db=>db.query<{slug:string;name:string;description:string;icon:string;features:Record<string,boolean>}>("select slug,name,description,icon,features from store_categories where slug=any($1::text[]) and is_active",[Object.keys(EXPANDED_CATEGORIES)]));
  assert.equal(rows.length,13,"All new categories available to registration/browsing");
  for(const row of rows) {
    const guide=productGuide(row.slug);assert(guide.choices.length>=5);assert(guide.example.length>60);
    if (row.features.inquiryOnly) {assert.equal(row.features.cart,false);assert.equal(row.features.serviceBooking,false);}
  }
  const digital=productGuide("digital-online-services");
  for(const choice of ["Graphic design","Video editing","Website design / development","Virtual assistance"]) {
    assert(digital.choices.includes(choice));assert.equal(selectionKind(choice,digital),"service");
    assert.equal(productQuestions("digital-online-services",choice,"service").length,2);
  }
  const booking=getCategoryBookingProfile("digital-online-services");
  assert.equal(booking.requiresSiteAddress,false);assert(booking.requirements.some(r=>r.includes("passwords")));
  for(const bird of ["Turkey","Duck"]) assert.equal(agricultureSelection(bird),"Chicken & other poultry");
  const household=rows.find(row=>row.slug==="household-products");assert(household);
  const definition=EXPANDED_CATEGORIES[household.slug];
  for(const key of ["name","description","icon","features"] as const) assert.deepEqual(household[key],definition[key],`Household ${key} matches the shipped guide`);
  for(const feature of ["catalogue","cart","stock","variants","delivery","pickup","reviews","quotations"]) assert.equal(household.features[feature],true,feature);
  for(const feature of ["inquiryOnly","propertyListings","appointments","serviceBooking"]) assert(!household.features[feature],`${feature} must not replace purchasing`);

  // Content Creation (migration 0052) is the mirror image of Household Products:
  // a booked service with nothing to ship. Both directions are pinned, because a
  // service category that quietly gains `cart` or `delivery` starts charging for
  // postage on a photoshoot, and one that loses `serviceBooking` can no longer be
  // booked at all.
  const creation=rows.find(row=>row.slug==="content-creation");assert(creation,"content creation is live and browsable");
  const creationDefinition=EXPANDED_CATEGORIES[creation.slug];
  for(const key of ["name","description","icon","features"] as const) assert.deepEqual(creation[key],creationDefinition[key],`Content creation ${key} matches the shipped guide`);
  assert.equal(creation.icon,"camera","the camera icon is registered in category-icon.tsx");
  for(const feature of ["catalogue","serviceBooking","appointments","quotations","reviews"]) assert.equal(creation.features[feature],true,`${feature} must be on for a booked content service`);
  for(const feature of ["cart","stock","variants","delivery","pickup","inquiryOnly","propertyListings"]) assert(!creation.features[feature],`${feature} must not apply: there is nothing to ship or reserve`);
  assert.equal(creationDefinition.service,true,"the listing guide treats every offering as a service");
  for(const choice of creationDefinition.choices) {
    assert.equal(selectionKind(choice,creationDefinition),"service",`${choice} is booked, not shipped`);
    assert.equal(productQuestions("content-creation",choice,"service").length,2,"two tailored questions, never the generic fallback");
  }
  const creationBooking=getCategoryBookingProfile("content-creation");
  assert.equal(creationBooking.requiresSiteAddress,true,"a mobile shoot has to be told where to go");
  assert(creationBooking.visitTypes.some(type=>type.includes("Editing Only")),"remote editing-only jobs are still bookable without a venue");
  assert(creationBooking.requirements.some(requirement=>requirement.includes("passwords")),"the credential-sharing warning carries over");
  assert(creationBooking.extraFields.every(field=>field.key!=="deliverables"&&field.key!=="turnaround"),"booking fields must not reuse the guided listing question keys");

  console.log("PASS: 13 public category records, household retail flags/definition parity, content-creation service flags/definition parity and shoot booking profile, enquiry-only safeguards, digital skills/questions, remote consultation profile, turkey/duck mapping");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>setTimeout(()=>process.exit(process.exitCode??0),50));
