import type { Metadata } from "next";
import { requireAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { Card, CardHeader, PageHeader } from "@/components/ui";
import { PlatformSettingsForm } from "@/components/admin-forms";

export const metadata: Metadata = { title: "Platform settings · Admin" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const settings = await getSettings();

  return (
    <div className="space-y-4">
      <PageHeader title="Platform settings" description="Branding, payments, commissions and platform-wide feature switches." />

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Configuration" description="Service keys are stored server-side and never exposed to the browser." />
          <div className="card-pad">
            <PlatformSettingsForm
              values={{
                platformName: settings.platform_name,
                tagline: settings.tagline,
                supportEmail: settings.support_email,
                supportPhone: settings.support_phone,
                mainDomain: settings.main_domain,
                commissionRate: Number(settings.commission_rate),
                trialDays: settings.default_trial_days,
                graceDays: settings.grace_period_days,
                requireApproval: settings.require_vendor_approval,
                paymentsEnabled: settings.payments_enabled,
                sandboxPayments: settings.sandbox_payments,
                maintenanceMode: settings.maintenance_mode,
                emailFrom: settings.email_from ?? "",
                loanAdvanceReminderDays: settings.loan_advance_reminder_days.join(", "),
                loanOverdueReminderDays: settings.loan_overdue_reminder_days.join(", "),
                loanRemindersEnabled: settings.loan_reminders_enabled,
                loanRepaymentBankName: settings.loan_repayment_bank_name,
                loanRepaymentAccountName: settings.loan_repayment_account_name,
                loanRepaymentAccountNumber: settings.loan_repayment_account_number,
                // Business details render as empty, never as a guessed value:
                // the footer publishes only what an administrator has confirmed.
                registeredBusinessName: settings.registered_business_name ?? "",
                registrationNumber: settings.registration_number ?? "",
                registeredAddress: settings.registered_address ?? "",
                taxIdentificationNumber: settings.tax_identification_number ?? "",
                lendingLicenceNumber: settings.lending_licence_number ?? "",
                lendingLicenceAuthority: settings.lending_licence_authority ?? "",
                fccpcRegistrationNumber: settings.fccpc_registration_number ?? "",
                dataProtectionOfficer: settings.data_protection_officer ?? "",
                // The resolved documents, which are the built-in defaults until
                // someone saves a copy of their own at least 800 characters long.
                termsMarkdown: settings.terms_markdown,
                privacyMarkdown: settings.privacy_markdown,
                cookiePolicyMarkdown: settings.cookie_policy_markdown,
                refundPolicyMarkdown: settings.refund_policy_markdown,
              }}
            />
          </div>
        </Card>


        <div className="space-y-4">
          <Card className="card-pad space-y-2">
            <p className="text-sm font-semibold text-ink-900">Scheduled jobs</p>
            <p className="text-sm text-ink-500">A daily Vercel cron calls <span className="font-mono text-xs">/api/cron/subscriptions</span> at 06:00 UTC to send subscription expiry reminders, mark lapsed stores offline, send loan instalment reminders, retry failed mail and retain all data.</p>
            <p className="text-sm text-ink-500">
              Loan instalment reminders run in the same invocation, so a reminder that fails to send
              is retried immediately afterwards rather than waiting a day. Each run is recorded in{" "}
              <span className="font-mono text-xs">scheduled_job_runs</span> as{" "}
              <span className="font-mono text-xs">loan-repayment-reminders</span>.
            </p>
            <p className="text-xs text-ink-500">
              Administrators can also run the loan reminder check on demand from{" "}
              <span className="font-mono text-xs">/admin/loans</span>. Running it twice in one day
              sends nothing extra.
            </p>
            <p className="text-xs text-ink-400">Requires the <span className="font-mono">CRON_SECRET</span> environment variable.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
