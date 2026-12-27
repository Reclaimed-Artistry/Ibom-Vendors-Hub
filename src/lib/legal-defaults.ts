/**
 * Default legal documents.
 *
 * Each page renders the admin-editable copy from `platform_settings` when it is
 * long enough to be a real document (>= 800 characters, enforced in
 * `src/lib/settings.ts`), and falls back to the text here otherwise. So these
 * strings are live production copy on any deployment where the admin has not
 * written their own — treat every edit as a change to a published legal notice.
 *
 * Rules observed in this file:
 *   - Nothing here claims a fact about the business that the code cannot prove.
 *     Where a detail is genuinely unknown (registered company name, CAC/RC
 *     number, registered address, Data Protection Officer) it is left as a
 *     visible [BRACKETED PLACEHOLDER] rather than filled with a plausible
 *     invention. Search this file for "PLACEHOLDER" to list what must be
 *     supplied before these pages are final.
 *   - Every statement about what the platform *does* matches the code: the
 *     interest calculation is flat, not reducing balance (`src/lib/loan-terms.ts`);
 *     visit telemetry stores a truncated IP and only after consent
 *     (`src/app/api/visit/route.ts`, `src/components/cookie-consent.tsx`).
 */

export const DEFAULT_PRIVACY_POLICY = `# Privacy Policy

Ibom Vendors Hub ("we", "our", "us") respects your privacy and is committed to protecting personal information collected across our marketplace, vendor storefronts, customer accounts, and small-business loan services in Nigeria.

This policy explains what we collect, why we are allowed to collect it, how long we keep it, and what you can do about it. It applies to ibomvendorshub.com, vendor storefront subdomains, and the loan application portal.

## 1. Information We Collect

- **Account and identity details:** Full name, email address, phone number, delivery addresses, and login credentials (including Google Sign-In profile identifiers when you choose Google authentication).
- **Vendor verification records:** Business name, category, location in Akwa Ibom State, National Identification Number (NIN), proof of residence or storefront documentation, and settlement bank account details needed to verify merchants and pay out completed orders.
- **Orders, bookings, and communications:** Purchased items, custom measurements or service notes, booking schedules, quotation requests, order tracking events, reviews, and support messages sent through the platform.
- **Loan application records:** When you apply for financing through the loan portal, we collect your name, address, phone numbers, an identity number, sex, date of birth, occupation, two sureties (guarantors) with the same core details, bank account details, and passport photographs. These are used to assess eligibility, conduct a physical assessment of your business premises, disburse an approved facility, and track repayments.
- **Optional loan fields:** The application form also asks for your town of origin, religion, place of worship, worship community and church address. **These fields are optional.** You can leave every one of them blank and your application will still be accepted and assessed. They are used only to help a loan officer locate and verify you and your sureties during the physical assessment. If you would rather not share them, do not.
- **Technical and usage information:** Session cookies that keep you signed in and your cart intact, and — only if you consent through our cookie banner — first-party visit statistics recording the pages viewed, a browser-local session identifier, your referrer, your browser's user-agent string, and a truncated form of your IP address (for IPv4 the last octet is removed, so we store 197.210.55.0 rather than 197.210.55.42). If you decline, none of this is recorded. See our Cookie Policy for the full list.

## 2. Sensitive Information, and Information About Other People

Two categories deserve separate treatment because they carry more risk.

**Sensitive and special-category data.** Your NIN, identity numbers, passport photographs, bank account details, date of birth and — if you choose to supply them — religion and place of worship are treated as sensitive personal data under the Nigeria Data Protection Act. We collect the identity, financial and photograph data because a lender cannot lawfully verify a borrower or disburse money without it. We collect the religious fields only with your separate, explicit, unticked consent, and only because they help a loan officer find you locally; they are never used to decide whether you get a loan, on what terms, or at what price.

**Information you give us about sureties.** A loan application requires two sureties, and it is you — the applicant — who enters their names, addresses, phone numbers, identity numbers, dates of birth and passport photographs. You are providing personal data belonging to other people. By submitting the form you confirm that each surety knows you are naming them, has agreed to act as your guarantor, and has agreed to us holding and verifying their details for this application. We process surety data to verify that the guarantor is a real, contactable person and to enforce the guarantee if the loan is not repaid. Sureties have the same rights over their own data as any other individual: they can write to us directly at the address in section 10 without going through the applicant.

## 3. Why We Are Allowed to Process It

We rely on the following lawful bases under the Nigeria Data Protection Act:

- **Consent** — for optional loan fields about religion and worship, for first-party visit statistics, and for any marketing message we send you. You can withdraw consent at any time and it will not affect anything already done.
- **Performance of a contract** — to hold your account, take your order, deliver it, collect a Delivery PIN confirmation, pay the vendor, and service a loan you have applied for.
- **Legal obligation** — merchant identity verification, accounting and tax records, and responses to lawful requests from Nigerian regulators or courts.
- **Legitimate interests** — preventing fraud on the marketplace, keeping the platform secure, and measuring which pages vendors' customers actually reach. We do not use this basis for anything you would find surprising.

## 4. How We Use Personal Information

- To create and authenticate customer, vendor, loan officer, and administrator accounts.
- To verify Akwa Ibom merchants before storefronts go public and protect shoppers against fraud.
- To process orders, bookings, wallet balances, bank transfers, and 6-digit Delivery PIN confirmations.
- To review business loan applications, assign loan officers, verify sureties, and administer repayments.
- To send transactional order confirmations, verification notices, loan updates, and support replies.
- To comply with Nigerian legal, regulatory, tax, and dispute-resolution obligations.

We do not use your data for automated decisions that legally bind you. A loan application is read and decided by a named human loan officer; the platform calculates the repayment schedule arithmetically but does not approve or decline anything by itself.

## 5. Cookies, Google AdSense, and Third-Party Advertising

We use cookies and similar storage for essential session management, shopping cart persistence, security, and — with your consent — first-party visit statistics and advertising. Our Cookie Policy lists every cookie and storage key we know about, and our cookie banner lets you accept or reject the non-essential ones before we set them.

- **Google AdSense and third-party vendors:** Third-party vendors, including Google, use cookies to serve ads based on a visitor's prior visits to Ibom Vendors Hub or other websites on the internet.
- **Advertising cookies:** Google's use of advertising cookies enables Google and its partners to serve ads to visitors based on their visit to this site and/or other sites across the web.
- **Opting out of personalised ads:** You can opt out at any time through [Google Ads Settings](https://www.google.com/settings/ads) or [YourAdChoices](https://www.aboutads.info/choices/). You will still see ads; they just stop being based on your browsing.
- **Essential storage** required for authentication, security, and checkout cannot be disabled without breaking your account and your orders.

## 6. How Information Is Shared

- **With vendors you transact with:** When you place an order, request a quotation, or book a service, the merchant receives the name, delivery address, phone number, and order instructions required to fulfil your request.
- **With payment, email, and storage infrastructure:** Trusted service providers process card and bank payments, deliver transactional email, and host secure file uploads under confidentiality and access controls. These are processors acting on our instructions, not independent buyers of your data.
- **With loan officers and lending partners:** Loan application records are shared only with the authorised Money Steward / Ibom Vendors Hub loan officers and administrators assigned to verify and service your facility.
- **With regulators and courts** where Nigerian law requires it.
- We never sell personal phone numbers, email addresses, or verification documents to data brokers or unrelated marketers.

## 7. Storage Outside Nigeria

Our infrastructure providers — database hosting, file storage, transactional email delivery, and website hosting — operate data centres outside Nigeria, so your personal data may be transferred to and processed in another country. Where that happens we rely on the cross-border transfer conditions in the Nigeria Data Protection Act: the receiving provider is bound by contract to process the data only on our instructions, with encryption in transit and at rest, and access limited to the staff who need it. If you would like the current list of countries in which your data is stored, write to us and we will supply it.

## 8. Data Security and Retention

We protect account credentials with salted cryptographic hashing, isolate public and private database records with role-based and row-level access controls, and transmit traffic over HTTPS. Loan documents and passport photographs are stored in private storage buckets and served only through authenticated, short-lived routes that refuse access to anyone who is not the applicant or an authorised officer.

We keep personal data only as long as we have a reason to:

| Data | How long we keep it | Why |
| --- | --- | --- |
| Account profile and delivery addresses | For the life of the account, then deleted on request | Needed to serve you |
| Orders, bookings, payments and receipts | 6 years from completion | Nigerian accounting and tax record-keeping |
| Loan applications, surety records and repayment history | 6 years after the facility is closed | Lending records, debt recovery and regulatory obligations |
| Vendor verification documents (NIN, proof of residence) | For the life of the storefront, then deleted | Merchant verification |
| Support messages | 24 months from the last reply | Dispute resolution |
| First-party visit statistics | 90 days, then automatically deleted | Analytics only; no long-term value |
| Security and audit logs | 12 months | Fraud prevention |

When a retention period ends, records are deleted by a scheduled job rather than merely hidden from the interface.

## 9. Your Privacy Rights

Under the Nigeria Data Protection Act you have the right to:

- **Know** what personal data we hold about you, and receive a copy in a portable format.
- **Correct** anything inaccurate or incomplete.
- **Delete** your data, except where we must keep it for accounting, tax, lending or legal obligations — in that case we will tell you exactly what we kept and why.
- **Object** to processing based on our legitimate interests, and to direct marketing of any kind.
- **Restrict** processing while a dispute about accuracy is resolved.
- **Withdraw consent** at any time, without affecting anything lawfully done before you withdrew it.
- **Complain** to the Nigeria Data Protection Commission (NDPC) if you believe we have mishandled your data. You can also complain to us first and we will try to put it right.

You can update profile and address details directly in your account dashboard. For anything else, write to the address in section 11. We will acknowledge a request within 7 days and respond substantively within 30 days. We may ask you to confirm your identity first, because handing your data to the wrong person would be a worse breach than the delay. Requests are free.

## 10. Children

Ibom Vendors Hub is not directed at children and we do not knowingly collect data from anyone under 18. Accounts, storefronts and loan applications all require the holder to be at least 18, and the loan form's date of birth is validated against that minimum. If you believe a child's data has reached us, tell us and we will delete it.

## 11. Contact Us and Data Protection Officer

For privacy questions, cookie enquiries, or data requests, reach us at [support@ibomvendorshub.com](mailto:support@ibomvendorshub.com) or through the Contact Support page.

**Data controller:** [PLACEHOLDER — registered company name and CAC/RC number]
**Registered address:** [PLACEHOLDER — street address, city, state, Nigeria]
**Data Protection Officer:** [PLACEHOLDER — DPO name and direct email, or a statement that none has been designated]

## 12. Changes to This Policy

When we change this policy we update the effective date at the top of the page. A change that widens what we collect or how we use it will be announced to affected account holders by email before it takes effect, not only posted here.
`;

export const DEFAULT_TERMS_OF_SERVICE = `# Terms of Service

Welcome to Ibom Vendors Hub. By accessing ibomvendorshub.com, browsing vendor storefronts, placing orders, booking services, opening a storefront, or applying for a business loan, you agree to these Terms of Service.

## 1. About the Marketplace

Ibom Vendors Hub operates an online marketplace and storefront directory connecting independent local merchants, artisans, service providers, and real estate agents in Akwa Ibom State with customers. Unless expressly stated otherwise, each independent storefront is operated by its registered vendor, who is responsible for product accuracy, pricing, quality, fulfilment, and applicable warranties. We provide the platform; in most cases we are not the seller of the goods you buy through it.

## 2. Accounts and Eligibility

- You must be at least 18 years old (or acting with valid legal authority on behalf of a business) to create an account, open a vendor storefront, or submit a loan application. The loan form checks this against your date of birth and rejects an application from anyone under 18.
- You are responsible for safeguarding your password, account session, and any 6-digit Delivery PIN issued for your order.
- Providing false identity records, forged verification documents, or misleading contact information may result in immediate account suspension.
- If you name sureties on a loan application, you confirm that each of them has agreed to act as your guarantor and to us holding their details for that purpose.

## 3. Vendor Storefronts and Prohibited Content

- Registering and owning a storefront on Ibom Vendors Hub is free, subject to merchant verification (including National Identification Number and Proof of Residence review).
- Vendors must describe products, pricing types (fixed price, starting-from price, or quotation), stock levels, preparation times, and made-to-order timelines truthfully.
- **Prohibited listings:** Illegal goods, counterfeit items, weapons, unapproved medical or adult/sexual enhancement claims, fraudulent real estate listings, and deceptive schemes are strictly forbidden and will be suspended or removed.
- Vendors must honour confirmed orders, service bookings, and stated turnaround timelines, and communicate delays promptly.

## 4. Orders, Bookings, Quotations, and Delivery PIN Protection

- **Checkout and fulfilment:** Customers may choose vendor shop pickup or dispatch delivery within supported zones across Akwa Ibom State.
- **Delivery PIN escrow protection:** On eligible orders, payouts remain protected until you confirm receipt or provide your secret 6-digit Delivery PIN to the vendor or dispatch rider upon delivery. Never share your Delivery PIN before inspecting and receiving your order.
- **Refunds, returns and cancellations:** These are governed by our separate [Refund and Cancellation Policy](/refunds), which forms part of these terms. Read it before you order — it sets out who is responsible for a refund, what cannot be returned, and how long you have.
- **Service bookings and inspections:** Artisan and property inspection bookings require accurate site details and adherence to stated inspection/service fees. Property inspection fees are separate from rent or purchase consideration; buyers and tenants must independently verify title and landlord authority before paying rent or purchase deposits.

## 5. Business Loans and Financial Leases

- Business financing offered through the loan portal (in partnership with Money Steward) is subject to a physical inspection of the applicant's business premises, surety (guarantor) verification, and credit approval.
- **How interest is calculated — read this carefully.** The rate is a **flat 10% per month of the original amount borrowed**, charged for each month of the term. It is *not* a reducing-balance rate: the interest does not fall as you repay. Total interest = amount borrowed × 10% × number of months, and total repayable = amount borrowed + total interest.
  - Worked example: borrow ₦100,000 over 4 months → interest ₦10,000 per month → total interest ₦40,000 → total repayable ₦140,000.
  - Expressed as an annual rate, 10% per month flat is a **nominal APR of 120%**. The effective annual rate is higher still, because interest is charged on the full original principal for the whole term while you are paying it down. This is expensive credit. Compare it against other options before you commit.
- Terms run from 1 to 12 months. The exact monthly figure, total interest and total repayable for your request are shown on the application form before you submit it, and again in your repayment schedule if you are approved.
- **Late payment and default.** If an instalment is missed, the outstanding balance may be accelerated — that is, the whole remaining amount becomes due at once — and we may pursue recovery from you and from your sureties, who are jointly liable under the guarantee they signed. Late payment will also be recorded against your account and may affect future applications.
- **Optional fields.** The application asks for your town of origin, religion, place of worship and church address. These are optional. Leaving them blank is not a reason to decline an application and does not affect your rate.
- Approval, approved principal amounts, and disbursement timing remain at the discretion of authorised loan officers and platform administrators. If your application is declined you may ask why and we will tell you in plain terms.
- **Lender details:** [PLACEHOLDER — legal entity providing the credit, its Money Lenders Licence number and issuing state, and its FCCPC registration number if it is a digital lender].

## 6. Intellectual Property and Platform Conduct

Platform branding, software, layout, and original marketplace guides belong to Ibom Vendors Hub. Vendors retain ownership of authentic product photography and descriptions they upload while granting us a non-exclusive licence to display, resize, and promote those listings across the marketplace directory. Automated scraping, spam submissions, or interference with site security is prohibited.

## 7. Suspension, Disputes, and Limitation of Liability

We reserve the right to suspend or unlist any storefront or listing that breaches these terms, receives unresolved fraud complaints, or violates advertising and content safety policies. Ibom Vendors Hub provides marketplace infrastructure on an "as available" basis and is not liable for indirect losses arising from vendor fulfilment delays, inaccurate third-party listings, or external payment network interruptions, except where liability cannot be excluded under Nigerian law. Nothing in these terms limits liability for death or personal injury caused by negligence, for fraud, or for any other liability that Nigerian law does not permit us to exclude.

**Raising a dispute:** Contact us first through the Contact Support page with your order reference. We will acknowledge it within one business day. If a vendor does not resolve a valid complaint, escalate to us and we will mediate under the Refund and Cancellation Policy. If you are not satisfied with our handling, you may complain to the Federal Competition and Consumer Protection Commission (FCCPC).

## 8. Governing Law and Support

These Terms of Service are governed by the laws of the Federal Republic of Nigeria. For order disputes, merchant verification queries, or policy notices, contact [support@ibomvendorshub.com](mailto:support@ibomvendorshub.com).

Our other policies form part of your agreement with us: the [Privacy Policy](/privacy), the [Cookie Policy](/cookie-policy) and the [Refund and Cancellation Policy](/refunds).
`;

export const DEFAULT_COOKIE_POLICY = `# Cookie Policy

This policy explains what Ibom Vendors Hub stores on your device, why, and how to control it. It sits alongside our [Privacy Policy](/privacy) and [Terms of Service](/terms).

## 1. The short version

- We cannot run the shop without **essential** storage. It keeps you signed in, holds your cart, and confirms your Delivery PIN. It is always on.
- Everything else is **off until you turn it on**. Our cookie banner appears on your first visit, and "Reject non-essential" is the same size and the same one click as "Accept all".
- We do not use Google Analytics, a Meta pixel, or a TikTok pixel. There is no third-party tracking script on this site beyond Google AdSense, described below.
- You can change your mind at any time from the "Cookie choices" link in the footer of every page.

## 2. What a cookie actually is

A cookie is a small piece of text a website asks your browser to keep and send back on your next visit. "Similar storage" means anything else kept on your device for the same purpose — in our case one entry in your browser's localStorage. Neither can read files on your device, and neither can run code.

## 3. Essential storage — always on, no choice offered

These are strictly necessary, so the law does not require us to ask. Turning any of them off breaks the feature named beside it.

| Name | Type | What it does | How long |
| --- | --- | --- | --- |
| Session / authentication cookie | Cookie | Keeps you signed in so you do not re-enter your password on every page | Until you sign out or the session expires |
| Cart state | Cookie / storage | Holds the items you have added before checkout | Until the order is placed or the cart is cleared |
| Delivery PIN confirmation | Server-side | Matches your secret 6-digit PIN to an order so the vendor can be released for payment | Life of the order |
| \`ivh_consent\` | Cookie | Remembers the choices you made on the banner, so we do not ask on every page | 180 days |

## 4. Visit statistics — only with your consent

If you accept, we record our own first-party statistics. No advertising network receives this data and it is not shared with anyone outside the platform.

| Name | Type | What it does | How long |
| --- | --- | --- | --- |
| \`ivh_visit_session\` | localStorage | A random identifier so your repeat visits in one browser count as one visitor rather than many | Until you clear it, or reject |
| \`page_visits\` record | Server-side | The page path, referrer, browser user-agent, a **truncated** IP address (for IPv4 the last octet is removed, so we keep 197.210.55.0 not 197.210.55.42) and a timestamp | **90 days**, then deleted automatically |

We do not store your full IP address. Requests from known bots and crawlers are discarded without being recorded. If you reject, the beacon never fires and our server also refuses the write, so the two cannot drift apart.

## 5. Advertising — Google AdSense

This site shows advertising served by Google AdSense. Google's loader sets and reads **its own** cookies, which are outside our control.

| Provider | What it does | How to opt out |
| --- | --- | --- |
| Google AdSense | Serves ads and measures whether they were seen or clicked. May use your visits to this and other sites to personalise them | [Google Ads Settings](https://www.google.com/settings/ads) |
| Other third-party ad vendors | Serve ads alongside Google | [YourAdChoices](https://www.aboutads.info/choices/) |

We record your advertising preference on our banner, but we want to be straight with you: only Google can stop using its own cookies for personalisation, which is why the banner hands you Google's tools rather than implying a switch we cannot operate. Opting out does not remove ads — it stops them being based on your browsing.

## 6. What we do not use

No Google Analytics or gtag. No Meta, TikTok, X or LinkedIn pixels. No embedded maps, YouTube videos, Facebook widgets, or third-party live-chat scripts — each of which would otherwise set its own cookies before you had chosen anything.

## 7. Changing your mind, and browser controls

- **This site:** the "Cookie choices" link in the footer reopens the banner with your current settings.
- **Your browser:** every mainstream browser lets you delete cookies, block third-party cookies, or block cookies from a specific site. See your browser's privacy settings. Blocking essential cookies will sign you out and empty your cart.
- **Do Not Track / Global Privacy Control:** we honour a consent rejection regardless of these signals, because our statistics are off until you opt in — so a browser that sends them simply stays untracked.

## 8. Contact

Questions about this policy, or a request for the data our statistics hold about your visits, go to [support@ibomvendorshub.com](mailto:support@ibomvendorshub.com).

**Operator:** [PLACEHOLDER — registered company name, CAC/RC number and registered street address]
`;

export const DEFAULT_REFUND_POLICY = `# Refund and Cancellation Policy

This policy tells you who is responsible when something goes wrong with an order, what you are entitled to, what cannot be returned, and exactly how to ask. It forms part of our [Terms of Service](/terms).

## 1. Who is responsible for your refund

Ibom Vendors Hub is a marketplace. Most storefronts are operated by independent Akwa Ibom vendors, and **the vendor you bought from is the seller of record and is responsible for refunds, replacements and any warranty on their goods or services.** We provide the platform, hold your money in escrow on eligible orders until you confirm delivery, and mediate when a vendor will not respond. Where a listing states that Ibom Vendors Hub is the seller, we are responsible directly.

## 2. What you are entitled to

You are entitled to a refund or a replacement when:

- The item arrives **damaged, spoiled, or not in the condition described** in the listing.
- The item is **materially different** from what you ordered — wrong product, wrong size where a fixed size was specified, wrong colour where a colour was specified, or a counterfeit.
- The order **never arrives** within the timeframe the vendor stated, and the vendor cannot show proof of dispatch.
- A **booked service does not take place** and the vendor did not give you reasonable notice or offer a new date.
- The vendor **cancels** after you have paid.
- You were **charged twice** for the same order.

For a made-to-order, custom or perishable item that turns out faulty or not as described, the vendor should first offer to **remake, replace or part-refund**. A full cash refund is not automatic in those cases — see section 3.

## 3. What cannot be returned

Because of the nature of the goods, the following are **not refundable once accepted in good condition**, unless they are faulty or not as described:

- **Perishable food, freshly cooked meals, groceries, cut fruit, and anything with a short shelf life.**
- **Items made to your measurements or specifications** — tailored clothing, custom cakes with your wording, engraved items, furniture built to your dimensions, printed material carrying your artwork.
- **Unsealed personal-care, cosmetic, underwear and hygiene products.**
- **Digital goods, airtime and recharge value** once delivered.
- **Items you have used, washed, altered or damaged yourself** after delivery.
- **Property inspection fees.** These pay for the agent's time and are not recoverable, whether or not you go on to rent or buy. You should independently verify title and the landlord's authority before paying any rent or deposit.

Changing your mind about a standard, non-perishable, non-custom item is different: you may request a return within **[PLACEHOLDER — number of days, e.g. 7]** days of delivery, provided it is unused, complete and in its original packaging. Return delivery is at your cost unless the item was faulty or wrongly sent.

## 4. How to request a refund

1. **Contact the vendor first**, from the order page in your account or through the message thread attached to your order. Give your order reference (it starts \`IVH-\`) and say clearly what is wrong and what you want — refund, replacement, or remake.
2. **Attach evidence.** Photographs of the damage, the item as it arrived, and the packaging. For a missing order, the tracking events you can see. This is what makes a decision fast.
3. **Wait for the vendor's response.** Vendors are expected to respond within **[PLACEHOLDER — number of hours/days, e.g. 48 hours]**. You can see the status of your request in your account at any time.
4. **Escalate to us if the vendor does not resolve it.** Use the Contact Support page, quote your order reference, and tell us what the vendor said or that they did not reply. An administrator reviews the case, and we can approve or decline the refund request on the record. Both you and the vendor are told the outcome and the reason.

Requests can also be raised by email at [support@ibomvendorshub.com](mailto:support@ibomvendorshub.com) or by phone on the support line in the footer.

## 5. Timing

- Once a refund is **approved**, the vendor or we initiate it immediately.
- A refund to your **Ibom Vendors Hub wallet** is available as soon as it is approved.
- A refund by **bank transfer** typically reaches your account within **[PLACEHOLDER — number of business days, e.g. 3–5]** working days, depending on your bank. We cannot speed up the receiving bank, but we will give you the transfer reference.
- Where you paid a vendor **directly by bank transfer** or **cash on delivery**, the money never passed through us, so the refund must come from the vendor. We will still mediate and we can suspend a vendor who refuses to honour a valid claim.

## 6. Cancellations

- **Before the vendor accepts or starts work:** cancel from the order page and you will be refunded in full.
- **After preparation has begun** — food cooked, fabric cut, a rider dispatched — a full refund is not available. You may still be entitled to a partial refund at the vendor's discretion, and you remain entitled to a full one if what arrives is faulty or not as described.
- **Bookings** can be rescheduled or cancelled free of charge up to **[PLACEHOLDER — notice period, e.g. 24 hours]** before the scheduled time. Inside that window the vendor may charge for time already committed.

## 7. Your Delivery PIN

Never give out your 6-digit Delivery PIN until you have physically received and inspected the order. Sharing it early releases the vendor's payment from escrow and weakens your position if the goods then turn out to be wrong. If a rider asks for the PIN before handing anything over, refuse and tell us.

## 8. Loans are not covered by this policy

Money borrowed through the loan portal is a credit agreement, not a purchase, so it is not refundable. If you believe you were mis-sold a loan, charged more than the disclosed schedule, or recorded as having missed a payment you actually made, that is a complaint rather than a refund request — write to us and we will investigate. Loan pricing and the right to complain are set out in section 5 of the [Terms of Service](/terms).

## 9. If you are not satisfied with the outcome

You may complain to the **Federal Competition and Consumer Protection Commission (FCCPC)**, which handles consumer protection complaints in Nigeria, or to the **Nigeria Data Protection Commission** where your complaint is about your personal data. Going to a regulator is always open to you; you do not need our permission and it does not affect how we handle your order.

## 10. Contact

Ibom Vendors Hub — [support@ibomvendorshub.com](mailto:support@ibomvendorshub.com), or the Contact Support page.

**Seller of record for platform-sold items:** [PLACEHOLDER — registered company name, CAC/RC number and registered street address]
`;
