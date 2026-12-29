/**
 * Editorial layer for marketplace category pages.
 *
 * AdSense returned "Low value content" for ibomvendorshub.com. Beyond the thin
 * listing pages handled by content-quality.ts, the second cause was the category
 * pages: 22 of 31 active categories had zero live listings, and every one of
 * those rendered nothing but a bare "Nothing matched that search" box behind a
 * link from the main navigation. A reviewer clicking through the nav therefore
 * met a wall of empty pages.
 *
 * Each entry below is written from how this platform actually works — merchant
 * verification (NIN and Proof of Residence, 48-hour review), Delivery PIN payout
 * protection, dispatch versus shop pickup, LGA delivery pricing, the fixed /
 * starting-from / quotation price types, made-to-order production stages,
 * site-readiness checklists for the trades, and scheduled property inspections
 * with transparent fees. Nothing here invents vendor claims, stock, prices or
 * statistics; it explains what a buyer should check and how fulfilment runs for
 * that trade in Akwa Ibom.
 *
 * The copy renders on every category page, so it also deepens the 9 categories
 * that do have listings. Where a category is empty the seller note carries the
 * page instead of an apology.
 */

export interface CategoryGuide {
  /** What this trade covers locally, in two or three sentences. */
  intro: string;
  /** Concrete things a buyer should confirm before paying. */
  buyerChecklist: string[];
  /** How ordering, booking and fulfilment actually run for this trade here. */
  fulfilment: string;
  /** Invitation shown when the category has no live listings yet. */
  sellerNote: string;
}

export const CATEGORY_GUIDES: Record<string, CategoryGuide> = {
  "fashion-clothing": {
    intro:
      "Clothing listings across Akwa Ibom run from ready-to-wear dresses and kaftans sold off the peg to made-to-order outfits cut from your own measurements. Uyo boutiques and independent tailors both sell here, and the two behave differently at checkout, so the price type on a listing tells you which one you are looking at.",
    buyerChecklist: [
      "Check the price type: a fixed price is a ready-to-wear item, while a starting-from price or quotation means the outfit is cut for you and the final cost depends on fabric and finishing.",
      "Confirm whether fabric is included. Many made-to-order listings quote labour only, so ask before assuming the material is part of the price.",
      "Send accurate measurements and keep the vendor's confirmation of them — bust, waist, hip, length and sleeve are the ones that cause most remakes.",
      "Ask for the production timeline in writing and note the occasion date, especially for weddings and December parties when Uyo tailors book out weeks ahead.",
    ],
    fulfilment:
      "Made-to-order outfits move through visible production stages on the vendor's storefront, so you can see whether your piece is cut, sewn or finished rather than guessing from a WhatsApp reply. Payment is released to the tailor only after you confirm the outfit at delivery or collect it from the shop and share your secret 6-digit Delivery PIN.",
    sellerNote:
      "Boutiques, tailors and fabric sellers in Uyo, Ikot Ekpene, Eket and Oron can open a storefront here and publish ready-to-wear stock alongside made-to-order listings with their own measurement and quotation flow.",
  },
  "food-restaurants": {
    intro:
      "Kitchens, caterers, bakeries and restaurants across Akwa Ibom publish menus with portion sizes and preparation times, covering everything from a single plate of afang to full event catering. Because food is time-sensitive, listings here state whether an order is cooked to order, pre-made, or scheduled for an event date.",
    buyerChecklist: [
      "Read the portion size and serving count before ordering — a 'family size' plate varies considerably between kitchens.",
      "Check the prep time, not just the delivery window. Made-to-order soups and grilled items need cooking time before dispatch begins.",
      "For events, confirm the serving date, delivery time slot and whether chafing dishes, serving staff or utensils are included.",
      "Ask about allergens and ingredient substitutions directly through the listing contact form rather than assuming a standard recipe.",
    ],
    fulfilment:
      "Intra-Uyo dispatch and shop pickup are both offered, with pickup usually the faster option for a single meal because it skips the rider queue. Catered event orders are held until you confirm delivery with your 6-digit Delivery PIN, so the kitchen is not paid before the food reaches your venue.",
    sellerNote:
      "Restaurants, cake bakers, small-chops vendors and event caterers can list menus with prep times and delivery zones, and take scheduled orders for weddings, birthdays and corporate events across Akwa Ibom.",
  },
  "beauty-personal-care": {
    intro:
      "This category covers both beauty products and the services that go with them — makeup artists, gele tying, braiding, nails, barbing and skincare retail across Uyo and Akwa Ibom. Service listings are bookable appointments, while product listings are items you can add to a cart outright.",
    buyerChecklist: [
      "Confirm whether a listing is a service appointment or a product for sale; the badge on the card shows 'Service' for bookings.",
      "For makeup and gele work, ask what the quoted session covers — trial runs, false lashes, accessories and travel to your venue are commonly priced separately.",
      "Check the artist's location and whether they travel to you within Uyo or to outer LGAs, and what the travel charge is.",
      "For skincare and cosmetic products, verify the expiry date and that the item is sealed before you accept delivery.",
    ],
    fulfilment:
      "Beauty services are booked for a date and time and can carry a starting price where the final cost depends on the look or the number of people attending. Product orders follow the standard flow: dispatch or shop pickup, then payout released once you confirm with your Delivery PIN.",
    sellerNote:
      "Makeup artists, gele specialists, braiders, barbers and skincare retailers can publish their price lists and take dated bookings, so clients reserve a slot instead of queuing in your DMs.",
  },
  "electronics-gadgets": {
    intro:
      "Phones, laptops, power and home electronics sold by Akwa Ibom retailers, with specifications, brand warranty notes, variants and live stock counts published on each listing. Because gadget prices move with exchange rates, the listing you see reflects the vendor's current stock rather than a catalogue from months ago.",
    buyerChecklist: [
      "Read the specification list and the condition field — new, UK-used and refurbished items are sold side by side in this market and priced very differently.",
      "Ask what the warranty actually covers, for how long, and whether it is a manufacturer warranty or a shop warranty handled by the vendor.",
      "Confirm the variant you want is in stock; colour, storage and RAM options frequently sell out at different rates.",
      "Test the device in front of the rider or at the shop before releasing your Delivery PIN — power on, check the screen, ports and battery health.",
    ],
    fulfilment:
      "Gadgets are usually dispatched within Uyo the same day when ordered early, and shipped to outer LGAs on the vendor's stated delivery timeline. Payout waits for your confirmation, which matters most for high-value items you want to inspect before the money moves.",
    sellerNote:
      "Phone shops, computer dealers and solar-electronics retailers can list specifications, variants and warranty terms so buyers compare properly instead of negotiating blind.",
  },
  "general-retail": {
    intro:
      "Mixed-stock retailers and general merchants in Uyo and across Akwa Ibom who sell across several product lines rather than one specialism. These storefronts typically hold household goods, provisions, accessories and gifts together, which makes them useful for one combined order instead of several separate deliveries.",
    buyerChecklist: [
      "Browse the vendor's full catalogue before ordering — combining items from one store into one delivery usually costs less than separate dispatches.",
      "Check whether the listing price is fixed or a starting price, since mixed-stock shops often quote from a base figure depending on size or quantity.",
      "Ask about quantity or wholesale pricing if you are buying in bulk for an event or for resale.",
      "Confirm the delivery charge to your LGA, because general retailers frequently dispatch from a single Uyo location.",
    ],
    fulfilment:
      "Orders are packed and sent by dispatch rider or held for shop pickup, with the vendor's stated preparation time applying to made-to-order or bundled items. Your Delivery PIN confirmation is what releases payment to the merchant.",
    sellerNote:
      "General merchants and provisions stores can list their full range on one storefront so buyers see everything you stock, not just what happens to be on your status today.",
  },
  "house-agents-realtors": {
    intro:
      "Verified property agents and realtors listing houses, apartments, shops and land for rent or sale across Uyo and the wider state. Property listings on this platform are inquiry-based rather than cart-based, and they carry scheduled inspection windows with transparent inspection fees.",
    buyerChecklist: [
      "Confirm the inspection fee and what it covers before booking a viewing — it is separate from rent or purchase money and is normally non-refundable.",
      "Ask the agent to state their authority: are they the owner, a mandated agent, or a sub-agent working from another listing?",
      "Never pay rent, a deposit or a 'form fee' before you have physically inspected the property and seen documentation.",
      "Check the stated location against what you see on the visit, and verify service charge, caution fee and any agency commission in writing.",
    ],
    fulfilment:
      "You enquire through the listing, agree an inspection window with the agent, and only then proceed to negotiation. The platform does not process rent payments; its protection here is that agents are verified merchants and every enquiry and fee is on the record.",
    sellerNote:
      "Estate agents, landlords and property developers can publish verified listings with inspection windows and clear fee structures, which reduces the wasted viewings caused by unclear pricing.",
  },
  "shoes-footwear": {
    intro:
      "Ready-made shoes, sandals, sneakers and boots, plus made-to-order leather work from Akwa Ibom shoemakers and cobblers. Sizing is the main risk in this category, so listings that state a size chart or accept custom measurements are worth the extra reading time.",
    buyerChecklist: [
      "Confirm the size system used — Nigerian, UK and US sizing differ by a full step or more, and a vendor's '42' may not match your usual 42.",
      "For made-to-order shoes, ask whether the vendor takes a foot measurement or works from a size number alone.",
      "Check the material stated on the listing: genuine leather, synthetic and canvas wear very differently in a humid climate.",
      "Ask about repair or adjustment if the fit is slightly off, particularly for bespoke pairs that cannot be resold.",
    ],
    fulfilment:
      "Off-the-shelf pairs dispatch like any other product, while bespoke shoes carry a production timeline the vendor sets when they accept the order. In both cases payment is released only after you inspect the pair at delivery or pickup and share your Delivery PIN.",
    sellerNote:
      "Shoemakers, sneaker retailers and cobblers can list sizes, materials and made-to-order timelines so customers order the right pair the first time.",
  },
  "services-professionals": {
    intro:
      "Skilled professional services that are neither a physical product nor a building trade — consultants, photographers, planners, accountants, legal and business support offered across Akwa Ibom. These listings are usually quoted per project or per session rather than priced on a shelf.",
    buyerChecklist: [
      "Ask for a written scope: what deliverables are included, how many revisions, and what falls outside the quoted fee.",
      "Confirm whether the price shown is fixed, a starting price or a quotation request — professional work is most often quoted after a brief.",
      "Check the vendor's stated turnaround and whether they work on-site in Uyo or remotely.",
      "Agree payment milestones for larger engagements instead of paying the full fee upfront.",
    ],
    fulfilment:
      "You submit your brief through the listing, receive a quote, and agree terms before work starts. Completed engagements are confirmed by you, and the Delivery PIN mechanism holds payment until you accept the deliverable.",
    sellerNote:
      "Consultants, photographers, planners and business-support professionals can present their services with clear scopes and quotation flows instead of competing on price in DMs.",
  },
  "counseling-guidance": {
    intro:
      "Counselling, mentoring and guidance services offered to individuals, families, students and small business owners in Akwa Ibom. Sessions are booked by appointment and are typically confidential one-to-one conversations, in person or remote.",
    buyerChecklist: [
      "Ask about the counsellor's training, accreditation or professional affiliation before booking, and check it is stated on the listing.",
      "Confirm session length, format (in person, phone or video) and the fee per session rather than assuming a package.",
      "Clarify confidentiality terms and the limits to them in writing.",
      "For a minor or a dependent, confirm who must consent to the sessions.",
    ],
    fulfilment:
      "Sessions are booked for an agreed date and time, with a starting price where the total depends on the number of sessions. Payment is released after the session you confirm, so you are not paying in bulk for appointments you have not received.",
    sellerNote:
      "Counsellors, mentors and guidance practitioners can list their qualifications and session structure so clients book with confidence and understand exactly what a session includes.",
  },
  "artisans-carpentry-woodwork": {
    intro:
      "Carpenters, furniture makers and woodworkers serving Uyo and neighbouring LGAs, covering bespoke furniture, wardrobes, kitchen cabinets, doors, roofing carpentry and repairs. Most work here is quoted rather than priced, because the cost depends on timber, dimensions and finishing.",
    buyerChecklist: [
      "Get the site measured before accepting a quote — a wardrobe or cabinet quoted from a rough description will not fit an unmeasured alcove.",
      "Agree the timber type and grade in writing; hardwood, plywood and MDF are priced and behave very differently.",
      "Confirm what finishing is included: sanding, staining, painting, handles, hinges and installation.",
      "Set a completion date and a payment schedule, and keep a balance until you have inspected the installed work.",
    ],
    fulfilment:
      "The vendor collects a site-readiness checklist upfront so they arrive knowing access, power, measurements and whether the space is cleared. Work is quoted from that checklist, tracked through production stages, and paid out only once you confirm the finished installation.",
    sellerNote:
      "Carpenters and furniture makers can publish their trade profile, collect site-readiness details before quoting, and show completed work instead of relying on referrals alone.",
  },
  "artisans-electrical-solar": {
    intro:
      "Electricians, solar installers and generator technicians handling domestic wiring, inverter and solar setups, borehole pump wiring, and fault diagnosis across Akwa Ibom. Given how much of the state runs on inverters and solar, this trade covers both installation and ongoing maintenance.",
    buyerChecklist: [
      "Ask whether the quote is for diagnosis only or includes parts and labour, and get any parts priced separately.",
      "For solar and inverter work, confirm battery type and capacity, panel wattage, inverter rating and the warranty on each component.",
      "Check that the technician will test the installation with you present before leaving, including load behaviour.",
      "Agree what call-back cover applies if the fault returns within a set period.",
    ],
    fulfilment:
      "A site-readiness checklist is collected before the visit, covering existing wiring, supply type, roof or mounting conditions and access. Quotes are issued from that information, and payment is held until you confirm the work is complete and functioning.",
    sellerNote:
      "Electricians, solar installers and generator technicians can list their services and collect site details in advance, so visits are quoted accurately instead of turning into negotiations on the doorstep.",
  },
  "artisans-plumbing-water": {
    intro:
      "Plumbers, borehole drillers and water technicians serving homes and businesses in Uyo and the outer LGAs — pipe repairs, bathroom and kitchen fittings, water tank installation, pump servicing and borehole work.",
    buyerChecklist: [
      "Establish whether the job is a repair or a replacement before accepting a price; a leaking fitting may need only a washer or may need the whole unit.",
      "For borehole and tank work, confirm depth, tank capacity, pump rating and who handles any permits or neighbour access.",
      "Ask if parts are included and get the make and grade of anything being installed.",
      "Require the technician to test flow and check for leaks with you present before payment is released.",
    ],
    fulfilment:
      "Site-readiness details — water source, existing pipework, access and power — are collected upfront so the quote reflects the actual job. Payout follows your confirmation that the work has been completed and tested.",
    sellerNote:
      "Plumbers, borehole drillers and water technicians can publish their specialisms and receive jobs with site details already attached.",
  },
  "artisans-pop-painting-finishing": {
    intro:
      "POP ceiling installers, painters, tilers and screeding specialists working on homes and shops across Uyo and Akwa Ibom — the finishing trades that determine how a completed build actually looks. Work is usually measured per square metre or per room, so accurate measurements are the difference between a fair quote and a disputed one.",
    buyerChecklist: [
      "Get surface areas measured and quoted per room or per square metre, not as a single lump sum.",
      "For painting, confirm the number of coats, the surface preparation included, and the paint brand and quality tier.",
      "For POP and tiling, ask what the quote excludes — commonly lighting points, scaffolding, skirting and waste removal.",
      "Agree drying and curing times, and protect yourself against paying before work has properly set.",
    ],
    fulfilment:
      "A site-readiness checklist confirms whether the building is vacant, whether surfaces are prepared, and whether power and water are available. Progress is tracked through stages, and payment is released when you confirm the finish meets what was quoted.",
    sellerNote:
      "POP installers, painters, tilers and finishing specialists can present measured, per-room quoting so clients understand exactly what a price covers.",
  },
  "artisans-masonry-welding-construction": {
    intro:
      "Bricklayers, welders, aluminium fabricators and roofers — the structural and fabrication trades behind building and gate work across Akwa Ibom. These are multi-day jobs where materials and labour are usually quoted separately.",
    buyerChecklist: [
      "Separate material cost from labour cost in the quote, and agree who buys the materials and keeps the receipts.",
      "For welding and aluminium work, confirm gauge, finish and whether installation and painting are included.",
      "For roofing, check timber treatment, sheet gauge and who is responsible for any damage discovered once the old covering is lifted.",
      "Set stage payments against visible milestones rather than calendar dates, and retain a balance until completion.",
    ],
    fulfilment:
      "Site-readiness information — access, existing structure, ground conditions and power — is collected before the quote is issued, and the job is tracked through its stages. Your confirmation at each milestone is what moves payment forward.",
    sellerNote:
      "Bricklayers, welders, aluminium fabricators and roofers can take structured jobs with site details attached and get paid against confirmed milestones.",
  },
  "artisans-ac-auto-mechanical": {
    intro:
      "Air-conditioning and refrigeration technicians, auto mechanics and vulcanizers. This group covers both fixed-site work — servicing a split unit or a freezer — and roadside or workshop vehicle repairs across Uyo and the outer LGAs.",
    buyerChecklist: [
      "Ask for the diagnosis first and the repair price second, so you are not agreeing to work before the fault is identified.",
      "For AC and fridge work, confirm whether gas recharging, filter cleaning, compressor work or a full service is quoted, and check warranty on parts.",
      "For vehicle repairs, insist on seeing the removed part and on an itemised list of what was replaced.",
      "Agree whether the job is done at your location or in the workshop, and who covers towing or transport.",
    ],
    fulfilment:
      "Site or vehicle details are collected upfront so the technician arrives with the right parts and tools. Payment is released after you confirm the unit cools, the vehicle runs, or the repair holds.",
    sellerNote:
      "AC and refrigeration technicians, mechanics and vulcanizers can list their specialisms and take jobs with the diagnostic details already recorded.",
  },
  "artisans-home-domestic-trades": {
    intro:
      "Cleaning crews, laundry and dry-cleaning services, fumigation providers and cobblers — the recurring household trades most families in Uyo use on a weekly or monthly basis rather than as one-off projects.",
    buyerChecklist: [
      "Confirm the scope: how many rooms or items, what products and equipment are used, and whether consumables are included.",
      "For laundry, agree pricing per item or per bag and how delicate or stained items are handled.",
      "For fumigation, ask what chemical is used, whether the premises must be vacated, and for how long.",
      "For recurring service, agree a schedule and a standing rate rather than re-quoting each visit.",
    ],
    fulfilment:
      "These are typically booked services with a stated turnaround — same-day cleaning, next-day laundry return, or a scheduled fumigation window. Payout follows your confirmation that the service was delivered as agreed.",
    sellerNote:
      "Cleaners, laundries, fumigation teams and cobblers can offer standing bookings and published rates so customers stop re-negotiating every visit.",
  },
  "agriculture-livestock": {
    intro:
      "Farm produce, poultry, fish, livestock, feed and farm inputs supplied by Akwa Ibom farmers and agribusinesses. Because these are living or perishable goods, condition, weight and transport arrangements matter more here than in any other category.",
    buyerChecklist: [
      "Confirm unit of sale — per bird, per crate, per bag, per kilogram — and the expected weight or size range.",
      "For livestock and poultry, ask about age, breed, vaccination history and whether the animal is sold live or dressed.",
      "Agree transport clearly: who arranges it, what it costs to your LGA, and who bears losses in transit.",
      "For perishables, confirm harvest or slaughter timing so the goods travel fresh rather than sitting overnight.",
    ],
    fulfilment:
      "Bulk and livestock orders are usually quoted rather than carted, with delivery arranged per consignment and pickup at the farm as a common option. Payment is released once you have inspected what arrived and confirmed with your Delivery PIN.",
    sellerNote:
      "Farmers, poultry operators, fish farmers and agro-dealers can list produce with units, weights and delivery arrangements so buyers can order in bulk with confidence.",
  },
  "events-rentals": {
    intro:
      "Event equipment and service rentals — canopies, chairs, tables, staging, sound, lighting, décor and photo or video coverage for weddings, birthdays, funerals and corporate events across Akwa Ibom.",
    buyerChecklist: [
      "Confirm quantity, not just item type: the number of chairs, canopy sizes, and hours of sound or lighting cover.",
      "Ask what is included beyond the item itself — delivery, setup, an attendant during the event, and teardown.",
      "Agree the deposit, the balance due date, and liability for damage or loss during the hire period.",
      "Book early for December and Easter, when Uyo event inventory is largely committed weeks in advance.",
    ],
    fulfilment:
      "Rentals are booked against an event date with setup and collection times agreed in advance, and the vendor is paid after the event is delivered and confirmed. Deposits and balances are tracked on the order rather than in a chat thread.",
    sellerNote:
      "Equipment hirers, decorators, sound engineers and event suppliers can publish inventory with quantities and hire terms so planners can budget properly.",
  },
  "hotels-shortlets": {
    intro:
      "Hotels, guest houses and shortlet apartments available for stays in Uyo and other Akwa Ibom towns. Listings in this category describe the unit and its amenities so travellers and visiting families can compare before they commit to a night.",
    buyerChecklist: [
      "Confirm exactly what the nightly rate includes — breakfast, power supply, security, cleaning and any service charge.",
      "Ask about power backup, since inverter or generator coverage hours differ widely between properties.",
      "Verify the room type, bed configuration and maximum occupancy rather than relying on photos alone.",
      "Check the cancellation and refund position before paying, especially for events with fixed dates.",
    ],
    fulfilment:
      "Availability is agreed with the property for your dates before payment, and the booking is confirmed on the record. Inspection on arrival is your opportunity to raise anything that does not match the listing before the stay is confirmed.",
    sellerNote:
      "Hotels, guest houses and shortlet owners can list units with amenities, rates and availability so guests book directly instead of through unverified intermediaries.",
  },
  "transport-logistics": {
    intro:
      "Haulage, dispatch, moving and freight services operating within Akwa Ibom and between the state and other parts of Nigeria — from a single parcel across Uyo to a full household relocation or intercity consignment.",
    buyerChecklist: [
      "State the pickup and drop-off addresses precisely, including LGA, so the quote reflects real distance.",
      "Confirm what is included: loading, offloading, packing materials, and any helper or labour charges.",
      "Ask about insurance or liability cover for goods in transit, and what the limit is.",
      "For intercity moves, agree a delivery window and a contactable driver rather than an open-ended 'few days'.",
    ],
    fulfilment:
      "Jobs are quoted from the route and load details you provide, then tracked through pickup, transit and delivery. Your confirmation at drop-off is what releases payment to the operator.",
    sellerNote:
      "Dispatch riders, haulage operators and moving companies can publish routes, capacity and rates so customers can compare options instead of hailing a driver.",
  },
  "groceries-foodstuff": {
    intro:
      "Staples, provisions and market foodstuff — rice, beans, garri, palm oil, yam, tomatoes, peppers and tinned goods — sold by Akwa Ibom retailers in both retail and bulk quantities, from a single measure for one household to a full bag for a caterer or a provision store.",
    buyerChecklist: [
      "Confirm the unit and measure: a 'bag' of rice or a 'paint bucket' of palm oil varies by seller, so check the stated weight or volume.",
      "Look at the production and expiry dates on packaged goods, and ask for them before ordering.",
      "For bulk purchases, ask whether the price includes transport to your LGA or is pickup only.",
      "Check quality grading where it applies — for example foreign versus local rice, or the grade of palm oil.",
    ],
    fulfilment:
      "Retail quantities dispatch like any other product, while bulk orders are frequently arranged for shop pickup or scheduled delivery because of weight. Payment is released after you have checked quantities and condition.",
    sellerNote:
      "Provision stores, foodstuff dealers and bulk suppliers can list measures, grades and bulk rates so households and caterers can plan their market runs.",
  },
  "building-materials-hardware": {
    intro:
      "Cement, iron rods, blocks, roofing sheets, plumbing and electrical fittings, paints and general hardware supplied by Akwa Ibom dealers to site owners, contractors and DIY households.",
    buyerChecklist: [
      "Confirm brand, grade and size — cement bag weight, rod diameter and length, sheet gauge and profile all affect price and fitness for purpose.",
      "Ask whether the price includes offloading at your site, which is often charged separately for heavy goods.",
      "Check delivery cost to your site location and any minimum order quantity for dispatch.",
      "For a build, get a written quote covering the full schedule of materials so prices do not shift mid-project.",
    ],
    fulfilment:
      "Materials are quoted or priced per unit, delivered to site on an agreed day, and counted with you present at offloading. Your confirmation of the delivered quantity is what releases payment.",
    sellerNote:
      "Building material dealers and hardware stores can publish unit prices, grades and delivery terms so site owners can budget a project accurately.",
  },
  "education-training": {
    intro:
      "Training providers, coaching centres, vocational programmes and professional development courses offered in Akwa Ibom — from exam preparation and skill certifications to business and computer training.",
    buyerChecklist: [
      "Confirm the curriculum, total contact hours and the schedule, including whether classes are weekday, weekend or evening.",
      "Ask what the fee covers: materials, examination and certification fees are frequently separate.",
      "Verify the awarding body for any certificate, and whether it is issued by the provider or an external institution.",
      "Check class size and venue location within Uyo or your LGA before paying.",
    ],
    fulfilment:
      "Enrolment is agreed for a cohort or session with dates fixed in advance, and fees can be staged rather than paid wholly upfront. Confirmation of attendance and completion is what closes out the engagement.",
    sellerNote:
      "Training centres, coaches and vocational providers can publish curricula, schedules and fees so students compare programmes on substance.",
  },
  "printing-branding": {
    intro:
      "Print and branding work — business cards, flyers, banners, stickers, roll-ups, ID cards, uniforms and branded merchandise produced for Akwa Ibom businesses, churches, schools and event organisers.",
    buyerChecklist: [
      "Confirm quantity, sizes and material specification before approving a proof; unit price drops sharply at higher volumes.",
      "Supply print-ready artwork and check the file requirements, or agree who designs it and what that costs.",
      "Ask for a digital proof and approve it in writing before production starts — reprints after approval are usually chargeable.",
      "Confirm turnaround against your event or campaign date, and whether delivery is included.",
    ],
    fulfilment:
      "Jobs are quoted from your specification, move through proofing to production, and are delivered or held for pickup once complete. Payment is released after you have checked the finished print against the approved proof.",
    sellerNote:
      "Print shops, sign makers and branding studios can list products with material specs, quantity pricing and turnaround so clients can order without a long back-and-forth.",
  },
  "automobiles-vehicle-sales": {
    intro:
      "Cars, buses, motorcycles and vehicle parts offered by Akwa Ibom dealers and private sellers. Vehicle listings are inquiry-based: the transaction is agreed between buyer and seller after inspection, not completed through a cart.",
    buyerChecklist: [
      "Inspect the vehicle physically before any payment — check the engine, chassis, body condition, tyres and interior against what the listing states.",
      "Verify the vehicle documents, year of manufacture and ownership history, and confirm nothing is outstanding on the paperwork.",
      "Ask about accident or flood history and look for the signs of either, including paint mismatches and interior damp.",
      "Agree in writing what is included: spare key, jack, warranty, and who pays for transfer of ownership.",
    ],
    fulfilment:
      "You enquire through the listing, arrange an inspection, and negotiate directly with the verified dealer. The platform's role is merchant verification and a documented enquiry trail rather than holding vehicle funds.",
    sellerNote:
      "Car dealers, motorcycle sellers and auto-parts businesses can publish detailed listings with photographs and specifications so serious buyers come prepared.",
  },
  "digital-online-services": {
    intro:
      "Websites, apps, graphic design, social media management, content writing, marketing and other services delivered remotely by Akwa Ibom-based practitioners — working from Uyo or anywhere else in the state — to clients wherever they happen to be.",
    buyerChecklist: [
      "Get the deliverables itemised in writing: number of pages or designs, revision rounds, file formats and source-file ownership.",
      "Agree who owns the accounts, domains and hosting, and how access is handed over at the end.",
      "Confirm the timeline, the communication channel and what happens if a milestone slips.",
      "For ongoing work such as social media management, fix the monthly scope and reporting expectations before starting.",
    ],
    fulfilment:
      "Projects are quoted from your brief and paid against confirmed milestones, with the balance held until you have received the deliverables and any handover access. Remote delivery means inspection is the files and working links, not a physical drop-off.",
    sellerNote:
      "Designers, developers, marketers and writers can present portfolios, service scopes and milestone pricing so clients can brief properly from the start.",
  },
  "wines-drinks": {
    intro:
      "Wines, spirits, soft drinks, juices and packaged beverages supplied by Akwa Ibom retailers for household use, celebrations and event catering. Because these are sealed consumables, authenticity and storage conditions are the things worth checking.",
    buyerChecklist: [
      "Confirm the product is sealed and check the label, batch and expiry or best-before date on arrival.",
      "Ask about storage and whether the item has been kept cool, which matters for wine in a hot climate.",
      "For events, confirm quantity per case, glass or crate sizes, and whether chilled delivery is available.",
      "Check delivery restrictions to your LGA, since glassware and heavy crates are sometimes pickup-only.",
    ],
    fulfilment:
      "Orders dispatch for delivery or are held for shop pickup, with bulk event orders usually scheduled for a specific date and time. Payment is released once you have verified the items are sealed and correct.",
    sellerNote:
      "Wine merchants, drinks dealers and event suppliers can list brands, case sizes and chilled-delivery options so hosts can order for an event in one go.",
  },
  "security-service": {
    intro:
      "Security services for homes, shops, building sites and events in Uyo and across Akwa Ibom — manned guarding, CCTV and alarm installation, access control, and event security cover for weddings, funerals and corporate functions.",
    buyerChecklist: [
      "Confirm whether the provider supplies guards, equipment, or both, and exactly what the quoted figure covers.",
      "For installations, ask about equipment make and model, warranty, and who handles maintenance and repairs afterwards.",
      "Agree shift patterns, guard numbers and supervision arrangements for manned services, and check licensing or registration.",
      "For events, confirm the number of personnel, their hours and who manages them on the day.",
    ],
    fulfilment:
      "Installations are quoted from a site-readiness assessment and paid on confirmed completion, while manned services are engaged on an agreed schedule with recurring confirmation of cover delivered.",
    sellerNote:
      "Security companies and CCTV installers can publish service scopes, equipment specifications and cover options so clients can compare providers properly.",
  },
  "branding-packaging": {
    intro:
      "Packaging and presentation supplies for Akwa Ibom businesses — branded boxes, bags, bottles, labels, sealing materials and custom packaging for food vendors, boutiques, cosmetics sellers and online retailers.",
    buyerChecklist: [
      "Confirm the exact dimensions and capacity of the packaging, and order a sample before committing to a bulk run.",
      "Ask about minimum order quantity, which is often set by the production process rather than the supplier.",
      "Check whether branding is printed, embossed or applied as a sticker, and the setup cost for artwork plates.",
      "Agree lead time for custom runs, since branded packaging is produced rather than picked from stock.",
    ],
    fulfilment:
      "Standard packaging is stocked and dispatched, while custom branded runs are quoted from your artwork and quantity and delivered on an agreed production date. Your confirmation of the delivered run releases payment.",
    sellerNote:
      "Packaging suppliers and branding manufacturers can list sizes, materials and minimum order quantities so small businesses can plan their packaging costs.",
  },
  "private-tutor": {
    intro:
      "Private tutors offering one-to-one or small-group lessons to students in Uyo and across Akwa Ibom — core subjects, exam preparation for WAEC, NECO and JAMB, and enrichment lessons for younger pupils.",
    buyerChecklist: [
      "Confirm the subjects, levels and exam boards the tutor actually covers rather than a general 'all subjects' claim.",
      "Ask about qualifications, teaching experience and whether references from past students are available.",
      "Agree the lesson length, frequency, venue (your home, the tutor's, or online) and the rate per session.",
      "Set measurable goals for the term so progress can be reviewed rather than assumed.",
    ],
    fulfilment:
      "Lessons are booked on a schedule with a per-session or per-term rate, and payment follows confirmed delivery of the agreed sessions. A trial lesson is a reasonable first step before committing to a term.",
    sellerNote:
      "Private tutors and lesson coaches can list their subjects, qualifications and rates so parents can match a tutor to a specific need.",
  },
  "household-products": {
    intro:
      "Everyday household goods for homes in Uyo and across Akwa Ibom — kitchenware, storage, bedding, cleaning supplies, small appliances and home accessories sold by local retailers, as single items or as complete sets.",
    buyerChecklist: [
      "Check stated dimensions and capacity, particularly for storage items, cookware and bedding sizes.",
      "Confirm material and build quality, since lookalike household goods vary widely in durability.",
      "Look at whether the listing is a single item or a set, and how many pieces a set contains.",
      "Ask about delivery cost for bulky or heavy items to your LGA before ordering.",
    ],
    fulfilment:
      "Household goods dispatch by rider for smaller items and by arranged delivery for bulky ones, with shop pickup often the cheapest option. Your confirmation on receipt releases payment to the retailer.",
    sellerNote:
      "Household goods retailers and home-accessory sellers can list dimensions, set contents and materials so shoppers buy the right item without a return.",
  },
  "content-creation": {
    intro:
      "Content creators across Akwa Ibom who work phone-first: mobile photographers and videographers who shoot at your shop, market stall, salon or event, and editors who cut those clips into reels, product photos and social posts. This is content made to be published rather than studio portraits made to be printed, so a listing here should tell you exactly which files you end up holding.",
    buyerChecklist: [
      "Confirm the finished deliverables in numbers: how many edited photos, the video length and orientation, whether captions are written, and how many revision rounds are included.",
      "Agree the shoot date, the location and how long the session runs, plus who pays transport if the creator travels outside their own town to reach you.",
      "Ask to see recent work actually shot on a phone for a business like yours, since phone-first content looks different from studio or DSLR photography.",
      "Settle file ownership before payment — whether you receive the unedited originals, and whether the creator may reuse the finished work in their own portfolio.",
    ],
    fulfilment:
      "A booking starts as a request: the creator confirms your date, location and scope, and you agree the deliverables and the price before any deposit is paid. Editing-only work runs remotely — you send your raw files and receive the finished cut. Payment is held until the final files reach you and you enter your secret 6-digit Delivery PIN, so a draft you have not approved does not release the payout.",
    sellerNote:
      "Mobile photographers, videographers, editors and social content creators in Uyo, Ikot Ekpene, Eket and Oron can list shoot packages, reels and editing-only services with clear deliverables and turnaround times.",
  },
};

/** Every slug covered by the editorial layer, for the coverage test. */
export const CATEGORY_GUIDE_SLUGS = Object.keys(CATEGORY_GUIDES);

export function categoryGuideFor(slug?: string | null): CategoryGuide | undefined {
  if (!slug) return undefined;
  return CATEGORY_GUIDES[slug];
}
