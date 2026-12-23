import { BUSINESS_CATEGORY_NAMES_SQL } from "@/lib/business-categories";
import type { Metadata } from "next";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Building2, CalendarClock, CreditCard, FileText, Flag, ShoppingBag, Users, Wallet } from "lucide-react";
import { requireAdmin } from "@/lib/auth";
import { systemDb } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { formatMoney, formatDate, timeAgo } from "@/lib/utils";
import { Badge, Card, CardHeader, EmptyState, PageHeader, StatCard } from "@/components/ui";
import { ReviewCountdown } from "@/components/review-countdown";
import { LoanRepaymentCountdown } from "@/components/loan-repayment-countdown";
import { loadLoanCountdowns } from "@/lib/loan-repayment-monitor";

export const metadata: Metadata = { title: "Admin overview · Ibom Vendors Hub" };

export default async function AdminOverviewPage() {
  const adminUser = await requireAdmin();
  const settings = await getSettings();

  const [stats, pendingStores, recentVendors, payments, activity, loanStats, recentLoans, loanCountdowns] = await Promise.all([
    systemDb.maybeOne<{
      stores: number;
      active: number;
      pending: number;
      suspended: number;
      expired: number;
      customers: number;
      orders: number;
      gmv: number;
      commission: number;
      mrr: number;
      open_refunds: number;
    }>(
      `select
         (select count(*)::int from stores) as stores,
         (select count(*)::int from stores where status = 'active') as active,
         (select count(*)::int from stores where status = 'pending') as pending,
         (select count(*)::int from stores where status = 'suspended') as suspended,
         (select count(*)::int from stores where status = 'expired') as expired,
         (select count(*)::int from users where role = 'customer') as customers,
         (select count(*)::int from orders) as orders,
         (select coalesce(sum(total),0)::numeric from orders where payment_status = 'paid') as gmv,
         (select coalesce(sum(platform_commission),0)::numeric from orders where payment_status = 'paid') as commission,
         (select coalesce(sum(p.amount),0)::numeric from payments p where p.scope = 'subscription' and p.status = 'success' and p.paid_at > now() - interval '30 days') as mrr,
         (select count(*)::int from refunds where status = 'requested') as open_refunds`,
    ),
    systemDb.query<{ id: string; name: string; slug: string; owner_name: string; owner_email: string; category_name: string | null; created_at: string; review_deadline_at: string | null }>(
      `select s.id, s.name, s.slug, u.full_name as owner_name, u.email as owner_email, ${BUSINESS_CATEGORY_NAMES_SQL} as category_name, s.created_at, s.review_deadline_at
         from stores s join users u on u.id = s.owner_id left join store_categories c on c.id = s.category_id
        where s.status = 'pending' order by s.created_at limit 6`,
    ),
    systemDb.query<{ id: string; name: string; slug: string; status: string; created_at: string; owner_email: string }>(
      `select s.id, s.name, s.slug, s.status, s.created_at, u.email as owner_email
         from stores s join users u on u.id = s.owner_id order by s.created_at desc limit 5`,
    ),
    systemDb.query<{ reference: string; amount: number; scope: string; status: string; created_at: string; payer_email: string }>(
      `select reference, amount, scope, status, created_at, payer_email from payments order by created_at desc limit 6`,
    ),
    systemDb.query<{ id: string; action: string; description: string | null; actor_role: string; created_at: string }>(
      `select id, action, description, actor_role, created_at from activity_logs order by created_at desc limit 8`,
    ),
    systemDb.maybeOne<{ total: number; pending_assessment: number; approved: number; disbursed: number }>(
      `select
         count(*)::int as total,
         count(*) filter (where assessment_status = 'pending')::int as pending_assessment,
         count(*) filter (where status = 'approved')::int as approved,
         count(*) filter (where status = 'disbursed')::int as disbursed
       from loan_applications`,
    ),
    systemDb.query<{
      id: string;
      full_name: string;
      loan_amount_figures: number;
      status: string;
      assessment_status: string;
      agent_assigned: string | null;
      created_at: string;
    }>(
      `select id, full_name, loan_amount_figures, status, assessment_status, agent_assigned, created_at
         from loan_applications
        order by case when assessment_status = 'pending' then 0 else 1 end, created_at desc
        limit 5`,
    ),
    // Nearest instalment due across the book, for the countdown on the loan card.
    loadLoanCountdowns(),
  ]);

  const nowMs = Date.now();
  const nextDueEntry = loanCountdowns.find((entry) => entry.next !== null) ?? null;
  const nextDueInstalment = nextDueEntry?.next ?? null;
  const overdueInstalments = loanCountdowns.reduce((sum, entry) => sum + entry.overdueCount, 0);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Platform overview"
        description={`Commission ${settings.commission_rate}% · trial ${settings.default_trial_days} days · ${settings.sandbox_payments ? "sandbox payments" : "live payments"}`}
        actions={
          adminUser.role === "super_admin" ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link href="/admin/loan-assessments" className="btn btn-secondary btn-sm">
                <FileText className="size-3.5" /> Loan assessments
                {(loanStats?.pending_assessment ?? 0) > 0 ? (
                  <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                    {loanStats?.pending_assessment}
                  </span>
                ) : null}
              </Link>
              <Link href="/admin/loans" className="btn btn-ghost btn-sm">
                Loan overview
              </Link>
            </div>
          ) : undefined
        }
      />


      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Vendors" value={stats?.stores ?? 0} hint={`${stats?.active ?? 0} active · ${stats?.pending ?? 0} pending`} icon={<Building2 className="size-4" />} />
        <StatCard label="Gross merchandise value" value={formatMoney(Number(stats?.gmv ?? 0))} hint={`${stats?.orders ?? 0} orders`} icon={<ShoppingBag className="size-4" />} />
        <StatCard label="Platform commission" value={formatMoney(Number(stats?.commission ?? 0))} hint="5% of paid orders" icon={<Wallet className="size-4" />} />
        <StatCard label="Subscription revenue" value={formatMoney(Number(stats?.mrr ?? 0))} hint="Last 30 days" icon={<CreditCard className="size-4" />} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Customers" value={stats?.customers ?? 0} hint="View customer directory" href="/admin/customers" icon={<Users className="size-4" />} />
        <StatCard label="Expired stores" value={stats?.expired ?? 0} hint="Data retained" icon={<AlertTriangle className="size-4" />} />
        <StatCard label="Suspended" value={stats?.suspended ?? 0} icon={<Flag className="size-4" />} />
        <StatCard label="Open refund requests" value={stats?.open_refunds ?? 0} icon={<CalendarClock className="size-4" />} />
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader
            title="Awaiting 48-hour document review"
            description="Review uploaded Proof of Residence, NIN & registration documents before approving or declining."
            action={<Link href="/admin/messages?status=store_approval" className="text-sm font-semibold text-brand-700 hover:underline">Open review inbox</Link>}
          />
          {pendingStores.length === 0 ? (
            <EmptyState icon={<Building2 className="size-5" />} title="Nothing waiting" description="Every application has been reviewed." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {pendingStores.map((store) => (
                <li key={store.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/admin/vendors/${store.id}`} className="font-semibold text-ink-900 hover:text-brand-700">{store.name}</Link>
                    <p className="text-xs text-ink-500">{store.owner_name} · {store.owner_email} · {timeAgo(store.created_at)}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ReviewCountdown deadlineAt={store.review_deadline_at} createdAt={store.created_at} compact />
                    <Badge tone="warning">{store.category_name ?? "Uncategorised"}</Badge>
                    <Link href={`/admin/vendors/${store.id}`} className="btn-primary btn-sm">
                      Review documents &amp; decide
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Latest payments" action={<Link href="/admin/payments" className="text-xs font-semibold text-brand-700 hover:underline">All</Link>} />
          <div className="card-pad pt-0">
            {payments.length === 0 ? (
              <p className="text-sm text-ink-500">No payments yet.</p>
            ) : (
              <ul className="space-y-2.5">
                {payments.map((payment) => (
                  <li key={payment.reference} className="flex items-start justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-mono text-xs text-ink-800">{payment.reference}</p>
                      <p className="text-xs text-ink-400">{payment.scope} · {formatDate(payment.created_at)}</p>
                    </div>
                    <Badge className="shrink-0 whitespace-nowrap" tone={payment.status === "success" ? "success" : payment.status === "failed" ? "danger" : "warning"}>{formatMoney(Number(payment.amount))}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Newest storefronts" action={<Link href="/admin/vendors" className="text-xs font-semibold text-brand-700 hover:underline">Manage vendors</Link>} />
          <ul className="divide-y divide-ink-100">
            {recentVendors.map((store) => (
              <li key={store.id} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                <div className="min-w-0 flex-1">
                  <Link href={`/admin/vendors/${store.id}`} className="block truncate font-medium text-ink-800 hover:text-brand-700">{store.name}</Link>
                  <p className="truncate text-xs text-ink-400">{store.owner_email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Badge tone={store.status === "active" ? "success" : store.status === "pending" ? "warning" : "danger"}>{store.status}</Badge>
                  <Link href={`/admin/vendors/${store.id}`} className="text-brand-700"><ArrowRight className="size-4" /></Link>
                </div>
              </li>
            ))}
          </ul>
        </Card>

        <Card>
          <CardHeader title="Recent activity" action={<Link href="/admin/audit" className="text-xs font-semibold text-brand-700 hover:underline">Audit log</Link>} />
          <ul className="divide-y divide-ink-100">
            {activity.map((entry) => (
              <li key={entry.id} className="px-5 py-2.5 text-sm">
                <p className="font-medium text-ink-800">{entry.action.replace(/\./g, " · ")}</p>
                <p className="text-xs text-ink-400">{entry.description ?? entry.actor_role} · {timeAgo(entry.created_at)}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {adminUser.role === "super_admin" ? (
        <Card>
          <CardHeader
            title="Loan assessments"
            description={`${loanStats?.pending_assessment ?? 0} pending assessment · ${loanStats?.approved ?? 0} approved · ${loanStats?.disbursed ?? 0} disbursed (${loanStats?.total ?? 0} total)`}
            action={
              <div className="flex flex-wrap items-center gap-3">
                <Link href="/admin/loans" className="text-xs font-semibold text-ink-600 hover:text-brand-700 hover:underline">
                  Loan overview
                </Link>
                <Link href="/admin/loan-assessments" className="text-sm font-semibold text-brand-700 hover:underline">
                  All assessments
                </Link>
              </div>
            }
          />
          {nextDueInstalment && nextDueEntry ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink-100 bg-gradient-to-br from-brand-50/60 via-white to-white px-5 py-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink-500">
                  <CalendarClock className="size-3.5 text-brand-600" aria-hidden="true" />
                  Next loan repayment due
                  {overdueInstalments > 0 ? (
                    <Badge tone="danger">
                      {overdueInstalments} overdue
                    </Badge>
                  ) : null}
                </p>
                <p className="mt-1 text-sm font-semibold text-ink-900">
                  <Link href="/admin/loans" className="hover:text-brand-700 hover:underline">
                    {nextDueEntry.loan.borrower_name}
                  </Link>{" "}
                  · instalment {nextDueInstalment.number} ·{" "}
                  {formatMoney(nextDueInstalment.outstanding > 0 ? nextDueInstalment.outstanding : nextDueInstalment.amount)}{" "}
                  due {formatDate(nextDueInstalment.dueDate)}
                </p>
              </div>
              <LoanRepaymentCountdown
                dueDate={nextDueInstalment.dueDate}
                nowMs={nowMs}
                variant="panel"
              />
            </div>
          ) : null}
          {recentLoans.length === 0 ? (
            <EmptyState
              icon={<FileText className="size-5" />}
              title="No loan applications yet"
              description="Submitted loan applications from the marketplace will appear here for physical assessment and disbursement."
            />
          ) : (
            <ul className="divide-y divide-ink-100">
              {recentLoans.map((loan) => (
                <li key={loan.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <Link href={`/admin/loan-assessments/${loan.id}`} className="font-semibold text-ink-900 hover:text-brand-700">
                      {loan.full_name}
                    </Link>
                    <p className="text-xs text-ink-500">
                      {formatMoney(Number(loan.loan_amount_figures))} · Officer: {loan.agent_assigned ?? "Unassigned"} · {timeAgo(loan.created_at)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={loan.assessment_status === "pending" ? "warning" : "success"}>
                      {loan.assessment_status}
                    </Badge>
                    <Badge tone={loan.status === "approved" ? "warning" : loan.status === "disbursed" || loan.status === "repaid" ? "success" : loan.status === "rejected" ? "danger" : "neutral"}>
                      {loan.status}
                    </Badge>
                    <Link
                      href={`/admin/loan-assessments/${loan.id}`}
                      className={loan.assessment_status === "pending" ? "btn-primary btn-sm" : "btn-secondary btn-sm"}
                    >
                      {loan.assessment_status === "pending" ? "Assess" : "View"}
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  );
}
