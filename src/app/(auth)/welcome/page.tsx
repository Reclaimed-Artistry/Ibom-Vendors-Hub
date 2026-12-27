import Link from "next/link";
import { ArrowRight, BadgeCheck, MailCheck, Store } from "lucide-react";
import { ButtonLink, Card } from "@/components/ui";
import { getLoanAgentByEmail } from "@/lib/loan-agents";
import { requireUser } from "@/lib/auth";
import { safeAuthNext } from "@/lib/auth-navigation";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Welcome to Ibom Vendors Hub" };

/**
 * Reached only after a correct one-time code, so this page is the moment the
 * address stops being a claim and becomes a confirmed one. It says so plainly,
 * then hands the person to the dashboard they were actually heading for.
 */
export default async function WelcomePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const settings = await getSettings();

  const isLoanOfficer = user.role !== "super_admin" && Boolean(getLoanAgentByEmail(user.email));
  const home =
    user.role === "vendor"
      ? "/vendor"
      : user.role === "customer"
        ? "/account"
        : isLoanOfficer
          ? "/agent/loans"
          : "/admin";
  const destination = safeAuthNext(params.next ?? "") ?? null;
  // `welcome=1` is what raises the banner on the dashboard, so the greeting
  // follows them through rather than ending on this page.
  const continueHref = destination ?? `${home}?welcome=1`;

  return (
    <div>
      <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
        <MailCheck className="size-3.5" /> Email confirmed
      </div>

      <h1 className="mt-3 text-3xl font-bold tracking-tight text-ink-900">
        Welcome to {settings.platform_name}
      </h1>
      <p className="mt-2 text-sm leading-6 text-ink-600">
        That code proved {user.email} is really yours{user.fullName ? `, ${user.fullName.split(" ")[0]}` : ""}. Your
        account is active, and order updates, receipts and verification messages will now reach you there.
      </p>

      <div className="mt-6">
        <ButtonLink href={continueHref} className="w-full justify-center">
          Continue to my account <ArrowRight className="size-4" />
        </ButtonLink>
      </div>

      <Card className="mt-6">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-900">
          <BadgeCheck className="size-4 text-brand-700" /> What happens next
        </h2>
        <ul className="mt-3 space-y-2.5 text-sm leading-6 text-ink-600">
          <li>Browse verified Akwa Ibom businesses and track every order from your dashboard.</li>
          <li>
            Want to sell? Opening a storefront is absolutely free —{" "}
            <Link href="/register" className="font-semibold text-brand-800 underline">
              create your storefront
            </Link>{" "}
            and an admin will review it.
          </li>
          <li>
            Need a hand? Reply to any of our emails or write to{" "}
            <a href="mailto:support@ibomvendorshub.com" className="font-semibold text-brand-800 underline">
              support@ibomvendorshub.com
            </a>
            .
          </li>
        </ul>
      </Card>

      <p className="mt-6 flex items-center gap-2 text-xs text-ink-500">
        <Store className="size-3.5" /> Registering and owning a store on {settings.platform_name} is absolutely free.
      </p>
    </div>
  );
}
