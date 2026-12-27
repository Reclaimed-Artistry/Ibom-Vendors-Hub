export interface GuideSection {
  id: string;
  heading: string;
  paragraphs: string[];
  bullets?: string[];
}

export interface GuideFaq {
  question: string;
  answer: string;
}

export interface MarketplaceGuide {
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingTime: string;
  publishedAt: string;
  updatedAt: string;
  audience: string;
  keyTakeaways: string[];
  sections: GuideSection[];
  faqs: GuideFaq[];
  ctaLabel: string;
  ctaHref: string;
  secondaryLabel: string;
  secondaryHref: string;
}

export const MARKETPLACE_GUIDES: MarketplaceGuide[] = [
  {
    slug: "safe-online-shopping-guide-akwa-ibom",
    title: "How to Shop Safely Online in Uyo and Across Akwa Ibom",
    summary:
      "A practical buyer guide to verifying local merchants, choosing dispatch or shop pickup, and using the 6-digit Delivery PIN so your payment stays protected until you inspect your order.",
    category: "Buyer Protection",
    readingTime: "6 min read",
    publishedAt: "2026-10-18",
    updatedAt: "2026-11-28",
    audience: "Shoppers in Akwa Ibom",
    keyTakeaways: [
      "Only transact through verified storefronts with active listings, published location details, and clear pricing types.",
      "Keep your secret 6-digit Delivery PIN private until the dispatch rider or vendor hands over the exact item you ordered.",
      "Compare pickup vs LGA delivery fees upfront and check vendor operating hours and prep times before checkout.",
    ],
    sections: [
      {
        id: "why-social-dm-shopping-fails",
        heading: "Why informal social-DM shopping carries avoidable risk",
        paragraphs: [
          "Across Uyo, Ikot Ekpene, Eket, and Oron, thousands of residents discover clothing boutiques, food vendors, phone technicians, and household suppliers through social feeds every week. The difficulty begins after sending a transfer in a direct message: there is no formal order reference, no structured fulfilment timeline, and no verifiable record if the parcel arrives incomplete or never ships.",
          "Using an organised local marketplace storefront replaces guesswork with transparency. Before paying a kobo, you can inspect a merchant's storefront address, business categories, operating hours, preparation times, and whether items are ready in stock or made to order.",
        ],
      },
      {
        id: "merchant-verification-standards",
        heading: "What merchant verification means on Ibom Vendors Hub",
        paragraphs: [
          "Every storefront approved on Ibom Vendors Hub undergoes identity and business verification before accepting public orders. During onboarding, business owners submit valid government identification (NIN) alongside proof of residence or physical operating premises in Akwa Ibom State.",
          "Verification does not replace common-sense inspection—especially for high-value electronics or bespoke items—but it ensures you are dealing with an accountable local business registered to a real individual and physical address.",
        ],
        bullets: [
          "Check the storefront header to confirm the vendor's city/LGA and current open or closed status.",
          "Look closely at pricing labels: fixed price, starting-from estimates (which may vary by scope), or custom quotation.",
          "Read verified-purchase reviews left by shoppers whose orders actually reached completed delivery.",
        ],
      },
      {
        id: "delivery-pin-protection",
        heading: "How the 6-digit Delivery PIN protects your payment",
        paragraphs: [
          "One of the most effective safeguards during local delivery is confirming physical handover before payout release. When you place a protected order, your account issues a unique 6-digit Delivery PIN linked to that order reference.",
          "Wait until the item reaches your door—or until you collect it at the merchant's shop—and verify the item condition, quantity, colour, and size before sharing your PIN. Once the PIN is validated or delivery is confirmed in your account, payout clears to the vendor.",
        ],
        bullets: [
          "Never send your Delivery PIN over WhatsApp or phone call before physically inspecting the package.",
          "For food orders, confirm temperature, sealing, and portion count at handoff.",
          "For electronics and appliances, verify model numbers, accessories, and stated warranty terms at pickup or delivery.",
        ],
      },
      {
        id: "made-to-order-and-pickup",
        heading: "Navigating made-to-order goods and vendor pickup",
        paragraphs: [
          "Many Akwa Ibom tailors, shoemakers, and bakers operate on made-to-order schedules rather than warehouse shelves. Made-to-order listings display an estimated production duration in days so you know upfront whether an outfit or cake fits your event date.",
          "If you live or work near the vendor's shop in Uyo, selecting vendor shop pickup waives dispatch fees and lets you inspect bespoke items face-to-face at collection.",
        ],
      },
    ],
    faqs: [
      {
        question: "Should I ever share my 6-digit Delivery PIN before the rider arrives?",
        answer:
          "No. Keep your Delivery PIN secret until the parcel is physically in your hands and matches your order reference and expected condition.",
      },
      {
        question: "How do I track an order placed with an Akwa Ibom vendor?",
        answer:
          "Visit the Track Order page with your IVH order reference and email or phone number, or open My Orders inside your customer account dashboard to follow every stage from payment confirmation to delivery.",
      },
      {
        question: "Are all products eligible for instant checkout?",
        answer:
          "Most retail, food, fashion, and household items support direct cart checkout. Custom services, artisans, and real estate listings use service bookings, quotation requests, or scheduled inspections instead.",
      },
    ],
    ctaLabel: "Browse verified products & services",
    ctaHref: "/browse",
    secondaryLabel: "Explore approved storefronts",
    secondaryHref: "/stores",
  },
  {
    slug: "start-your-online-storefront-akwa-ibom",
    title: "How Akwa Ibom Businesses Build Trust and Sell More Online",
    summary:
      "A step-by-step playbook for Uyo and Akwa Ibom entrepreneurs ready to move beyond WhatsApp statuses: structuring catalogues, pricing clearly, setting delivery zones, and winning repeat customers.",
    category: "Merchant Growth",
    readingTime: "7 min read",
    publishedAt: "2026-10-22",
    updatedAt: "2026-11-28",
    audience: "Local vendors & MSME owners",
    keyTakeaways: [
      "Storefronts with clear photographs and honest multi-sentence descriptions convert far better than one-word titles.",
      "Use multi-category classification and product variants (sizes, colours, capacities) so buyers do not have to DM for basic pricing.",
      "Accurate preparation times and delivery zone fees prevent cancellations and generate 5-star verified reviews.",
    ],
    sections: [
      {
        id: "beyond-whatsapp-status",
        heading: "Why a dedicated storefront beats repeating prices in DMs",
        paragraphs: [
          "Posting products solely on WhatsApp statuses or Instagram forces business owners to answer 'How much?' and 'Is it still available?' dozens of times a day. Worse, prospective customers searching Google for suppliers in Uyo, Eket, or Ikot Ekpene never discover businesses trapped inside private chat threads.",
          "A dedicated storefront gives your business its own shareable web address, searchable product catalogue, structured customer reviews, and an order dashboard that keeps every request organised in one place.",
        ],
      },
      {
        id: "writing-listings-that-convert",
        heading: "Writing clear product and service listings",
        paragraphs: [
          "The fastest way to build buyer confidence is specificity. Instead of naming a listing simply 'Jeans' or 'Cake', describe what makes the product worth buying: fabric weight or stretch, available waist sizes, whether colours run true to photo, serving size or flavour layers, and what accessories are included in the box.",
          "When items have multiple options—such as 12kg vs 6kg gas cylinders, S/M/L/XL tailoring sizes, or 128GB vs 256GB phone storage—configure proper variants so customers can pick their exact specification immediately.",
        ],
        bullets: [
          "Shoot photos in natural daylight against a tidy background; avoid blurry screenshots with cropped watermarks.",
          "Specify condition clearly (Brand New, Refurbished, Used, or Made to Order) plus realistic warranty coverage.",
          "Include turnaround days for custom tailoring, footwear, catering, and graphic branding jobs.",
        ],
      },
      {
        id: "fulfilment-and-lga-fees",
        heading: "Setting realistic delivery fees and pickup windows",
        paragraphs: [
          "Unexpected delivery surprises cause cart abandonment. Configure transparent dispatch pricing for Uyo metropolis alongside outer Akwa Ibom LGAs, and enable free shop pickup if customers can collect from a physical shop or office.",
          "Keep operating hours accurate in Africa/Lagos time so shoppers immediately know when same-day dispatch or kitchen prep is active.",
        ],
      },
      {
        id: "earning-verified-reviews",
        heading: "Turning delivered orders into lasting reputation",
        paragraphs: [
          "On Ibom Vendors Hub, only customers whose orders reach delivered or completed status can publish verified-purchase reviews. Communicating honestly when a fabric shade is out of stock, packing orders neatly, and confirming Delivery PINs cleanly at handoff naturally builds public ratings that sell on your behalf.",
        ],
      },
    ],
    faqs: [
      {
        question: "How much does it cost to open and keep a storefront?",
        answer:
          "Registering and owning a vendor storefront on Ibom Vendors Hub is free—there is no setup fee and no monthly subscription lock-in.",
      },
      {
        question: "Can one business sell across multiple categories?",
        answer:
          "Yes. During onboarding or in store settings, businesses can choose a primary category and additional categories—for instance combining Restaurants & Food with Wines & Drinks, or Fashion with Shoes & Footwear.",
      },
      {
        question: "How long does merchant verification take?",
        answer:
          "Submitted storefronts undergo a 48-hour review checking NIN, proof of residence, and category alignment before opening publicly.",
      },
    ],
    ctaLabel: "Open your free vendor storefront",
    ctaHref: "/sell",
    secondaryLabel: "Explore live Akwa Ibom vendors",
    secondaryHref: "/stores",
  },
  {
    slug: "hiring-verified-artisans-akwa-ibom",
    title: "Checklist for Hiring Electricians, Solar Installers, Plumbers & Carpenters in Akwa Ibom",
    summary:
      "How homeowners and business managers in Uyo and neighbouring LGAs should scope technical jobs, confirm site readiness, and avoid hidden labour disputes.",
    category: "Services & Trades",
    readingTime: "6 min read",
    publishedAt: "2026-10-28",
    updatedAt: "2026-11-28",
    audience: "Homeowners, landlords & facility managers",
    keyTakeaways: [
      "Separate workmanship quotes from hardware/material purchases before work begins on site.",
      "Document load capacity, pipe/electrical fault symptoms, and building access upfront during booking.",
      "Insist on functional testing (pressure test, voltage/load check, or solar inverter switchover) prior to final sign-off.",
    ],
    sections: [
      {
        id: "why-trade-bookings-go-wrong",
        heading: "Why home repair and installation jobs stall mid-way",
        paragraphs: [
          "Hiring a carpenter, electrician, borehole plumber, AC technician, or POP finisher through word-of-mouth often runs into the same snag: vague scope. A technician arrives expecting a 30-minute patch, discovers old wiring or damp walls, and quotes triple the expected bill after half the room is dismantled.",
          "Structured service booking solves this before tools touch the wall. By documenting the exact property area, fault symptoms, preferred visit date, and access readiness upfront, both homeowner and artisan agree on whether the first visit is a diagnostic inspection or a fixed-scope installation.",
        ],
      },
      {
        id: "electrical-and-solar-checks",
        heading: "Electrical, inverter, and solar installation checklist",
        paragraphs: [
          "Solar and backup-power installations have grown rapidly across Uyo, Eket, and Ikot Ekpene. Before commissioning an installer, list the appliances you intend to power (fridges, freezers, AC units, pumping machines, office routers) so cable gauge, inverter kVA rating, and battery capacity match real load—not guesswork.",
        ],
        bullets: [
          "Confirm whether conduit wiring, changeover switches, earthing rods, and surge protection are included in the quote.",
          "Inspect roof orientation, shading, and mounting rack material (galvanised steel vs aluminium) before panel mounting.",
          "Require a full grid-to-battery failover test while all promised appliances are running.",
        ],
      },
      {
        id: "plumbing-carpentry-finishing",
        heading: "Plumbing, POP ceiling, tiling, and carpentry essentials",
        paragraphs: [
          "For water, tiling, and custom woodwork projects, confirm measurement tolerances and material responsibility early. Decide upfront whether you are buying tiles, pipes, marine boards, or POP bags directly from a supplier or asking the artisan to procure and deliver receipts.",
        ],
        bullets: [
          "For borehole and overhead-tank work, confirm pipe pressure rating and float-switch wiring before trenches close.",
          "For custom wardrobes and kitchen cabinets, approve written measurements, board thickness, and hinge hardware specs.",
          "For painting and POP work, verify damp treatment on walls so fresh paint does not blister during rainy season.",
        ],
      },
    ],
    faqs: [
      {
        question: "What happens if an artisan job requires a site visit before final pricing?",
        answer:
          "Many skilled-trade listings use starting-from pricing or quotation requests. Book an initial inspection slot or submit measurements/photos via the quotation form so the vendor can issue a clear written estimate.",
      },
      {
        question: "Can I book services outside Uyo metropolis?",
        answer:
          "Yes, though technicians travelling to outer Akwa Ibom LGAs may include transport or mobilisation costs. Confirm LGA coverage and any call-out fee before confirming the visit.",
      },
    ],
    ctaLabel: "Find carpenters & skilled trades",
    ctaHref: "/browse?category=artisans-carpentry-woodwork",
    secondaryLabel: "Browse all service providers",
    secondaryHref: "/browse?kind=service",
  },
  {
    slug: "akwa-ibom-delivery-pickup-zones-guide",
    title: "Delivery and Pickup Guide Across Uyo and Akwa Ibom's 31 LGAs",
    summary:
      "Understand how delivery windows, preparation times, intra-Uyo dispatch, outer-LGA shipping, and shop pickup work when ordering from local businesses.",
    category: "Logistics & Fulfilment",
    readingTime: "7 min read",
    publishedAt: "2026-11-04",
    updatedAt: "2026-12-01",
    audience: "Shoppers & local merchants",
    keyTakeaways: [
      "Vendor dispatch fees reflect the distance between intra-Uyo addresses and outer Akwa Ibom LGAs.",
      "Shop pickup is free across supported vendors and ideal for fragile cakes, custom outfits, or urgent same-day needs.",
      "Pay close attention to kitchen prep times and made-to-order production estimates alongside dispatch windows.",
    ],
    sections: [
      {
        id: "uyo-vs-outer-lgas",
        heading: "How Uyo metropolis and outer-LGA deliveries differ",
        paragraphs: [
          "Most active merchants on Ibom Vendors Hub operate out of Uyo and nearby LGAs such as Ibesikpo Asutan and Uruan. Orders heading along major Uyo axes—Ewet Housing, Shelter Afrique, Osongama, Oron Road, Ikot Ekpene Road, Abak Road, and Nwaniba—can typically move via direct bike dispatch within hours once ready.",
          "Deliveries bound for Ikot Ekpene, Eket, Oron, Abak, Etinan, Ikot Abasi, or Ibiono Ibom involve longer transit legs or scheduled park/courier handoffs. Checking whether a vendor supports outer-LGA delivery at checkout prevents surprises after payment.",
        ],
      },
      {
        id: "prep-time-plus-transit",
        heading: "Preparation time vs transit time: reading order estimates",
        paragraphs: [
          "Customers occasionally confuse how quickly a dispatch rider moves with how long an item takes to prepare. A freshly cooked pot of afang soup or platter of small chops requires kitchen preparation time; an Ankara dress or handcrafted pair of shoes requires production days.",
          "Look at the vendor's estimated completion date, estimated dispatch date, and estimated arrival date inside your order tracking page so you know which stage is currently active.",
        ],
      },
      {
        id: "when-to-pick-up",
        heading: "When shop pickup makes the most sense",
        paragraphs: [
          "Choosing pickup directly at the merchant's verified Akwa Ibom storefront saves delivery fees and gives you immediate inspection before leaving the premises—especially helpful for multi-tier celebration cakes, tailored outfits needing a final fitting, and delicate glass or electronic equipment.",
        ],
      },
      {
        id: "delivery-pin-handover",
        heading: "How your Delivery PIN protects the handover",
        paragraphs: [
          "Whether an order travels by rider across Uyo or is collected at a shop in Ikot Ekpene, the moment that matters is the handover. Every protected checkout order generates a secret 6-digit Delivery PIN that belongs to you alone, and the vendor's payout is held until you confirm that what you ordered has physically arrived or until you collect it and release the PIN yourself.",
          "Treat the PIN as your inspection window rather than a formality. Open the package, check the quantity and condition against the listing, and confirm it is the item you ordered before you share it. Where practical, inspect a dispatch delivery in the rider's presence and a pickup order before you leave the premises. If something is wrong or missing, contact the vendor through the order first—holding the PIN is what keeps your position strong while the problem is resolved.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why do some products show a different delivery fee outside Uyo?",
        answer:
          "Vendors can configure both an intra-city delivery fee and an outer-area delivery rate to accurately cover longer rider or logistics routes across Akwa Ibom State.",
      },
      {
        question: "Should I give a rider my Delivery PIN over the phone before the order arrives?",
        answer:
          "No. The PIN is your own confirmation that the order arrived as described, and the vendor is not paid until you release it. Share it only once the item is in your hands and checked, or when you collect the order at the vendor's shop.",
      },
      {
        question: "Can I see the vendor's pickup address before checking out?",
        answer:
          "Yes. Each approved storefront lists its city/state and shop details on its storefront page, and pickup instructions are shown when selecting shop pickup at checkout.",
      },
    ],
    ctaLabel: "Browse ready-to-order items",
    ctaHref: "/browse?kind=product",
    secondaryLabel: "Track an existing order",
    secondaryHref: "/track",
  },
  {
    slug: "msme-business-loan-readiness-akwa-ibom",
    title: "Preparing Your Business for Working-Capital Loans in Akwa Ibom",
    summary:
      "Learn how Pure Loans and Financial Leases work, how the flat 10% monthly interest charge is calculated with concrete Naira examples, what the annual percentage rate really comes to, and what loan officers verify during physical inspections.",
    category: "Business Finance",
    readingTime: "7 min read",
    publishedAt: "2026-11-12",
    updatedAt: "2026-11-28",
    audience: "SME owners, traders & artisans",
    keyTakeaways: [
      "Borrow only what your monthly cash flow can comfortably service after restocking or equipment costs.",
      "Ibom Vendors Hub charges flat interest on the original principal, so your monthly interest stays the same for the whole term \u2014 it does not shrink as you repay.",
      "Prepare two reachable guarantors (sureties), valid ID, and active business premises before applying.",
    ],
    sections: [
      {
        id: "pure-loan-vs-financial-lease",
        heading: "Choosing between a Pure Loan and a Financial Lease",
        paragraphs: [
          "Small businesses across Uyo and Akwa Ibom apply for credit for two very different reasons: fast-moving inventory restocking (Pure Loan) or acquiring productive equipment such as industrial sewing machines, freezers, ovens, generators, or POS hardware (Financial Lease).",
          "Before completing the application form, match the facility type and duration (1 to 12 months) to how quickly that capital turns back into cash. Inventory traders often prefer 1 to 3 months; equipment investments typically justify 4 to 9 months.",
        ],
      },
      {
        id: "flat-rate-interest-explained",
        heading: "How the flat 10% monthly interest charge actually works",
        paragraphs: [
          "Read this section before you apply, because the way interest is calculated changes what the loan costs you. Ibom Vendors Hub charges a flat 10% per month of the original amount approved. The interest is worked out once on the principal you borrowed and repeated for every month of the term, so it does not fall as you repay. Tenure runs from 1 to 12 months.",
          "Worked example on an approved ₦100,000 facility over 4 months: monthly interest is ₦100,000 x 10% = ₦10,000, every month, unchanged. Total interest is ₦10,000 x 4 = ₦40,000. Total repayable is ₦100,000 + ₦40,000 = ₦140,000. Under a Pure Loan that is four equal instalments of ₦35,000. Under a Financial Lease, months 1 to 3 pay the ₦10,000 interest only, and month 4 settles the final ₦10,000 of interest plus the whole ₦100,000 principal as a balloon payment of ₦110,000.",
          "The comparison that matters: a reducing-balance loan at the same headline 10% would cost about ₦125,000 in total on these figures, because interest would be recalculated each month on whatever principal is still outstanding. Ours does not work that way, and the difference is ₦15,000 on a ₦100,000 borrowing. If another lender quotes you a reducing-balance schedule, that is why their total looks smaller even at an identical monthly rate.",
        ],
        bullets: [
          "A flat 10% per month is a nominal annual percentage rate of 120%. The effective annual cost is higher still, because you pay interest on the full original principal for the whole term while repaying it down month by month. This is expensive credit, and it should be compared against a cooperative society, a bank SME facility or a merchant cash advance before you commit.",
          "The exact monthly interest, total interest and total repayable for your own figures are calculated on the application form as you type, before you submit, and again in your repayment schedule if you are approved. Nothing is added afterwards.",
          "Weekly, bi-weekly and monthly repayment options let you match collections to how often your shop generates sales. Your chosen cadence changes when you pay, not how much interest accrues.",
          "Missing a scheduled instalment is a default. The outstanding balance can be accelerated so the whole remainder falls due at once, and recovery can be pursued against you and against both sureties, who are jointly liable under the guarantee they signed.",
        ],
      },
      {
        id: "what-loan-officers-inspect",
        heading: "What your assigned loan officer checks during physical assessment",
        paragraphs: [
          "Every application submitted on Ibom Vendors Hub is assigned to a named Money Steward / Ibom Vendors Hub loan officer who schedules a physical visit before approval or disbursement.",
          "During the visit, the officer verifies eight core checkpoints: that the business physically exists, the shop or workspace matches your application description, you are known within your business community or market, both guarantors (sureties) are verified and reachable by phone, and proposed collateral or stock support is sufficient for the approved sum.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can a loan officer approve a partial amount instead of declining outright?",
        answer:
          "Yes. If your business premises and turnover safely support a smaller amount than requested, the assessing officer can approve an adjusted principal and your repayment figures recalculate strictly from that approved amount. The flat 10% monthly rate itself does not change, so a smaller principal means proportionally less interest and a smaller total repayable."
      },
      {
        question: "Who qualifies to act as my two sureties (guarantors)?",
        answer:
          "Credible adults with verifiable addresses, reachable phone numbers, valid identification, and genuine familiarity with you and your business—never list strangers or uncontactable relatives.",
      },
    ],
    ctaLabel: "Review terms & apply for a business loan",
    ctaHref: "/loan",
    secondaryLabel: "Open a free storefront first",
    secondaryHref: "/sell",
  },
  {
    slug: "property-inspection-safety-guide-akwa-ibom",
    title: "Renting or Buying Property in Uyo Safely: Inspection & Fee Guide",
    summary:
      "Essential steps for tenants and land buyers in Akwa Ibom: separating inspection fees from rent or purchase deposits, verifying agent authority, and protecting yourself at viewings.",
    category: "Real Estate Safety",
    readingTime: "7 min read",
    publishedAt: "2026-11-18",
    updatedAt: "2026-12-01",
    audience: "Tenants, homebuyers & commercial renters",
    keyTakeaways: [
      "Always inspect properties physically at an agreed daylight meeting point before paying any rent or purchase deposit.",
      "Inspection fees cover the agent's viewing coordination and are strictly separate from property price or caution deposits.",
      "Confirm title deeds, landlord identity, service charges, and utility meter status in writing before signing.",
    ],
    sections: [
      {
        id: "separating-inspection-and-deposits",
        heading: "Understanding inspection fees vs rent and purchase payments",
        paragraphs: [
          "Across Uyo and surrounding housing estates, real estate agents routinely charge a modest viewing or mobilisation fee to coordinate property tours across multiple neighbourhoods. On Ibom Vendors Hub, property listings explicitly separate property price basis (annual rent, outright purchase, or lease) from any applicable inspection fee.",
          "Never treat an inspection booking as a reservation of the flat or plot—and never transfer full rent, legal fees, or purchase money before viewing the actual unit in person.",
        ],
      },
      {
        id: "physical-viewing-checklist",
        heading: "What to verify on site before paying rent or a deposit",
        paragraphs: [
          "During your scheduled viewing, walk through both the interior fittings and surrounding street conditions carefully:",
        ],
        bullets: [
          "Test water pressure, borehole pump schedule, drainage slopes (especially during rain), and prepaid electricity meter arrears.",
          "Confirm total move-in breakdown: base annual rent, caution deposit, agency fee, agreement fee, and estate security levy.",
          "Verify the agent's written authority from the landlord or registered property owner and inspect original title documents (Deed of Conveyance, Survey Plan, or Certificate of Occupancy for land purchases).",
        ],
      },
      {
        id: "red-flags-before-you-pay",
        heading: "Red flags that should stop a property payment",
        paragraphs: [
          "Pressure is the common thread in property fraud across Uyo and the surrounding estates. A genuine agent expects a physical viewing, can name the owner, and is content for you to take the move-in breakdown away and read it. Anyone who needs your money before you have seen the unit is asking you to take a risk they are not taking themselves.",
          "Treat the following as reasons to walk away from the transaction rather than as quirks to negotiate around:",
        ],
        bullets: [
          "A viewing arranged after dark, or photographs that do not match the unit you are actually shown.",
          "Any request for payment before a viewing, or for a 'form fee' that is not itemised against rent, caution deposit, agency commission and agreement fee.",
          "An agent who cannot produce written authority from the owner, or who discourages you from speaking to the landlord directly.",
          "Rent demanded into a personal account with no connection to the agency named on the listing.",
          "A price well below comparable units in the same estate, which usually means the property does not exist or is not the agent's to let.",
        ],
      },
    ],
    faqs: [
      {
        question: "Does booking an inspection online lock down a house or shop for me?",
        answer:
          "No. Booking an inspection schedules a viewing appointment with the agent; availability, final cost, and tenancy or sale documentation are confirmed directly after physical inspection.",
      },
      {
        question: "Can I pay rent or a purchase deposit through Ibom Vendors Hub?",
        answer:
          "No. Property listings here are inquiry-based: you enquire, agree an inspection window, and negotiate directly with the verified agent. The platform does not hold rent or purchase money, so any request to transfer those funds through an unofficial channel is a red flag rather than a convenience.",
      },
      {
        question: "Are property inspection fees refundable if I do not like the unit?",
        answer:
          "Inspection fees pay for the agent's viewing arrangement unless stated as free on the listing. Always confirm whether multiple nearby units can be inspected under the same arrangement before booking.",
      },
    ],
    ctaLabel: "Browse verified property listings",
    ctaHref: "/browse?category=house-agents-realtors",
    secondaryLabel: "Explore all categories",
    secondaryHref: "/browse",
  },
];

export function getGuideBySlug(slug: string): MarketplaceGuide | undefined {
  return MARKETPLACE_GUIDES.find((g) => g.slug === slug);
}
