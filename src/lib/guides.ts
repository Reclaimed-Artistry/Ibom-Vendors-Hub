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
  {
    slug: "how-delivery-pin-escrow-works-akwa-ibom",
    title: "How the 6-Digit Delivery PIN Holds Your Money in Escrow",
    summary:
      "Every order on Ibom Vendors Hub carries a secret 6-digit Delivery PIN that only the buyer can read. Here is exactly when your money is held, when it is released to the vendor, what the 5% platform commission is charged on, and how an open dispute changes the outcome.",
    category: "Buyer Protection",
    readingTime: "8 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Shoppers & vendors in Akwa Ibom",
    keyTakeaways: [
      "Your payment is credited to the vendor's pending balance, not their withdrawable balance, until you confirm the order arrived.",
      "The Delivery PIN is stripped from the order before a vendor can read it, so nobody delivering your goods can confirm on your behalf.",
      "Platform commission is charged on the goods subtotal only, so the delivery fee you pay passes to the vendor intact.",
    ],
    sections: [
      {
        id: "what-the-pin-protects",
        heading: "What the Delivery PIN actually protects",
        paragraphs: [
          "A marketplace that takes your money and hands it straight to a stranger leaves you nothing to negotiate with when the wrong item turns up in Uyo. Ibom Vendors Hub therefore splits every paid order across two balances on the vendor's account: a pending amount the vendor can see but cannot withdraw, and an available amount they can request as a bank transfer. Money moves from the first to the second only when an order is confirmed as received.",
          "Confirmation happens one of two ways. You can confirm receipt yourself from the order page under Account, or you can read out the 6-digit Delivery PIN shown on that same page and let the vendor enter it. Both routes run the same server-side check and both produce the same result: the order status becomes completed, the delivered and completed timestamps are stamped, the confirmation is attributed to the customer, and the order's payout is released.",
          "The PIN is six digits and it belongs to the order rather than to your account, so a different order carries a different PIN. Treat it the way you would treat a bank OTP, because it is worth precisely the value of the goods sitting in escrow.",
        ],
      },
      {
        id: "why-the-vendor-cannot-read-it",
        heading: "Why the vendor cannot read your PIN",
        paragraphs: [
          "The obvious weakness in any PIN scheme is the person standing in front of you asking to see it. The platform closes that by withholding the field rather than by asking people to behave. When an order is fetched, the server checks who is asking: if the viewer is the store owner and is not also the buyer and is not an administrator, the delivery PIN is deleted from the record before the response is ever sent. It never reaches the vendor's browser, so it cannot be lifted from a screen, a screenshot or a network tab.",
          "You will still see the PIN in your own order details, because you are the only party meant to hold it. Platform administrators can see it when they are resolving a dispute on your behalf, which is the one situation where a third party legitimately needs it.",
        ],
        bullets: [
          "Never send your Delivery PIN over WhatsApp or a phone call to a vendor who says they need it to release your order. A vendor asking for the PIN before you have the goods is asking you to surrender your protection early.",
          "If a rider asks for the PIN at your gate you are free to give it — once you have opened and inspected the package. That is what it is for. Give it before inspection and you have paid in full for a box nobody has looked inside.",
        ],
      },
      {
        id: "what-the-vendor-is-paid",
        heading: "What the vendor is paid, and what the platform takes",
        paragraphs: [
          "Two figures are calculated when an order is placed and stored on the order itself, so nothing is worked out later when memories differ. The platform commission is the configured commission rate applied to the goods subtotal, currently 5%. The vendor payable is the order total — which includes the delivery fee — minus that commission.",
          "That ordering matters more than it looks. Because commission is charged on the subtotal while the payable is calculated from the total, the delivery fee you pay reaches the vendor without commission being taken from it. On a ₦20,000 order with ₦1,500 delivery inside the vendor's local government area, the commission is ₦1,000 and the vendor's payable is ₦20,500.",
          "Each commission is also written to a per-order commission ledger carrying the rate and the amount at the time of payment, marked as accrued, so the figure a vendor sees in their history is the figure that was charged rather than a later recalculation. Orders settled by direct bank transfer are not ledgered this way, which is one more reason to pay through the platform.",
        ],
      },
      {
        id: "disputes-and-cancellations",
        heading: "Disputes, refunds and cancellations",
        paragraphs: [
          "You can raise a dispute on an order instead of confirming it. An open dispute is recorded against the order together with your reason, and while it is open the money stays in the vendor's pending balance rather than moving to what they can withdraw.",
          "If the dispute is resolved and you then confirm receipt, the confirmation also closes the dispute: an order cannot sit confirmed while a dispute remains open against it. Where an order is cancelled, rejected or refunded instead, the vendor payable and the commission are both set back to zero, so no commission is owed on a sale that never completed.",
        ],
        bullets: [
          "Confirming receipt is the point of no return for your escrow protection. Inspect first, confirm second.",
          "An order that is never confirmed never pays the vendor. If your goods arrived and you are happy, confirm — a forgotten order holds a small trader's capital indefinitely.",
          "Pickup orders follow exactly the same rule. Collecting from a shop in Uyo does not release the money automatically; you still confirm, or share the PIN at the counter once you have checked the item.",
        ],
      },
    ],
    faqs: [
      {
        question: "Can a vendor mark my order as delivered without my Delivery PIN?",
        answer:
          "A vendor can advance an order to delivered, which is their statement that the goods have reached you, but delivered is not the same as completed and it does not release the payout. The release happens on customer confirmation — either you press it yourself or the vendor enters the PIN you gave them. Without one of those two, your money stays pending and the vendor cannot withdraw it.",
      },
      {
        question: "What happens to my escrowed money if I never confirm and never dispute?",
        answer:
          "The order stays open and the vendor's money remains in their pending balance, which they cannot withdraw. If you have genuinely received the goods, confirm the order so the trader is paid. If something is wrong, raise a dispute instead, because a dispute records the problem against the order and keeps the funds held while an administrator reviews it.",
      },
      {
        question: "Is the 5% commission charged on my delivery fee as well?",
        answer:
          "No. Commission is calculated on the goods subtotal, while the amount credited to the vendor is the order total minus that commission. The delivery fee you pay therefore reaches the vendor intact, which is the intended result: that fee pays for dispatch or for the vendor's shop pickup arrangement, not for platform hosting.",
      },
    ],
    ctaLabel: "Browse verified storefronts",
    ctaHref: "/browse",
    secondaryLabel: "Read the safe online shopping guide",
    secondaryHref: "/guides/safe-online-shopping-guide-akwa-ibom",
  },
  {
    slug: "vendor-payouts-and-balances-akwa-ibom",
    title: "Vendor Balances and Payouts: Getting Your Money Out in Akwa Ibom",
    summary:
      "Your Ibom Vendors Hub balance has two halves — pending and available — and only the available half can be withdrawn. This guide explains when money moves between them, which bank details you must save first, why a payout request can be refused outright, and what each payout status means.",
    category: "Merchant Growth",
    readingTime: "7 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Storefront owners & MSME traders",
    keyTakeaways: [
      "Pending money is real but locked: it becomes available only when a customer confirms their order arrived.",
      "A payout request is refused if you have not saved a Nigerian bank account, or if you ask for more than your available balance.",
      "Payouts are processed by the platform team as bank transfers and move through pending, processing, then paid or failed.",
    ],
    sections: [
      {
        id: "pending-versus-available",
        heading: "Why the number you see is not the number you can withdraw",
        paragraphs: [
          "Every storefront has one balance record, created the first time you receive a confirmed order or request a payout. It tracks four running figures: a pending amount, an available amount, and lifetime totals for gross sales, commission and refunds. A separate timestamp records when you were last paid.",
          "When an order is paid, the vendor payable for that order is added to your pending amount, and it stays there while the goods are being prepared, dispatched or collected. When the customer confirms receipt, the same amount moves out of pending and into available and the order is flagged as payout released. If that release somehow runs twice, the second run finds the flag already set and does not credit you a second time.",
          "The practical consequence is that your available balance measures completed, undisputed sales rather than everything you sold this month. A trader with ₦400,000 of orders in flight may have ₦0 available until those buyers confirm, which surprises almost every new vendor once.",
        ],
        bullets: [
          "Pending money cannot be requested as a payout and there is no override: the check compares your requested amount against the available figure only.",
          "An order under an open dispute stays in pending, deliberately, so the funds remain on the platform while the dispute is reviewed.",
          "Lifetime gross, commission and refund figures are running totals for your own reporting. They are not withdrawable amounts and should never be read as such.",
        ],
      },
      {
        id: "before-your-first-payout",
        heading: "What you must save before your first payout",
        paragraphs: [
          "A payout request opens with a validation step that has nothing to do with money. The platform looks for saved Nigerian bank account details — bank name, account number and account name. If they are missing the request is refused with a message telling you to save them first, and nothing else happens: no balance is touched and no payout record is created.",
          "The account name you save should match the name your bank holds, because payouts are sent by bank transfer to that account and a mismatched name is the most common reason a transfer comes back unpaid. You can also attach a note to a request, which is useful when you want to record which period the withdrawal covers or to flag that you are closing a stall for the season.",
        ],
      },
      {
        id: "how-a-request-is-processed",
        heading: "What happens the moment you press request",
        paragraphs: [
          "The request runs inside a single database transaction against your balance row, and that row is locked while it runs. Locking matters because two requests submitted at the same moment — two browser tabs, or a double-tapped button — cannot both succeed against the same money. The second request sees the balance the first has already reduced.",
          "Your available amount is reduced immediately, before the payout is recorded, so money you have asked for is no longer shown as withdrawable. A payout record is then created carrying your amount, the bank details you saved, your note, a status of pending and a method of bank transfer.",
          "The platform team picks the request up from there. It moves to processing while the transfer is being made, then to paid once it lands, or to failed if the bank rejects it. The administrator who processed it and the time they did so are recorded on the payout, so any question about a specific withdrawal has a definite answer rather than a shrug.",
        ],
        bullets: [
          "A failed payout does not vanish. It is recorded with its status, and the amount deducted from your available balance is restored as part of resolving it.",
          "Because your available balance drops at the moment of request, do not submit the same amount twice expecting the second to queue behind the first.",
          "Payout timing depends on the platform team processing the request and on your bank. The status on the payout record is the authoritative answer to where your money is.",
        ],
      },
      {
        id: "reading-your-numbers",
        heading: "Reading your numbers like a business, not a bank app",
        paragraphs: [
          "Three habits make the balance screen genuinely useful. First, treat available as settled sales and pending as work in progress, and forecast your cash from the pending figure rather than waiting for it to land. Second, check that the commission recorded against your orders matches the 5% you expect on the goods subtotal, because a discrepancy found in month one is easy to correct and one found in month twelve is not.",
          "Third, keep your bank details current: a payout sent to a closed account costs you a week and a conversation. And if you are also borrowing against the business through the platform's loan facility, remember that instalments fall due on a fixed schedule regardless of how much of your sales are still pending. Borrow against settled cash flow, not against orders you have not yet delivered.",
        ],
      },
    ],
    faqs: [
      {
        question: "Why is my available balance zero when I have made sales this week?",
        answer:
          "Because those sales have not been confirmed yet. Money from a paid order sits in your pending balance until the customer confirms receipt or shares their Delivery PIN, and only then does it move to available. Ask yourself whether those buyers have confirmed, and if the goods certainly arrived, follow up politely — many buyers simply forget, and a forgotten confirmation holds your capital.",
      },
      {
        question: "Can I withdraw my earnings to more than one bank account?",
        answer:
          "Payouts are sent to the Nigerian bank account details saved on your storefront, so at any one time there is a single destination. Update those details if you change banks, and make sure the account name matches what your bank holds, because a name mismatch is the usual reason a transfer fails and has to be reprocessed from the beginning.",
      },
      {
        question: "What does it mean when my payout is marked as processing?",
        answer:
          "It means the platform team has picked up your request and the bank transfer is underway but has not yet been confirmed as landed. Your available balance was already reduced when you made the request, so nothing further is owed from you. If a transfer stays in processing longer than your bank normally takes, raise it with support and quote the payout record.",
      },
    ],
    ctaLabel: "Open a free storefront",
    ctaHref: "/sell",
    secondaryLabel: "See how the Delivery PIN releases your funds",
    secondaryHref: "/guides/how-delivery-pin-escrow-works-akwa-ibom",
  },
  {
    slug: "writing-listing-descriptions-that-sell-akwa-ibom",
    title: "Writing Listing Descriptions That Sell — and Get Found — in Akwa Ibom",
    summary:
      "Most marketplace listings are named in two or three words and described in one sentence, which is why shoppers scroll straight past them. This guide sets out every field you control and its length limit, the point at which the platform starts offering your listing to search engines, and how to write copy that answers the questions a buyer in Uyo is actually asking.",
    category: "Merchant Growth",
    readingTime: "8 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Vendors publishing catalogue listings",
    keyTakeaways: [
      "A listing needs at least 120 characters of your own prose before the platform offers it to search engines; below that it stays browsable but unlisted.",
      "Two listings in the same store with near-identical words compete against each other, and only the better-written one is offered to the index.",
      "Attributes are what buyers filter and compare on, so completing every one of them is worth more than another adjective in your description.",
    ],
    sections: [
      {
        id: "the-fields-you-control",
        heading: "Every field you control, and its limit",
        paragraphs: [
          "A listing is not one text box. It is a name of up to 160 characters, a short description of up to 240, a full description of up to 6,000, a price with a pricing type, a set of category attributes, and up to ten media files of up to 100 MB each. Shoppers see all of them; search engines see the words.",
          "The short description is what appears in cards and in search snippets, so it has to make sense standing alone without the rest of the page. The full description is where you answer objections. Treat them as two pieces of writing rather than one truncated into the other, because a sentence cut off mid-word reads as carelessness even when the photograph above it is excellent.",
        ],
      },
      {
        id: "the-120-character-gate",
        heading: "The 120-character gate, and why it exists",
        paragraphs: [
          "The platform measures the prose you wrote on each listing — your words, with extra whitespace collapsed — and offers the listing to search engines only once that measure passes 120 characters. Below it, the page stays fully browsable and buyable and simply is not submitted for indexing. Nothing is hidden from your customers, and your existing buyers lose nothing at all.",
          "This is not arbitrary gatekeeping. A page whose only unique content is the phrase Quality watch tells a search engine nothing that the page beside it does not, and a marketplace full of such pages gets treated as thin and is worth less to every vendor on it. The reputation of the domain is shared, so the floor protects the traders who wrote real copy as much as it pressures the ones who did not.",
          "One hundred and twenty characters is roughly two sentences. It is a floor rather than a target: listings that convert tend to run to a paragraph or two, because a buyer who still has a question at the end of your page usually moves to the next card rather than messaging you.",
        ],
      },
      {
        id: "duplicates-compete",
        heading: "When two of your own listings compete",
        paragraphs: [
          "Publishing the same item nine times with nine different photographs does not give you nine chances. The platform compares the prose of listings inside one store and, where two are near-identical, offers only the best-written representative of that group to the index. The rest stay live and sellable, exactly as they were.",
          "The fix is not to delete the extras but to differentiate them. If you sell the same dress in three fabrics, say which fabric in each listing's own words. If you sell one service at three price points, describe what the buyer actually gets at each. Distinct copy is what makes distinct pages, and distinct pages are what a shopper comparing options can read.",
        ],
      },
      {
        id: "fill-the-attributes",
        heading: "Fill the attributes: they are structured, and buyers filter on them",
        paragraphs: [
          "Each category defines its own attribute set, and the listing form asks the questions that matter for that trade. A content creator is asked about the type of shoot, the location, the deliverables, the turnaround and the number of revision rounds. A property agent is asked about location. A caterer is asked about portions and lead time. Buyers compare on these fields, and the comparison view is built from them.",
          "An attribute left blank is a question the buyer has to ask you in a message, and every message is an opportunity to lose them to the vendor who answered up front. Filling the structured field also means your listing appears when somebody filters, which a well-written paragraph of prose will never achieve on its own.",
        ],
        bullets: [
          "Where a field is required the form will not let you publish without it, and that requirement exists precisely because the field carries the comparison.",
          "Answer in your own words rather than repeating the field label. The word Trousers under offering type tells a shopper nothing the category did not already tell them.",
          "Set boolean fields deliberately, such as whether raw files are included with a shoot. Not specified reads to a cautious buyer as probably not.",
        ],
      },
      {
        id: "copy-that-sells",
        heading: "Writing that sells to a buyer who cannot touch the item",
        paragraphs: [
          "The single most useful habit is describing what a photograph cannot show: measurements, weight, material, what is included in the box, how long preparation takes, and what happens if the item arrives wrong. In a market in Uyo a shopper can hold the fabric between two fingers. On your listing page they cannot, and your copy is their hands.",
          "Write the first sentence as an answer to what this is and who it is for. Then give the specifics. Then handle the objection — sizing, power supply, shelf life, delivery time, whether installation is included. Last, say how to order: whether the price is fixed, starts from a figure, or requires a quotation.",
          "Name the thing the way a buyer would search for it. Stripe pant is how a seller thinks about her own stock; Girls' striped cotton trousers, sizes 6 to 16 is how a parent searches for it. You have 160 characters for the name and 240 for the short description, and both are worth spending on words a stranger would actually type.",
        ],
        bullets: [
          "Do not paste the same paragraph into every listing. Identical copy across your own catalogue is exactly what the duplicate check looks for, and it also reads as careless to a human being.",
          "Prices belong in the price field, not buried in prose. A buyer who has to ask the price very often does not bother to ask.",
          "If you serve a specific town — Eket, Ikot Ekpene, Oron or Uyo — say so, and say whether you dispatch beyond it. Delivery reach is a purchase decision, not a footnote.",
        ],
      },
    ],
    faqs: [
      {
        question: "My listing is live and selling, so why does indexing matter at all?",
        answer:
          "Because indexing is how strangers find you. A listing that is not offered to search engines can still be reached by anyone browsing your storefront or your category page, but it will not appear when a shopper searches for the thing you sell. The 120-character prose floor is the difference between a page only your existing customers can find and one that brings you new ones.",
      },
      {
        question: "Can I write my listing description in Pidgin or in Ibibio?",
        answer:
          "Yes, and for some trades it sells better than formal English because it sounds like the person the buyer expects to meet. Keep the product name and the key attributes in words a search engine can match — the name, the material, the size, the town — and let the description carry your own voice. What the platform measures is that you wrote enough of your own words, not which language you wrote them in.",
      },
      {
        question: "How many photographs should a listing have, and does video help?",
        answer:
          "You can attach up to ten media files of up to 100 MB each: JPG, PNG, WebP, GIF or AVIF images, MP4, WebM, MOV or M4V video, and MP3, WAV, OGG or M4A audio. For most goods four to six sharp images beat ten rushed ones — the whole item, a close-up of the material, the item in use, and everything included in the price. Video earns its place when movement is the selling point.",
      },
    ],
    ctaLabel: "Open a free storefront",
    ctaHref: "/sell",
    secondaryLabel: "See how verified storefronts present their listings",
    secondaryHref: "/stores",
  },
  {
    slug: "fixed-price-from-price-or-quotation-akwa-ibom",
    title: "Fixed Price, From Price or Quotation: How Pricing Works Here",
    summary:
      "Every listing on Ibom Vendors Hub is priced one of three ways — a fixed price, a from-price, or a quotation — and each tells a buyer something different about how the sale will run. This guide explains what each pricing type promises, which trades work by quotation only, how delivery is calculated on top, and what to put in a request so a vendor can price it properly.",
    category: "Pricing & Ordering",
    readingTime: "7 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Shoppers, vendors & service buyers",
    keyTakeaways: [
      "Fixed means the number on the card is the number you pay for the goods; delivery is added at checkout from the vendor's own rates.",
      "A from-price is a genuine floor rather than a discount, so expect the final figure to depend on size, material, quantity or scope.",
      "Quotation-only categories do not take an order at all — you send a request and the vendor prices your specific job.",
    ],
    sections: [
      {
        id: "the-three-pricing-types",
        heading: "The three pricing types, and what each one promises",
        paragraphs: [
          "The platform allows exactly three pricing types: fixed, from and quotation. Every listing must be one of them, and which one a vendor chooses changes what a buyer should reasonably expect before committing any money.",
          "Fixed is the simplest: ₦15,000 for the item, and the only thing added later is delivery if you choose dispatch rather than pickup. From means the displayed figure is the starting point for the cheapest configuration and the vendor will confirm the actual price for your specification. Quotation means there is no price at all until the vendor has read your request.",
          "None of the three is a red flag in itself. A baker cannot price a wedding cake at a fixed figure without knowing the tiers, and a phone seller should not need to quote before telling you the price. What matters is that the type matches the trade, and that the listing says plainly what the variable is.",
        ],
      },
      {
        id: "delivery-is-calculated-separately",
        heading: "Delivery is calculated separately, at the vendor's own rate",
        paragraphs: [
          "The delivery fee is not part of the listing price. At checkout the platform works out whether your address falls inside the vendor's own local government area, then applies that vendor's rate for inside or outside their LGA, or a per-item delivery fee where the vendor has set one. Choosing shop pickup instead of dispatch avoids the fee entirely.",
          "This is why two identical items in two different stores can land at different totals: one vendor dispatches across the state and prices that honestly, while another works only within Uyo and prices that instead. The figure on the card is never the whole comparison, and shoppers who understand this stop feeling short-changed by checkout.",
        ],
        bullets: [
          "Check the fulfilment options on the listing before you assume a price includes delivery.",
          "A vendor's inside-LGA and outside-LGA rates can differ substantially, and both are set by the vendor rather than by the platform.",
          "Pickup orders carry exactly the same escrow protection: your money is held until you confirm, even though you collected the goods in person.",
        ],
      },
      {
        id: "quotation-only-trades",
        heading: "Which trades work by quotation, and why",
        paragraphs: [
          "Some categories are configured as enquiry-only. They do not offer service booking or appointment slots, because what is being sold cannot sensibly be scheduled before it has been specified. Events and rentals, hotels and shortlets, transport and logistics, and automobile and vehicle sales all work this way.",
          "In those trades the sensible path is a quotation request rather than an order. You describe the job and the vendor responds with a price for your specific case. Forcing a fixed price onto a marquee rental or a used vehicle produces a listing that misleads whoever reads it, and it usually produces a cancelled order and a wasted week for both sides.",
        ],
      },
      {
        id: "writing-a-good-request",
        heading: "How to write a quotation request a vendor can actually price",
        paragraphs: [
          "A request carries a title of up to 160 characters, a description of at least 20 and up to 4,000 characters, an optional budget, an optional preferred date, a set of measurements, and up to five reference images. The minimum on the description is deliberately low, but a twenty-character request will earn you a slow answer or a question back.",
          "The requests that get priced fastest answer four things in the opening lines: what you want, how much of it, where it is going, and when you need it. Then attach the reference image, because one photograph of the gele you want tied costs the vendor nothing to interpret and saves a day of messages going back and forth.",
          "A budget figure is optional but genuinely useful. It tells a vendor immediately whether your expectation and their cost structure overlap at all, which is kinder to both of you than a well-crafted proposal that nobody can afford to deliver.",
        ],
        bullets: [
          "Give measurements in the units your trade uses and fill the measurement fields rather than describing them in prose, because structured measurements get compared and prose gets skimmed.",
          "Reference images are limited to five, so send the five that carry information rather than five angles of the same object.",
          "State your location and whether the vendor needs to travel to it. For on-site work the travel is part of the price, not an afterthought.",
        ],
      },
    ],
    faqs: [
      {
        question: "If a listing shows a from-price, am I entitled to buy at that price?",
        answer:
          "No, and it is not a trick. A from-price is the floor for the simplest configuration of what the vendor sells — the smallest size, the plainest material, the shortest job. You are entitled to be told the actual price for your specification before you pay, and a vendor who will not give you one before taking money is a vendor to walk away from.",
      },
      {
        question: "Why can I not add some listings to a cart and check out normally?",
        answer:
          "Because those categories are configured as enquiry-only, or the listing itself is priced by quotation. There is no fixed number to put in a cart, so the platform routes you to a request instead. Enquiry-only trades such as event rentals, shortlets, transport and vehicle sales work this way by design, since the price depends on dates, route, condition or scope that only you can supply.",
      },
      {
        question: "Does the platform commission apply to a quoted price as well?",
        answer:
          "Commission is calculated when an order is placed, as a percentage of the goods subtotal, and it is recorded against that order at the time of payment. Where a quotation turns into an order on the platform the same calculation applies to the agreed figure. If you settle a quoted job by direct transfer outside the platform, neither the order nor its escrow protection exists — which is precisely the risk you take when a vendor suggests it.",
      },
    ],
    ctaLabel: "Browse listings and prices",
    ctaHref: "/browse",
    secondaryLabel: "Open a free storefront",
    secondaryHref: "/sell",
  },
  {
    slug: "photographing-products-with-your-phone-akwa-ibom",
    title: "Photographing Your Products with a Phone: A Guide for Akwa Ibom Vendors",
    summary:
      "You do not need a studio or a camera to build a listing that sells. This guide covers the light, backgrounds and stability that work in a Uyo shop or a market stall, the six shots worth taking for almost any product, when video and audio earn their place, and the file formats and size limits the platform accepts.",
    category: "Merchant Growth",
    readingTime: "7 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Vendors, traders & market sellers",
    keyTakeaways: [
      "Daylight from a doorway beats every bulb in a Nigerian shop, and it costs you nothing at all.",
      "Take the whole item, the detail, the scale, the use, the packaging and the flaw — six shots answer nearly every buyer question.",
      "A listing accepts up to ten files at 100 MB each, including video and audio, in the formats your phone already produces.",
    ],
    sections: [
      {
        id: "light-is-the-whole-problem",
        heading: "Start with light, because light is the whole problem",
        paragraphs: [
          "Most bad marketplace photographs are not bad cameras; they are bad light. A shop under a fluorescent tube throws a green cast and hard shadows, and the phone compensates by raising its sensitivity, which is what produces the grain everybody mistakes for a cheap sensor.",
          "Move the product to a doorway or a window in the morning or late afternoon and shoot in open shade — outside the direct sunbeam but lit by the whole sky. Open shade gives even, soft light with no harsh shadow and nobody squinting, and in Uyo it is available for most of the day. If you must shoot indoors, switch the overhead tube off first and see whether the daylight alone is enough. It usually is.",
          "In the rainy season the sky becomes a giant softbox and you can shoot outside all day, so use it. The months when light is scarce are exactly the months your photographs should be at their best, because that is when shoppers buy from a screen instead of walking down to the market.",
        ],
      },
      {
        id: "background-and-stability",
        heading: "Background and stability",
        paragraphs: [
          "A plain background makes a small product look deliberate rather than accidental. A sheet of white cardboard, a plain wall, a clean counter or a flat fabric will all do. What ruins a listing photograph is rarely the background being cheap; it is the background being busy — a pile of other stock, a wall calendar, a charging cable, somebody's foot at the edge of the frame.",
          "Hold the phone still rather than pressing the shutter hard. Lean against a doorframe, rest the phone on a stack of books, or use the timer so your finger is not moving the camera at the moment of exposure. A blurred product photograph cannot be rescued by any app, and a sharp one taken on a five-year-old phone looks better than a blurred one taken on a new one.",
        ],
        bullets: [
          "Wipe the lens. A thumbprint on the glass is the most common cause of soft, hazy photographs and it takes two seconds to fix.",
          "Shoot square or slightly tall rather than wide, because card layouts crop and a wide shot loses the product at the edges.",
          "Keep the whole set consistent. Nine listings with nine different backgrounds read as nine unrelated shops, and a storefront that looks like one business is trusted more.",
        ],
      },
      {
        id: "the-six-shots",
        heading: "The six shots worth taking for any product",
        paragraphs: [
          "For almost anything you sell, six photographs answer nearly every question a buyer has before they would otherwise message you. First, the whole item straight on, filling the frame. Second, a close-up of the material or finish — the weave, the stitching, the seal, the label. Third, scale: the item beside a hand, a naira note or a doorway, because a photograph cannot tell anybody how big anything is.",
          "Fourth, the item in use: the dress worn, the blender running, the generator on a compound floor, the cake on a table with a knife in it. Fifth, everything included in the price laid out together — the charger, the spare blade, the box, the receipt. Sixth, honestly, any flaw.",
          "That last one is the shot vendors skip and the one that protects them most. A second-grade item photographed as though it were first grade produces a dispute and a bad review; the same item photographed with its flaw named in the caption sells to somebody who wanted exactly that at exactly that price, and never comes back to argue.",
        ],
      },
      {
        id: "video-and-audio",
        heading: "Video and audio, and when they earn their place",
        paragraphs: [
          "A listing can carry video and audio as well as stills. The platform accepts MP4, WebM, MOV and M4V for video and MP3, WAV, OGG and M4A for audio, alongside JPG, PNG, WebP, GIF and AVIF images — ten files per listing at up to 100 MB each.",
          "Video earns its place when movement is the selling point: a generator starting on the first pull, a dress turning, a machine running under load, or a shortlet's rooms walked through in one continuous shot. It wastes its place when nothing moves, because a shaky ten-second pan of a static handbag tells a buyer less than one good still does.",
          "Audio is genuinely useful in a handful of trades. A musician selling a beat, a tutor selling a lesson, a sound engineer selling a rig — for them a short sample is the product itself. Keep it brief, and record it in a room with soft furnishings rather than a tiled one, because tiles give every voice the same cheap echo.",
        ],
        bullets: [
          "Shoot video in the same light as your stills, and hold the phone horizontally unless you know the listing displays it vertically.",
          "A 100 MB per-file limit is generous for phone video. If you are hitting it, you are shooting far longer than any buyer will watch.",
          "Give each image its alt text. It is read aloud by screen readers for blind shoppers, and it is one more place your own words appear on the page.",
        ],
      },
    ],
    faqs: [
      {
        question: "Do I need to hire a professional photographer for my storefront?",
        answer:
          "For most traders, no. A phone, a doorway and a plain surface produce better marketplace photographs than a hired studio shoot that was lit for a different purpose entirely. Where a professional genuinely pays is food, jewellery and property, where the buyer's decision rests almost entirely on how the image makes them feel — and Akwa Ibom now has content creators who will shoot a catalogue on location, whom you can book through the platform itself.",
      },
      {
        question: "My shop has no reliable power. How can I photograph anything properly?",
        answer:
          "Photograph in daylight and you need no power at all. Open shade from a doorway is the best light available to you and it is free, which is exactly why it is the first recommendation in this guide. Charge the phone when you can, shoot between roughly nine and eleven in the morning or four and six in the evening, and keep the images on the phone until you can upload them.",
      },
      {
        question: "How many images should I actually upload to one listing?",
        answer:
          "Up to ten are allowed and four to six is usually the right answer. Cover the whole item, the detail, the scale and what is included in the price, then stop. Filling the remaining slots with near-identical angles makes the set look padded and pushes your best photograph further from the front, and a listing whose words are thin gains nothing from extra repeats of the same shot.",
      },
    ],
    ctaLabel: "Open a free storefront",
    ctaHref: "/sell",
    secondaryLabel: "Read how listing copy gets you found",
    secondaryHref: "/guides/writing-listing-descriptions-that-sell-akwa-ibom",
  },
  {
    slug: "order-status-stages-explained-akwa-ibom",
    title: "Order Statuses Explained: What Each Stage Asks of You",
    summary:
      "An order on Ibom Vendors Hub moves through a defined set of stages, and each one expects something different from you — nothing at all, patience while work is prepared, a 6-digit PIN, or a decision to confirm or dispute. This guide maps every status onto the four phases it belongs to and explains why a tailor's order and a phone order follow different paths.",
    category: "Logistics & Fulfilment",
    readingTime: "7 min read",
    publishedAt: "2026-12-01",
    updatedAt: "2026-12-01",
    audience: "Shoppers & vendors tracking orders",
    keyTakeaways: [
      "Every status belongs to one of four phases — accept, prepare, verify or closed — and knowing the phase tells you whose turn it is.",
      "The stage that releases your money is whichever ready stage that trade defines: ready for pickup, ready for dispatch, or production completed.",
      "Delivered is not the same as completed. Only your confirmation completes an order and pays the vendor.",
    ],
    sections: [
      {
        id: "four-phases",
        heading: "Four phases behind a long list of statuses",
        paragraphs: [
          "The platform recognises a fixed set of order statuses, running from placed and awaiting payment through payment confirmed, accepted, preparing, awaiting production, in production, production completed, ready for pickup, ready for dispatch, dispatched, delivered and in service, and ending at completed, cancelled, rejected, refunded or expired. It is a long list, but a buyer only ever needs to know which of four phases the order is in.",
          "Those phases are accept, prepare, verify and closed. Accept means the ball is with the vendor to take or decline the order while your payment settles. Prepare means work is under way and there is nothing for you to do but wait. Verify means the goods or the finished work have reached the point where your Delivery PIN matters. Closed means the order has ended, whether by completion, cancellation, rejection, refund or expiry.",
          "Knowing the phase answers the question shoppers actually ask, which is not what does this status mean but whose turn is it. In accept and prepare it is the vendor's turn. In verify it is yours. In closed it is nobody's, and the order is finished.",
        ],
      },
      {
        id: "category-workflows-differ",
        heading: "Why your order follows a different path from somebody else's",
        paragraphs: [
          "Each category defines its own ordered stages and the platform reads that ordering rather than forcing every trade down one track. A shoe seller's order runs towards dispatch or pickup. A tailor's runs through production. A content creator's runs to production completed, because the deliverable is a set of files rather than a parcel and there is nothing to put on a bike.",
          "This is why the same word can mean different things on two orders. Ready on a retail listing means the item is boxed and waiting for a rider or for you at the counter. Production completed on a service listing means the finished files are ready for handover. Both mark the moment the vendor has done their part and only the buyer's confirmation remains.",
          "The platform identifies that moment by looking for whichever ready stage the store's category actually defines — ready for pickup, ready for dispatch or production completed — and falls back to ready for pickup where a workflow names none of them. You do not need to know which applies to your trade; the order page shows the stage your order is genuinely using.",
        ],
      },
      {
        id: "the-verify-phase",
        heading: "The verify phase: where your protection lives",
        paragraphs: [
          "When an order reaches its ready stage, is dispatched, or is delivered, it enters verify — the only phase in which a buyer's action changes the money. Your 6-digit Delivery PIN is shown on the order page. Sharing it, or pressing confirm receipt yourself, completes the order and moves the vendor's payment from pending into available.",
          "Until you do one of those two things the vendor has done the work and has not been paid. That is the protection working exactly as intended, but it cuts both ways: an order left unconfirmed for a fortnight is a small trader's capital held for a fortnight. Confirm promptly once you have inspected what arrived.",
          "If something is wrong, do not confirm. Raise a dispute instead. An open dispute is recorded against the order with your reason and keeps the funds held while it is reviewed, and confirming an order closes any dispute that was open against it — which is why the order of those two actions matters so much.",
        ],
        bullets: [
          "Inspect before you confirm, because confirmation is the point at which your escrow protection ends.",
          "Pickup orders verify the same way as delivered ones: collecting an item from the shop does not release the payment automatically.",
          "Cancelled, rejected, refunded and expired are all closed states, and on those no commission is owed by the vendor on a sale that never completed.",
        ],
      },
      {
        id: "payment-and-fulfilment-are-separate",
        heading: "Payment status and fulfilment type are separate fields",
        paragraphs: [
          "An order carries a payment status alongside its fulfilment status and the two move independently. Payment can be pending, paid, failed, refunded or partially refunded while the order itself sits at any point in its workflow. A paid order that has not yet been accepted is entirely normal, and so is a cancelled order carrying a refunded payment.",
          "Fulfilment type is a third field, recording what kind of transaction this is: delivery, pickup, service or booking. A booking for an appointment slot follows the same phase logic as a parcel, with the appointment itself sitting in prepare and your confirmation after the visit sitting in verify.",
          "Whenever you are unsure what has happened to an order, read all three together rather than one: what was paid, what was ordered, and how far the work has got. Most confusion on any marketplace comes from watching a single field and guessing at the other two.",
        ],
      },
    ],
    faqs: [
      {
        question: "My order says delivered but the vendor has not been paid. Is something wrong?",
        answer:
          "No, that is the design working. Delivered means the vendor has stated the goods reached you, and it sits in the verify phase, but the payout is released only when the order becomes completed — which happens when you confirm receipt or share your Delivery PIN. If the goods arrived and you are satisfied, confirming is what pays the trader, and it takes one press.",
      },
      {
        question: "Why does my tailor's order show production completed instead of dispatched?",
        answer:
          "Because made-to-measure work follows the stages defined for that category, and for trades where the deliverable is finished work rather than a parcel the ready stage is production completed. It marks the same moment in the process — the vendor has finished their part and only your confirmation remains — simply named for what actually happened to your order.",
      },
      {
        question: "How long do I have before an unpaid order expires?",
        answer:
          "Expiry applies to an order that was never settled rather than to one already paid and in progress, and an expired order is a closed state in which no commission is owed by the vendor. If you still want the goods, place the order again rather than waiting on the expired one, and if money did leave your account for an order that expired, contact support with the order reference so the payment status can be reconciled against it.",
      },
    ],
    ctaLabel: "Browse verified storefronts",
    ctaHref: "/browse",
    secondaryLabel: "See how the Delivery PIN protects your payment",
    secondaryHref: "/guides/how-delivery-pin-escrow-works-akwa-ibom",
  },
];

/**
 * A spread across the library rather than its oldest entries, for surfaces that
 * can only show a handful of cards.
 *
 * The homepage used to `slice(0, 3)`, which meant every guide added afterwards
 * was reachable only from the /guides index. Alternating between the first and
 * second half of the array puts newly written guides in front of a visitor
 * without anyone reordering the library or hardcoding slugs here, and the mix
 * widens by itself as the library grows.
 */
export function featuredGuides(limit: number): MarketplaceGuide[] {
  const half = Math.ceil(MARKETPLACE_GUIDES.length / 2);
  const older = MARKETPLACE_GUIDES.slice(0, half);
  const newer = MARKETPLACE_GUIDES.slice(half);
  const picked: MarketplaceGuide[] = [];
  for (let i = 0; picked.length < limit && (i < older.length || i < newer.length); i += 1) {
    if (older[i]) picked.push(older[i]);
    if (picked.length < limit && newer[i]) picked.push(newer[i]);
  }
  return picked;
}

export function getGuideBySlug(slug: string): MarketplaceGuide | undefined {
  return MARKETPLACE_GUIDES.find((g) => g.slug === slug);
}

/**
 * The buyer-facing guides that apply to one storefront or listing.
 *
 * The guide library is the only substantial original prose this site owns —
 * twelve articles, roughly ten thousand words, written for this marketplace.
 * Until now it was reachable only from the homepage, /guides and the category
 * filter panels, so a reviewer or a crawler who arrived on a listing page (the
 * page Google actually indexes) had no path to any of it. Every listing and
 * storefront page was a dead end for the site's best content.
 *
 * These are chosen by what the page is actually about rather than rotated at
 * random, because a link that does not apply is worth less than no link: a
 * property storefront gets the inspection-and-fee guide, an artisan gets the
 * hiring checklist, and everything gets the Delivery PIN escrow guide, since
 * that is the protection this marketplace promises on every order. Merchant-
 * facing guides (payouts, photography, writing descriptions) are deliberately
 * excluded — a shopper reading a listing page is not the audience for them.
 *
 * Deterministic for a given context, so a page's outbound links do not change
 * between crawls.
 */
export interface BuyerGuideContext {
  /** Property listings, where inspection fees and verification are the risk. */
  property?: boolean;
  /** Artisan and site-visit trades, where hiring carefully is the risk. */
  artisan?: boolean;
  /** Anything priced by quotation rather than a fixed number. */
  quotation?: boolean;
}

const BUYER_GUIDE_PRIORITY: { slug: string; when: (context: BuyerGuideContext) => boolean }[] = [
  { slug: "property-inspection-safety-guide-akwa-ibom", when: (c) => Boolean(c.property) },
  { slug: "hiring-verified-artisans-akwa-ibom", when: (c) => Boolean(c.artisan) },
  { slug: "how-delivery-pin-escrow-works-akwa-ibom", when: () => true },
  { slug: "fixed-price-from-price-or-quotation-akwa-ibom", when: (c) => Boolean(c.quotation) },
  { slug: "akwa-ibom-delivery-pickup-zones-guide", when: () => true },
  { slug: "order-status-stages-explained-akwa-ibom", when: () => true },
  { slug: "safe-online-shopping-guide-akwa-ibom", when: () => true },
];

export function buyerGuides(context: BuyerGuideContext = {}, limit = 3): MarketplaceGuide[] {
  const picked: MarketplaceGuide[] = [];
  for (const candidate of BUYER_GUIDE_PRIORITY) {
    if (picked.length >= limit) break;
    if (!candidate.when(context)) continue;
    const guide = getGuideBySlug(candidate.slug);
    if (guide) picked.push(guide);
  }
  return picked;
}
