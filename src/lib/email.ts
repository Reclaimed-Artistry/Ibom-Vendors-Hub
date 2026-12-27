import nodemailer, { type Transporter } from "nodemailer";
import { createHmac, timingSafeEqual } from "node:crypto";
import { systemDb } from "@/lib/db";
import { emailFrom, getSettings, mailProvider, url, type MailProvider } from "@/lib/settings";
import { formatMoney } from "@/lib/utils";

/**
 * Transactional email.
 *
 * All messages are rendered through reusable HTML templates, persisted to
 * `email_logs` (with dedupe keys so an event can never be emailed twice) and
 * delivered through the configured provider: SMTP when `SMTP_HOST`/`SMTP_USER`/
 * `SMTP_PASS` are set (Whogohost/Go54 mail). There is no fallback provider.
 * Without SMTP credentials the message is still rendered and stored,
 * which keeps every flow testable and visible to administrators under
 * Admin → Emails.
 */

export interface EmailData {
  name?: string;
  email?: string;
  storeName?: string;
  storeUrl?: string;
  orderReference?: string;
  checkoutReference?: string;
  amount?: number | string;
  currency?: string;
  items?: Array<{ name: string; quantity: number; line_total?: number | string; unit_price?: number | string }>;
  status?: string;
  reason?: string;
  note?: string;
  link?: string;
  code?: string;
  planName?: string;
  expiresAt?: string;
  daysRemaining?: number | string;
  eta?: string;
  scheduledFor?: string;
  quoteAmount?: number | string;
  message?: string;
  subject?: string;
  /** Pre-rendered heading, for templates whose caller knows the situation best. */
  heading?: string;
  /**
   * Flags the overdue wording of a template that also serves an advance notice.
   *
   * A pre-rendered `rows` table is deliberately NOT declared here: callers build
   * theirs with `.map()` and get `string[][]`, which is not assignable to the
   * `[string, string][]` the layout wants, so the loan and approval templates
   * narrow it with an inline cast instead. Declaring the tuple type here would
   * force that cast onto every existing call site.
   */
  overdue?: boolean;
  /** Loan reminder staff copy: who the reminder is about. */
  borrowerName?: string;
  borrowerPhone?: string;
  [key: string]: unknown;
}

interface RenderedEmail {
  subject: string;
  heading: string;
  intro: string;
  rows?: Array<[string, string]>;
  cta?: { label: string; href: string };
  footnote?: string;
  /** Rendered large and centred, for a code the reader has to retype by hand. */
  code?: string;
}

const BRAND = {
  name: "Ibom Vendors Hub",
  teal: "#0f766e",
  gold: "#d97706",
  ink: "#0f172a",
  muted: "#64748b",
  surface: "#f8fafc",
};

function money(amount: unknown, currency = "NGN") {
  return formatMoney(Number(amount ?? 0), currency);
}

function esc(value: unknown) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function itemsTable(items: NonNullable<EmailData["items"]>, currency = "NGN") {
  const rows = items
    .map(
      (item) => `<tr>
        <td style="padding:8px 0;color:${BRAND.ink}">${esc(item.name)} <span style="color:${BRAND.muted}">× ${item.quantity}</span></td>
        <td style="padding:8px 0;text-align:right;color:${BRAND.ink}">${money(
          item.line_total ?? Number(item.unit_price ?? 0) * item.quantity,
          currency,
        )}</td>
      </tr>`,
    )
    .join("");
  return `<table role="presentation" width="100%" style="border-collapse:collapse;font-size:14px;margin-top:12px">${rows}</table>`;
}

function template(name: string, data: EmailData): RenderedEmail {
  const site = url("/");
  const trackLink = data.orderReference
    ? url(`/track?reference=${encodeURIComponent(data.orderReference)}`)
    : site;

  switch (name) {
    case "order_fulfilment_time":
      return {
        subject: `${data.status === "pickup" ? "Pickup time" : "Expected arrival"} · ${data.orderReference}`,
        heading: data.status === "pickup" ? "Your vendor shared a pickup time" : "Your vendor shared an arrival estimate",
        intro: `${data.storeName} updated the expected time for your order.`,
        rows: [["Order", String(data.orderReference)], [data.status === "pickup" ? "Come for pickup" : "Arrival at your location", String(data.eta)], ["Message", String(data.note || "—")], ...(data.status === "pickup" ? [["Pickup location", String(data.pickupLocation || "See your order for the vendor’s address")]] as Array<[string, string]> : [])],
        cta: { label: "View your order", href: data.link ?? url("/account/orders") },
        footnote: "Times are estimates in Nigeria time (WAT, UTC+1), not confirmation that delivery or pickup has happened.",
      };

    case "inspection_requested":
      return { subject: String(data.subject ?? "Property inspection"), heading: String(data.subject ?? "Property inspection"), intro: String(data.message ?? ""), cta: { label: "View bookings", href: data.link ?? url("/account/bookings") } };

    case "admin_notification":
      return {
        subject: `Ibomvendorshub · ${data.subject ?? "New notification"}`,
        heading: String(data.subject ?? "New notification"),
        intro: String(data.message ?? "You have a new administrator notification."),
        cta: { label: "View notification", href: data.link ?? url("/admin/notifications") },
        footnote: "This is an email copy of a new admin notification. Sign in to your administrator account to view details or take action.",
      };

    case "manual_payment_review":
      return {
        subject: `Payment approval needed · ${data.orderReference}`,
        heading: "A customer uploaded a payment receipt",
        intro: `A bank-transfer receipt for ${data.storeName} is ready for review. Open your dashboard, check the exact amount in your bank account, and approve or reject the payment. A screenshot alone is not confirmation of credit.`,
        rows: [["Order", String(data.orderReference ?? "")], ["Expected amount", money(data.amount, data.currency)]],
        cta: { label: "Review payment receipt", href: data.link ?? url("/vendor/payment-approvals") },
        footnote: "This payment goes directly to your bank account. It is not held in platform escrow and will not create a platform-wallet payout.",
      };

    case "verify_email":
      return {
        subject: "Verify your Ibom Vendors Hub email address",
        heading: "Confirm your email address",
        intro: `Hi ${data.name ?? "there"}, welcome to Ibom Vendors Hub. Confirm your email address to secure your account and receive order updates.`,
        cta: { label: "Verify my email", href: data.link ?? site },
        footnote: "This link expires in 24 hours. If you did not create an account you can safely ignore this email.",
      };
    case "signup_otp":
      return {
        subject: `${data.code ?? "Your code"} is your Ibom Vendors Hub verification code`,
        heading: "Confirm your email address",
        intro: `Hi ${data.name ?? "there"}, enter this code to confirm that ${data.email ?? "this email address"} belongs to you and finish creating your Ibom Vendors Hub account.`,
        code: data.code,
        footnote: `The code expires in ${data.expiresAt ?? "10 minutes"}. If you did not create an account, ignore this email and nothing will be activated.`,
      };
    case "reset_password":
      return {
        subject: "Reset your Ibom Vendors Hub password",
        heading: "Reset your password",
        intro: `Hi ${data.name ?? "there"}, we received a request to reset your password. Choose a new password using the button below.`,
        cta: { label: "Choose a new password", href: data.link ?? site },
        footnote: "The link expires in 60 minutes. You can ignore this email if you did not request a reset.",
      };
    case "account_security":
      return {
        subject: "Your account security was updated",
        heading: "Account security updated",
        intro: data.message ?? "Your password was changed successfully.",
        footnote: "If this wasn't you, reset your password immediately and contact support.",
      };
    case "vendor_welcome":
      return {
        subject: `Your storefront is live — ${data.storeName ?? ""}`.trim(),
        heading: "Your storefront is ready 🎉",
        intro: `Hi ${data.name ?? "there"}, ${data.storeName ?? "your store"} is now on Ibom Vendors Hub. Start adding products and share your store link with customers.`,
        rows: [
          ["Store URL", data.storeUrl ?? ""],
          ["Store ownership", "Absolutely free"],

        ],
        cta: { label: "Open my dashboard", href: url("/vendor") },
      };
    case "vendor_pending_review":
      return {
        subject: `Application received (48h review) — ${data.storeName ?? ""}`.trim(),
        heading: "Storefront under 48-hour verification",
        intro: `Hi ${data.name ?? "there"}, thank you for registering ${data.storeName ?? "your storefront"} on Ibom Vendors Hub. Our verification team is reviewing your uploaded Proof of Residence, NIN, and business details within 48 hours. You can already sign in and add products — we will notify you immediately once your store is approved and open to shoppers.`,
        rows: [
          ["Storefront", data.storeName ?? ""],
          ["Reserved URL", data.storeUrl ?? ""],
          ["Review SLA", `Within 48 hours (by ${data.reviewDeadline ?? "48h"})`],
        ],
        cta: { label: "Prepare my products", href: url("/vendor") },
      };
    case "store_approved":
      return {
        subject: `Approved! ${data.storeName ?? "Your storefront"} is now OPEN 🎉`,
        heading: "Your storefront is approved & open!",
        intro: `Congratulations ${data.name ?? "there"}! After reviewing your registration documents, our team has approved ${data.storeName ?? "your storefront"}. Your store is now publicly open and accepting customer orders across Akwa Ibom.`,
        rows: [
          ["Live Storefront", data.storeUrl ?? ""],
          ["Status", "Approved & Open"],
        ],
        cta: { label: "View live storefront", href: data.storeUrl ?? url("/vendor") },
      };
    case "store_declined":
      return {
        subject: `Storefront application update — ${data.storeName ?? ""}`.trim(),
        heading: "Storefront application declined",
        intro: `Hi ${data.name ?? "there"}, after reviewing the documents submitted for ${data.storeName ?? "your storefront"}, we could not approve the application yet.`,
        rows: [
          ["Storefront", data.storeName ?? ""],
          ["Reason", data.reason ?? "Verification documents require correction."],
        ],
        cta: { label: "Update verification documents", href: url("/vendor/store") },
        footnote: "Once you upload updated verification documents in your Store Profile, our team will re-review your application within 48 hours.",
      };
    case "store_deleted":
      return {
        subject: `Storefront permanently removed — ${data.storeName ?? ""}`.trim(),
        heading: "Storefront deleted",
        intro: `Hi ${data.name ?? "there"}, the storefront ${data.storeName ?? ""} and its catalogue have been permanently deleted from Ibom Vendors Hub.${data.reason ? ` Reason: ${data.reason}` : ""}`,
        cta: { label: "Visit Ibom Vendors Hub", href: site },
      };
    case "customer_welcome":
      return {
        subject: "Welcome to Ibom Vendors Hub",
        heading: "Welcome aboard",
        intro: `Hi ${data.name ?? "there"}, your customer account is ready. Discover authentic vendors across Akwa Ibom and track every order in one place.`,
        cta: { label: "Start exploring", href: site },
      };
    case "order_receipt":
      return {
        subject: `Order ${data.orderReference} received`,
        heading: "We received your order",
        intro: `Thanks ${data.name ?? ""}! Your order from ${data.storeName ?? "the vendor"} has been received and is awaiting payment confirmation.`,
        rows: [
          ["Order reference", data.orderReference ?? ""],
          ["Store", data.storeName ?? ""],
          ["Total", money(data.amount, data.currency)],
        ],
        cta: { label: "Track my order", href: trackLink },
      };
    case "order_vendor_new":
      return {
        subject: `New order ${data.orderReference} — ${money(data.amount, data.currency)}`,
        heading: "You have a new order",
        intro: `A new order just came in${data.storeName ? ` for ${data.storeName}` : ""}. Review it and accept it from your dashboard.`,
        rows: [
          ["Order reference", data.orderReference ?? ""],
          ["Customer", data.name ?? ""],
          ["Total", money(data.amount, data.currency)],
        ],
        cta: { label: "Open order", href: url("/vendor/orders") },
      };
    case "payment_confirmed":
      return {
        subject: `Payment confirmed for ${data.orderReference ?? "your order"}`,
        heading: "Payment confirmed",
        intro: `We have verified your payment of ${money(data.amount, data.currency)}. The vendor has been notified and will process your order shortly.${
          data.deliveryPin
            ? ` Your 6-digit delivery PIN is ${data.deliveryPin} — share it with the vendor only when you receive your order.`
            : ""
        }`,
        rows: [
          ["Order", data.orderReference ?? ""],
          ...(data.deliveryPin ? [["Delivery PIN", String(data.deliveryPin)]] : []),
        ] as Array<[string, string]>,
        cta: { label: "View order", href: trackLink },
      };
    case "order_accepted":
      return {
        subject: `Order ${data.orderReference} accepted`,
        heading: "Your order was accepted",
        intro: `${data.storeName ?? "The vendor"} has accepted your order and will keep you updated at every stage.`,
        rows: [["Estimated completion", data.eta ?? "To be confirmed"]],
        cta: { label: "Track order", href: trackLink },
      };
    case "order_rejected":
      return {
        subject: `Order ${data.orderReference} could not be accepted`,
        heading: "Order could not be accepted",
        intro: `${data.storeName ?? "The vendor"} was unable to accept your order. ${data.reason ? `Reason: ${data.reason}.` : ""}`,
        cta: { label: "View order", href: trackLink },
        footnote: "If you paid for this order, a refund will be processed.",
      };
    case "order_preparing":
      return {
        subject: `Order ${data.orderReference} is being prepared`,
        heading: "Your order is being prepared",
        intro: `${data.storeName ?? "The vendor"} has started preparing your order.`,
        rows: [["Estimated ready time", data.eta ?? "As soon as possible"]],
        cta: { label: "Track order", href: trackLink },
      };
    case "production_started":
      return {
        subject: `Production started for ${data.orderReference}`,
        heading: "Production has started",
        intro: `Great news — ${data.storeName ?? "the maker"} has started production on your order.`,
        rows: [
          ["Estimated completion", data.eta ?? "To be confirmed"],
          ["Progress", data.status ?? "In production"],
        ],
        cta: { label: "See production progress", href: trackLink },
      };
    case "production_completed":
      return {
        subject: `Production completed for ${data.orderReference}`,
        heading: "Production completed",
        intro: `Your order has finished production and is being prepared for dispatch.`,
        rows: [["Estimated dispatch", data.eta ?? "Soon"]],
        cta: { label: "Track order", href: trackLink },
      };
    case "ready_for_pickup":
      return {
        subject: `Order ${data.orderReference} is ready`,
        heading: "Your order is ready",
        intro: `Your order from ${data.storeName ?? "the vendor"} is ready.${data.note ? ` ${data.note}` : " Please arrange collection or handover with the vendor."}`,
        rows: [
          ...(data.eta ? [["Ready time", String(data.eta)]] : []),
          ...(data.pickupLocation ? [["Location", String(data.pickupLocation)]] : []),
        ] as Array<[string, string]>,
        cta: { label: "Order details", href: trackLink },
      };
    case "order_dispatched":
      return {
        subject: `Order ${data.orderReference} is on the way`,
        heading: "Your order has been dispatched",
        intro: `Your order is on its way. ${data.note ?? ""}`,
        rows: [
          ["Estimated arrival", data.eta ?? "Soon"],
          ["Tracking", data.code ?? "Provided by vendor"],
        ],
        cta: { label: "Track delivery", href: trackLink },
      };
    case "order_delivered":
      return {
        subject: `Order ${data.orderReference} delivered`,
        heading: "Delivered — enjoy!",
        intro: `Your order from ${data.storeName ?? "the vendor"} has been delivered. Please take a moment to leave a review — it helps other shoppers. Thank you for shopping on Ibom Vendors Hub.`,
        cta: { label: "Leave a review", href: data.link ? String(data.link) : trackLink },
      };
    case "order_cancelled":
      return {
        subject: `Order ${data.orderReference} cancelled`,
        heading: "Order cancelled",
        intro: `Your order has been cancelled. ${data.reason ? `Reason: ${data.reason}.` : ""}`,
        cta: { label: "View details", href: trackLink },
        footnote: "Any verified payment will be refunded according to our refund policy.",
      };
    case "eta_updated":
      return {
        subject: `Updated timeline for ${data.orderReference}`,
        heading: "Estimated delivery updated",
        intro: `${data.storeName ?? "The vendor"} updated the timeline for your order. These dates are estimates, not guarantees.`,
        rows: [
          ["New estimated date", data.eta ?? ""],
          ["Note", data.note ?? "—"],
        ],
        cta: { label: "View order timeline", href: trackLink },
      };
    case "refund_updated":
      return {
        subject: `Refund ${data.status ?? "update"} for ${data.orderReference ?? "your order"}`,
        heading: "Refund update",
        intro: `Your refund of ${money(data.amount, data.currency)} is now ${data.status ?? "processing"}.`,
        footnote: "Bank settlement usually completes within 3–10 business days.",
      };
    case "booking_confirmed":
      return {
        subject: `Booking confirmed for ${data.scheduledFor ?? "your appointment"}`,
        heading: "Your booking is confirmed",
        intro: `${data.storeName ?? "The vendor"} confirmed your appointment.`,
        rows: [
          ["When", data.scheduledFor ?? ""],
          ["Reference", data.orderReference ?? ""],
        ],
        cta: { label: "View booking", href: trackLink },
      };
    case "quote_requested":
      return {
        subject: `New quotation request${data.storeName ? ` for ${data.storeName}` : ""}`,
        heading: "New quotation request",
        intro: `A customer has requested a quotation. ${data.message ? `They said: “${data.message}”` : ""}`,
        cta: { label: "Respond with a quote", href: url("/vendor/quotations") },
      };
    case "quote_sent":
      return {
        subject: `Your quotation is ready — ${money(data.quoteAmount, data.currency)}`,
        heading: "Your quotation is ready",
        intro: `${data.storeName ?? "The vendor"} has prepared a quotation for your request. Accept it to continue to payment.`,
        rows: [
          ["Amount", money(data.quoteAmount, data.currency)],
          ["Valid until", data.expiresAt ?? "—"],
          ["Note", data.note ?? "—"],
        ],
        cta: { label: "Review quotation", href: url("/account/quotations") },
      };
    case "quote_accepted":
      return {
        subject: "Your quotation was accepted",
        heading: "Quotation accepted",
        intro: `Good news — your quotation of ${money(data.quoteAmount, data.currency)} was accepted. Start work when payment is confirmed.`,
        cta: { label: "Open order", href: url("/vendor/orders") },
      };
    case "quote_rejected":
      return {
        subject: "Your quotation was declined",
        heading: "Quotation declined",
        intro: `A customer declined your quotation of ${money(data.quoteAmount, data.currency)}. ${data.note ? `They said: “${data.note}”` : ""}`,
      };
    case "subscription_activated":
    case "subscription_renewed":
      return {
        subject:
          name === "subscription_renewed"
            ? "Your subscription has been renewed — account active"
            : "Your subscription is active",
        heading: name === "subscription_renewed" ? "Subscription renewed" : "Subscription activated",
        intro: `Your ${data.planName ?? ""} plan is active. Your vendor account and storefront are online and accepting orders.`,
        rows: [
          ["Plan", data.planName ?? ""],
          ["Amount", money(data.amount, data.currency)],
          ["Valid until", data.expiresAt ?? ""],
        ],
        cta: { label: "Open vendor dashboard", href: url("/vendor") },
      };
    case "subscription_expiring":
      return {
        subject: `Your store subscription expires in ${data.daysRemaining ?? "a few"} days`,
        heading: "Your subscription is expiring",
        intro: `Your ${data.planName ?? ""} subscription expires on ${data.expiresAt ?? "soon"}. After expiry, your vendor account and storefront will be suspended until you renew.`,
        rows: [
          ["Days remaining", String(data.daysRemaining ?? "")],
          ["Expiry date", data.expiresAt ?? ""],
        ],
        cta: { label: "Renew subscription", href: url("/vendor/subscription") },
      };
    case "subscription_expired":
      return {
        subject: "Vendor account suspended — subscription expired",
        heading: "Your subscription has expired",
        intro: `Your subscription expired on ${data.expiresAt ?? "today"}. Your vendor account and public storefront are now suspended until you renew. All your products, images and order history remain safe.`,
        cta: { label: "Renew subscription to restore access", href: url("/vendor/subscription") },
      };
    case "store_suspended":
      return {
        subject: "Your storefront has been suspended",
        heading: "Storefront suspended",
        intro: `An administrator suspended your storefront. ${data.reason ? `Reason: ${data.reason}.` : ""}`,
        footnote: "Contact support if you believe this was a mistake. Nothing has been deleted.",
      };
    case "store_reactivated":
      return {
        subject: "Your storefront is live again",
        heading: "Storefront reactivated",
        intro: `Your storefront is publicly available again and customers can place orders.`,
        cta: { label: "View storefront", href: data.storeUrl ?? site },
      };
    case "admin_new_vendor":
      return {
        subject: `[48h Review Required] New storefront: ${data.storeName ?? ""}`,
        heading: "New storefront awaiting 48-hour document review",
        intro: `${data.storeName ?? "A new vendor"} just registered on Ibom Vendors Hub. Review the uploaded Proof of Residence, NIN, CAC details, and business profile within 48 hours to either approve and open the store or decline it.`,
        rows: [
          ["Business / Store", `${data.storeName ?? ""} (${data.storeUrl ?? ""})`],
          ["Owner Name", String(data.name ?? "")],
          ["Owner Email", String(data.email ?? "")],
          ["Owner Phone", String(data.phone ?? "—")],
          ["Location", String(data.location ?? "Akwa Ibom")],
          ["NIN", String(data.nin ?? "—")],
          ["CAC Status", String(data.cacInfo ?? "Not registered")],
          ["Proof of Residence", String(data.proofType ?? "Uploaded")],
          ["48-Hour Deadline", String(data.reviewDeadline ?? "Within 48 hours")],
        ],
        cta: { label: "Review documents & decide (48h)", href: String(data.reviewUrl ?? url("/admin/vendors?status=pending")) },
      };
    case "admin_subscription_payment":
      return {
        subject: `Subscription payment: ${money(data.amount, data.currency)}`,
        heading: "Subscription payment received",
        intro: `${data.storeName ?? "A vendor"} paid for the ${data.planName ?? ""} plan.`,
        rows: [["Amount", money(data.amount, data.currency)]],
        cta: { label: "View payments", href: url("/admin/payments") },
      };
    case "admin_failed_payment":
      return {
        subject: "Failed payment attempt",
        heading: "Payment failure",
        intro: `A payment attempt failed for ${data.storeName ?? data.email ?? "a customer"}.`,
        rows: [
          ["Reference", data.orderReference ?? ""],
          ["Reason", data.reason ?? "Declined by gateway"],
        ],
      };
    case "admin_manual_suspension":
      return {
        subject: `Store suspended: ${data.storeName ?? ""}`,
        heading: "Store suspended",
        intro: `${data.storeName ?? "A store"} was suspended. Reason: ${data.reason ?? "Not provided"}.`,
      };
    case "message_received":
      return {
        subject: data.subject ?? "New customer message",
        heading: "New message",
        intro: `${data.name ?? "Someone"} sent a message${data.storeName ? ` to ${data.storeName}` : ""}.`,
        rows: [
          ["From", data.email ?? ""],
          ["Message", data.message ?? ""],
        ],
        cta: { label: "Reply", href: data.link ?? url("/vendor/messages") },
      };
    case "review_received":
      return {
        subject: "You received a new review",
        heading: "New customer review",
        intro: `${data.name ?? "A customer"} left a review for ${data.storeName ?? "your store"}.`,
        rows: [
          ["Rating", `${data.amount ?? ""} / 5`],
          ["Review", data.message ?? ""],
        ],
        cta: { label: "Respond to review", href: url("/vendor/reviews") },
      };
    case "loan_confirmation":
      return {
        subject: data.subject ?? "Your loan application has been submitted · Ibom Vendors Hub",
        heading: "Loan application received",
        intro: data.message ?? `Hi ${data.name ?? "there"}, your loan application has been received and assigned to a loan officer.`,
        rows: [
          ["Reference", String(data.applicationReference ?? "")],
          ["Loan type", String(data.loanType ?? "Pure Loan")],
          ["Requested amount", String(data.loanAmount ?? "")],
          ["Duration", `${String(data.durationMonths ?? "1")} month(s)`],
          ["Monthly interest", `${String(data.interestRate ?? "10%")} (${String(data.monthlyInterest ?? "")})`],
          ["Total repayable", String(data.totalRepayable ?? "")],
          ["Repayment frequency", String(data.repaymentFrequency ?? "")],
        ],
        cta: { label: "Track my loan", href: url("/account/loans") },
      };
    case "loan_agent_notification":
      return {
        subject: data.subject ?? "New loan application assigned · Ibom Vendors Hub",
        heading: "New loan application assigned",
        intro: data.message ?? `A new loan application has been assigned to you for physical assessment.`,
        rows: [
          ["Reference", String(data.applicationReference ?? "")],
          ["Applicant", String(data.applicantName ?? "")],
          ["Phone", String(data.applicantPhone ?? "")],
          ["Loan type", String(data.loanType ?? "")],
          ["Requested amount", String(data.loanAmount ?? "")],
          ["Duration", `${String(data.durationMonths ?? "1")} month(s)`],
          ["Total repayable", String(data.totalRepayable ?? "")],
          ["Sureties", `${String(data.surety1Name ?? "")}${data.surety2Name ? `, ${String(data.surety2Name)}` : ""}`],
        ],
        cta: { label: "Assess loan application", href: data.link ?? url("/agent/loan-assessments") },
      };
    case "loan_approved":
      return {
        subject: `Your loan has been approved · Ibom Vendors Hub`,
        heading: "Your loan has been approved 🎉",
        intro: `Hi ${data.name ?? "there"}, great news — your loan application has been reviewed and approved by a loan officer.`,
        rows: (data.rows as Array<[string, string]>) ?? undefined,
        cta: {
          label: "View my loan",
          href: data.link ?? url("/account/loans"),
        },
        footnote: `Repayments begin on your next scheduled due date. Keep this email for your records — it shows your approved amount, monthly payment, and repayment plan (${String(data.repaymentPlanType ?? "pure loan")}). If you have questions, reply to this email or contact support.`,
      };
    case "loan_rejected":
      return {
        subject: data.subject ?? "Loan application update · Ibom Vendors Hub",
        heading: "Loan application update",
        intro: data.message ?? `Thank you for your loan application.`,
        rows: [
          ["Reference", String(data.applicationReference ?? "")],
          ["Requested amount", String(data.loanAmount ?? "")],
          ["Notes", String(data.reason ?? "Assessment criteria were not met.")],
        ],
        cta: { label: "Apply again", href: data.link ?? url("/loan") },
      };
    case "loan_payment_recorded":
    case "loan_paid_off":
      return {
        subject: data.subject ?? "Loan repayment update · Ibom Vendors Hub",
        heading: data.template === "loan_paid_off" ? "Loan fully repaid ✅" : "Loan payment recorded",
        intro: data.message ?? "Your loan repayment has been recorded.",
        rows: [
          ["Reference", String(data.applicationReference ?? "")],
          ["Payment received", String(data.amountPaid ?? "")],
          ["Total paid so far", String(data.totalPaid ?? "")],
          ["Remaining balance", String(data.remainingBalance ?? "")],
        ],
        cta: { label: "View my loan", href: url("/account/loans") },
      };

    // Sent by the daily reminder job in src/lib/loan-repayment-monitor.ts, once
    // per configured tier per instalment. The same template carries both the
    // advance reminder and the overdue escalation so the borrower sees one
    // consistent design; `data.overdue` only changes the wording and the CTA.
    case "loan_instalment_reminder":
      return {
        subject: data.subject ?? "Your loan repayment schedule · Ibom Vendors Hub",
        heading: data.heading ?? (data.overdue ? "Loan instalment overdue" : "Loan payment coming due"),
        intro:
          data.message ??
          `Hi ${data.name ?? "there"}, this is a reminder about your next scheduled loan repayment.`,
        rows: (data.rows as Array<[string, string]>) ?? undefined,
        cta: {
          label: data.overdue ? "Pay the outstanding amount" : "Make a repayment",
          href: data.link ?? url("/account/repay-loan"),
        },
        footnote: data.overdue
          ? "Repayments are due on or before each scheduled date under clause 6 of the Loan Terms & Conditions, and an instalment left unpaid past its due date is a default under clause 7. If you have already paid this instalment, this reminder may have crossed with your payment — reply to this email or contact support and we will reconcile it against your balance."
          : "Paying on or before the due date keeps your loan in good standing. Your full instalment-by-instalment schedule is in My Account → My Loans. If you have already paid this instalment, reply to this email and we will reconcile it.",
      };

    // Officer and super-admin copy of the same reminder. Sent only to staff the
    // in-app notification will not already have emailed — notify() mirrors to
    // mail for admin and super_admin roles, so the monitor suppresses this for
    // those recipients rather than mailing them twice.
    case "loan_instalment_reminder_staff":
      return {
        subject: data.subject ?? "Loan repayment reminder issued · Ibom Vendors Hub",
        heading: data.heading ?? (data.overdue ? "Loan instalment overdue" : "Loan payment coming due"),
        intro: data.message ?? "A loan repayment reminder has been issued.",
        rows: [
          ["Borrower", String(data.borrowerName ?? data.name ?? "")],
          ["Borrower phone", String(data.borrowerPhone ?? "")],
          ...((data.rows as Array<[string, string]>) ?? []),
        ],
        cta: { label: "Open loan dashboard", href: data.link ?? url("/admin/loans") },
        footnote: "The borrower has been sent the same reminder by email and in-app notification. No further action is needed unless the instalment stays unpaid.",
      };

    // Sent by src/lib/loan-transfer.ts the moment a borrower uploads a
    // bank-transfer receipt. It reaches the assigned loan officer and the super
    // administrators; the repayment is not marked successful until one of them
    // confirms the credit actually arrived.
    case "loan_repayment_receipt_review":
      return {
        subject: data.subject ?? "Loan repayment receipt to confirm · Ibom Vendors Hub",
        heading: data.heading ?? "A borrower uploaded a loan repayment receipt",
        intro:
          data.message ??
          "A borrower submitted a bank-transfer receipt for a loan repayment. Confirm the credit before marking it successful.",
        rows: (data.rows as Array<[string, string]>) ?? [],
        cta: { label: "Review and confirm payment", href: data.link ?? url("/admin/loan-repayments") },
        footnote:
          "A receipt is not proof of credit. Check the exact amount arrived in the platform account before confirming, and reject with a note if it did not.",
      };

    // Sent to the borrower when a reviewer rejects their receipt, so they know
    // why and that they should not simply pay a second time.
    case "loan_repayment_receipt_rejected":
      return {
        subject: data.subject ?? "Your loan repayment receipt needs attention · Ibom Vendors Hub",
        heading: "Your repayment receipt was not confirmed",
        intro:
          data.message ??
          "We could not confirm your loan repayment from the receipt you uploaded.",
        rows: [
          ["Amount submitted", String(data.amountPaid ?? "")],
          ["What our reviewer said", String(data.note ?? "")],
        ],
        cta: { label: "Open my repayment page", href: data.link ?? url("/account/repay-loan") },
        footnote:
          "Do not make a second transfer until you have spoken to us. If the money already left your account, start a new payment session and upload the same receipt there so it can be matched.",
      };

    default:
      return {
        subject: data.subject ?? "Ibom Vendors Hub",
        heading: data.subject ?? "Ibom Vendors Hub",
        intro: data.message ?? "You have a new notification from Ibom Vendors Hub.",
        cta: { label: "Open platform", href: site },
      };
  }
}

function layout(content: RenderedEmail) {
  const rows = content.rows?.length
    ? `<table role="presentation" width="100%" style="border-collapse:collapse;margin:16px 0;font-size:14px">
        ${content.rows
          .map(
            ([label, value]) => `<tr>
              <td style="padding:8px 12px;background:${BRAND.surface};color:${BRAND.muted};border-bottom:1px solid #e2e8f0;width:42%">${esc(label)}</td>
              <td style="padding:8px 12px;background:${BRAND.surface};color:${BRAND.ink};border-bottom:1px solid #e2e8f0">${esc(value)}</td>
            </tr>`,
          )
          .join("")}
      </table>`
    : "";

  // A verification code is read off a phone and retyped on a laptop, so it gets
  // its own high-contrast block rather than hiding in a table cell.
  const code = content.code
    ? `<div style="margin:22px 0;padding:18px 12px;background:${BRAND.surface};border:1px dashed #cbd5e1;border-radius:12px;text-align:center">
          <p style="margin:0 0 8px;color:${BRAND.muted};font-size:12px;letter-spacing:.06em;text-transform:uppercase">Your verification code</p>
          <p style="margin:0;color:${BRAND.ink};font-size:34px;line-height:1.1;font-weight:700;letter-spacing:.28em;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace">${esc(content.code)}</p>
        </div>`
    : "";

  const cta = content.cta
    ? `<a href="${esc(content.cta.href)}" style="display:inline-block;margin-top:20px;background:${BRAND.teal};color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;font-size:14px">${esc(content.cta.label)}</a>`
    : "";

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(content.subject)}</title></head>
<body style="margin:0;padding:0;background:#eef2f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
  <table role="presentation" width="100%" style="background:#eef2f6;padding:28px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width:600px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 8px 30px rgba(15,23,42,.08)">
        <tr><td style="background:#ffffff;padding:18px 28px;border-bottom:1px solid #e2e8f0">
          <img src="${esc(`${url("/brand/ibom-vendors-hub-logo.png")}`)}" alt="Ibom Vendors Hub" height="38" style="display:block;height:38px;width:auto;max-width:100%" />
        </td></tr>
        <tr><td style="padding:32px 28px">
          <h1 style="margin:0 0 12px;font-size:22px;line-height:1.25;color:${BRAND.ink}">${esc(content.heading)}</h1>
          <p style="margin:0;color:#334155;font-size:15px;line-height:1.65">${esc(content.intro)}</p>
          ${code}
          ${rows}
          ${cta}
          ${content.footnote ? `<p style="margin:22px 0 0;color:${BRAND.muted};font-size:12px;line-height:1.6">${esc(content.footnote)}</p>` : ""}
        </td></tr>
        <tr><td style="padding:18px 28px;background:${BRAND.surface};color:${BRAND.muted};font-size:11px;line-height:1.6">
          Ibom Vendors Hub — the multi-vendor marketplace for Akwa Ibom businesses.<br>
          This is an automated message. Reply to ${esc(url("/contact"))} for help.
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;

  const text = [
    content.heading,
    "",
    content.intro,
    content.code ? `\nYour verification code: ${content.code}` : "",
    ...(content.rows ?? []).map(([label, value]) => `${label}: ${value}`),
    content.cta ? `\n${content.cta.label}: ${content.cta.href}` : "",
    content.footnote ? `\n${content.footnote}` : "",
    "\n— Ibom Vendors Hub",
  ]
    .filter(Boolean)
    .join("\n");

  return { html, text };
}

/** Aggregate network errors can have an empty message; retain useful safe diagnostics. */
function smtpErrorMessage(error: unknown): string {
  const e = error as { message?: string; code?: string; command?: string; responseCode?: number } | null;
  return [e?.message?.trim() || "SMTP connection or delivery failed", e?.code, e?.command, e?.responseCode]
    .filter(Boolean).join(" · ").slice(0, 500);
}

/** Reused across sends so serverless invocations do not re-handshake TLS per message. */
let smtpTransporter: Transporter | null = null;
let smtpTransporterKey = "";

function getSmtpTransporter(provider: Extract<MailProvider, { kind: "smtp" }>) {
  const key = `${provider.host}:${provider.port}:${provider.user}`;
  if (smtpTransporter && smtpTransporterKey === key) return smtpTransporter;
  smtpTransporter = nodemailer.createTransport({
    host: provider.host,
    port: provider.port,
    secure: provider.secure,
    requireTLS: !provider.secure,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    auth: { user: provider.user, pass: provider.pass },
  });
  smtpTransporterKey = key;
  return smtpTransporter;
}

/** Delivers one message through the configured provider. Throws with a provider-safe message on failure. */
async function deliver(
  provider: MailProvider,
  message: { from: string; to: string; subject: string; html: string; text: string },
): Promise<string | null> {
  if (provider.kind === "smtp") {
    const info = await getSmtpTransporter(provider).sendMail({
      from: message.from,
      to: message.to,
      subject: message.subject,
      html: message.html,
      text: message.text,
    });
    if (!info.accepted?.length || info.rejected?.length) {
      throw new Error("Mail server did not accept the recipient");
    }
    return info.messageId ?? null;
  }
  throw new Error("No email provider configured");
}

export interface SendEmailInput {
  to: string;
  template: string;
  data?: EmailData;
  dedupeKey?: string;
  storeId?: string | null;
}

export async function sendEmail(input: SendEmailInput) {
  const settings = await getSettings();
  const provider = mailProvider(settings);
  const content = template(input.template, input.data ?? {});
  const { html, text } = layout(content);
  const from = emailFrom(settings);

  let logId: string | null = null;
  try {
    const inserted = await systemDb.maybeOne<{ id: string }>(
      `insert into email_logs (to_email, template, subject, html, text, status, provider, payload, dedupe_key)
       values ($1,$2,$3,$4,$5,'queued',$6,$7::jsonb,$8)
       on conflict (dedupe_key) do nothing
       returning id`,
      [
        input.to.toLowerCase(),
        input.template,
        content.subject,
        html,
        text,
        provider.kind === "none" ? "log" : provider.kind,
        JSON.stringify(input.data ?? {}),
        input.dedupeKey ?? null,
      ],
    );
    if (!inserted) {
      return { skipped: true as const, reason: "duplicate", subject: content.subject };
    }
    logId = inserted.id;
  } catch (error) {
    console.error("email log failed", error);
    return { skipped: true as const, reason: "log-failed", subject: content.subject };
  }

  if (provider.kind === "none") {
    // Development / unconfigured provider: the email is stored and visible in
    // Admin → Emails (and mirrored to the server log).
    await systemDb.execute(
      `update email_logs set status = 'skipped', error = 'No email provider configured' where id = $1`,
      [logId],
    );
    console.info(`[email:log] ${content.subject} → ${input.to}`);
    return { skipped: true as const, reason: "no-provider", subject: content.subject, id: logId };
  }

  try {
    const messageId = await deliver(provider, { from, to: input.to, subject: content.subject, html, text });
    await systemDb.execute(
      `update email_logs set status = 'sent', sent_at = now(), provider_message_id = $2, attempts = attempts + 1 where id = $1`,
      [logId, messageId],
    );
    return { skipped: false as const, id: logId, subject: content.subject };
  } catch (error) {
    const message = smtpErrorMessage(error);
    await systemDb.execute(
      `update email_logs set status = 'failed', error = $2, attempts = attempts + 1 where id = $1`,
      [logId, message.slice(0, 500)],
    );
    console.error("email send failed", message);
    return { skipped: false as const, id: logId, error: message, subject: content.subject };
  }
}

/** Retry failed/skipped emails — invoked by the scheduled job. */
export async function retryFailedEmails(limit = 20) {
  const settings = await getSettings();
  const provider = mailProvider(settings);
  if (provider.kind === "none") return { retried: 0, sent: 0 };
  const rows = await systemDb.query<{ id: string; to_email: string; subject: string; html: string | null; text: string | null; attempts: number }>(
    `select id, to_email, subject, html, text, attempts from email_logs
      where status = 'failed' and attempts < 3 order by created_at limit $1`,
    [limit],
  );
  const from = emailFrom(settings);
  let sent = 0;
  for (const row of rows) {
    try {
      await deliver(provider, {
        from,
        to: row.to_email,
        subject: row.subject,
        html: row.html ?? "<p></p>",
        text: row.text ?? "",
      });
      await systemDb.execute(
        `update email_logs set status='sent', sent_at=now(), attempts=attempts+1, error=null where id=$1`,
        [row.id],
      );
      sent += 1;
    } catch (error) {
      await systemDb.execute(
        `update email_logs set attempts = attempts + 1, error = $2 where id = $1`,
        [row.id, smtpErrorMessage(error).slice(0, 500)],
      );
    }
  }
  return { retried: rows.length, sent };
}

/* -------------------------------------------------------------------------- */
/* Paystack webhook signature verification                                    */
/* -------------------------------------------------------------------------- */
export function verifySignature(rawBody: string, signature: string | null, secret: string) {
  if (!signature || !secret) return false;
  const expected = createHmac("sha512", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signature);
  return a.length === b.length && timingSafeEqual(a, b);
}
