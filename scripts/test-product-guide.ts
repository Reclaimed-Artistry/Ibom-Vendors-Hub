import assert from "node:assert/strict";
import { PRODUCT_GUIDES, productGuide, selectionKind, agricultureSelection, descriptionExample, productQuestions } from "../src/lib/product-guide";
assert.equal(Object.keys(PRODUCT_GUIDES).length,29);
for(const [slug,guide] of Object.entries(PRODUCT_GUIDES)) {
 assert(guide.choices.length>=2 && guide.example.length>40,slug);
 assert(new Set(guide.choices).size===guide.choices.length);
 for(const choice of [...guide.choices,"Other"]) {
  assert(descriptionExample(slug,choice).length>20);
  assert(productQuestions(slug,choice,selectionKind(choice,guide)).length<=2);
 }
}
assert.equal(selectionKind("Tailoring service",productGuide("fashion-clothing")),"service");
assert.equal(selectionKind("Solar equipment",productGuide("artisans-electrical-solar")),"product");
assert.equal(selectionKind("Photography",productGuide("services-professionals")),"service");
assert.equal(agricultureSelection("Eggs"),"Eggs");
assert.equal(agricultureSelection("Other"),"Other farm produce");
assert(productGuide("new-category").choices.includes("Service"));
const household = productGuide("household-products");
assert(household.choices.length >= 100, "broad household product coverage");
for (const choice of [...household.choices, "Other"]) {
 assert.equal(selectionKind(choice, household), "product", `${choice} is a purchasable item, not a domestic service`);
 const questions = productQuestions("household-products", choice, "product");
 assert.deepEqual(questions.map(question => question.key), ["size_quantity", "item_details"]);
}
for (const choice of ["Cooking pots / casseroles", "Refrigerators / freezers", "Laundry detergent / soap", "Mops / buckets", "Toilet rolls / tissues / paper towels", "Bedsheets / pillowcases", "Sofas / armchairs", "Storage boxes / baskets", "Bulbs / light fittings", "Garden hand tools / watering cans", "Baby cots / high chairs", "Pet beds / bowls / litter trays"]) {
 assert(household.choices.includes(choice), choice);
}
// Content Creation is a booked service, not a shippable good. selectionKind() turns
// a choice into a product if its wording contains equipment/supplies/materials, so
// this pins the invariant that every offering a creator can pick stays a service —
// and that the guided form asks the two tailored questions rather than the generic
// "where do you offer this service?" fallback.
const creation = productGuide("content-creation");
assert(creation.service === true, "the content creation guide must be flagged as a service");
assert(creation.choices.length >= 5, "enough content offerings to describe the trade");
for (const choice of [...creation.choices, "Other"]) {
 assert.equal(selectionKind(choice, creation), "service", `${choice} is booked, not shipped`);
 assert.deepEqual(productQuestions("content-creation", choice, "service").map(q => q.key), ["shoot_or_edit", "finished_files"]);
}
for (const choice of ["Mobile photography", "Mobile videography", "Photo editing / retouching", "Video editing / reels"]) {
 assert(creation.choices.includes(choice), choice);
}
console.log(`PASS: 29 categories, ${household.choices.length} household product choices, ${creation.choices.length} content-creation service choices, Other/fallback choices, contextual examples, small question sets, item/service and farm mapping`);
