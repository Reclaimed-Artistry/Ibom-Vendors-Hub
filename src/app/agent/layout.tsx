import { NO_INDEX } from "@/lib/seo";
import type { Metadata } from "next";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { getLoanAgentByEmail } from "@/lib/loan-agents";
import { redirect } from "next/navigation";
import { DashboardNav, LogoutButton, MobileNav, type DashboardNavItem } from "@/components/dashboard-nav";
import { Logo } from "@/components/logo";
import { ShieldCheck, ExternalLink } from "lucide-react";
import { appUrl } from "@/lib/domains";

export const metadata: Metadata = { title: "Loan Officer · Ibom Vendors Hub", robots: NO_INDEX };

export default async function AgentLayout({ children }: { children: React.ReactNode }) {
  // Authentication only — the LOAN_AGENTS registry is the real gate below.
  const user = await requireUser();

  // Only registered loan agents can access the agent dashboard.
  if (!getLoanAgentByEmail(user.email)) {
    redirect("/forbidden");
  }

  const agent = getLoanAgentByEmail(user.email);
  const pendingRow = await systemDb.maybeOne<{ pending: number }>(
    `select count(*)::int as pending
       from loan_applications
      where lower(agent_assigned) = lower($1)
        and assessment_status = 'pending'`,
    [user.email],
  );

  /**
   * Bank-transfer receipts this officer has to confirm. Scoped by the loan's own
   * `agent_assigned` so the badge can never count someone else's repayments.
   */
  const repaymentRow = await systemDb.maybeOne<{ awaiting: number }>(
    `select count(*)::int as awaiting
       from loan_repayments r
       join loan_applications l on l.id = r.loan_application_id
      where r.method = 'bank_transfer' and r.status = 'awaiting_approval'
        and lower(coalesce(l.agent_assigned, '')) = lower($1)`,
    [user.email],
  );

  const nav: DashboardNavItem[] = [
    { href: "/agent/loans", label: "My Loans", icon: "audit" },
    {
      href: "/agent/loan-assessments",
      label: "Assessments",
      icon: "audit",
      badge: pendingRow?.pending || undefined,
    },
    {
      href: "/agent/loan-repayments",
      label: "Repayment Receipts",
      icon: "audit",
      badge: repaymentRow?.awaiting || undefined,
    },
    { href: "/agent/agents", label: "All Agents", icon: "customers" },
  ];

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-ink-50">
      <div className="mx-auto flex max-w-[1500px] gap-6 px-4 py-5 lg:px-8">
        <aside className="hidden w-64 shrink-0 lg:block">
          <div className="sticky top-5 space-y-4">
            <div className="card-pad">
              <Logo height={30} />
              <p className="mt-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
                <ShieldCheck className="size-3.5" /> Loan Officer
              </p>
              <p className="mt-1 truncate text-xs text-ink-500">{user.email}</p>
              {agent?.phone && (
                <p className="mt-0.5 text-xs text-ink-500">{agent.phone}</p>
              )}
              <Link href={appUrl()} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
                Public site <ExternalLink className="size-3" />
              </Link>
            </div>
            <div className="rounded-2xl border border-ink-100 bg-white p-2 shadow-sm">
              <DashboardNav items={nav} />
              <div className="mt-1 border-t border-ink-100 pt-1"><LogoutButton /></div>
            </div>
          </div>
        </aside>

        <div className="min-w-0 flex-1">
          <header className="relative mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink-100 bg-white px-4 py-3 shadow-sm">
            <div className="flex min-w-0 items-center gap-3">
              <MobileNav items={nav} title="Loan Officer" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-900">Loan Officer</p>
                <p className="truncate text-xs text-ink-500">{user.fullName} · {user.email}</p>
              </div>
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="pb-12">{children}</main>
        </div>
      </div>
    </div>
  );
}
