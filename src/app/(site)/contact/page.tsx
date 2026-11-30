import Link from "next/link";
import { ContactForm } from "@/components/contact-form";
import { Card } from "@/components/ui";
import { getSettings } from "@/lib/settings";
import { getCurrentUser } from "@/lib/auth";
import { normalisePhone } from "@/lib/utils";

import { publicMetadata, siteUrl } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "Contact Support · Ibom Vendors Hub",
  description: "Contact the Ibom Vendors Hub team for help with your storefront, orders, bookings, loans or account. Local support for Akwa Ibom vendors and customers.",
  url: siteUrl("/contact"),
});

export default async function ContactPage() {
  const [settings, user] = await Promise.all([getSettings(), getCurrentUser()]);
  return (
    <div className="container-page max-w-5xl py-12">
      <div className="grid gap-8 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <h1 className="font-display text-3xl text-ink-900">Talk to us</h1>
          <p className="mt-2 text-sm leading-7 text-ink-500">
            Questions about a storefront, an order, merchant verification, or your loan application? Send a message and
            the {settings.platform_name} team in Akwa Ibom will reply within one business day.
          </p>
          <div className="mt-6 space-y-3 text-sm text-ink-600">
            <p>
              <span className="font-semibold text-ink-900">Email:</span>{" "}
              <a className="hover:text-brand-800" href={`mailto:${settings.support_email}`}>{settings.support_email}</a>
            </p>
            <p>
              <span className="font-semibold text-ink-900">Phone:</span>{" "}
              <a className="hover:text-brand-800" href={`tel:${normalisePhone(settings.support_phone)}`}>{settings.support_phone}</a>
            </p>
            <p><span className="font-semibold text-ink-900">Hours:</span> Monday – Saturday, 8:00 – 18:00 WAT</p>
            <p><span className="font-semibold text-ink-900">Service Region:</span> Uyo &amp; all 31 LGAs, Akwa Ibom State, Nigeria</p>
          </div>
          <div className="mt-6 space-y-3">
            <div className="rounded-xl border border-ink-100 bg-white p-4 text-sm text-ink-500">
              <p className="font-semibold text-ink-800">Reporting a problem with an order?</p>
              <p className="mt-1">
                Include your order reference (e.g. <span className="font-mono text-xs">IVH-...</span>) and never share your
                secret 6-digit Delivery PIN until the order is physically delivered.{" "}
                <Link href="/track" className="font-semibold text-brand-800 underline">Track your order →</Link>
              </p>
            </div>
            <div className="rounded-xl border border-ink-100 bg-white p-4 text-sm text-ink-500">
              <p className="font-semibold text-ink-800">Vendor verification or policy questions</p>
              <p className="mt-1">
                Storefront applications are reviewed within 48 hours. See our{" "}
                <Link href="/guides/start-your-online-storefront-akwa-ibom" className="font-semibold text-brand-800 underline">
                  merchant onboarding guide
                </Link>
                ,{" "}
                <Link href="/terms" className="font-semibold text-brand-800 underline">Terms of Service</Link>, and{" "}
                <Link href="/privacy" className="font-semibold text-brand-800 underline">Privacy Policy</Link>.
              </p>
            </div>
          </div>
        </div>
        <Card className="card-pad">
          <ContactForm defaultEmail={user?.email} defaultName={user?.fullName} />
        </Card>
      </div>
    </div>
  );
}
