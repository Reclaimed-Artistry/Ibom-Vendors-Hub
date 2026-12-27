import { formatDate, formatMoney } from "@/lib/utils";
import Image from "next/image";

export interface LoanSuretyFields {
  title: string;
  full_name: string;
  family: string;
  native_of: string | null;
  lga: string;
  state: string;
  address: string;
  phone_1: string | null;
  phone_2: string | null;
  id_number: string;
  sex: string;
  date_of_birth: string | null;
  vehicle_reg_no: string | null;
  occupation: string;
  religion: string | null;
  worship_with: string | null;
  post_position: string | null;
  church_address: string | null;
  passport_url: string | null;
}

export interface FullLoanApplicationDetails {
  id: string;
  full_name: string;
  email: string | null;
  phone_1: string | null;
  phone_2: string | null;
  native_of: string | null;
  lga: string;
  state: string;
  residential_address: string;
  id_number: string;
  sex: string;
  date_of_birth: string | null;
  vehicle_reg_no: string | null;
  occupation: string;
  religion: string | null;
  worship_with: string | null;
  post_position: string | null;
  church_address: string | null;
  applicant_passport_url: string | null;
  loan_amount_figures: number;
  loan_amount_words: string;
  interest_rate_monthly: number;
  loan_type: string;
  duration_months: number;
  monthly_interest_amount: number;
  total_interest: number;
  total_repayable: number;
  repayment_frequency: string;
  date_received: string | null;
  creditor_name: string;
  agent_assigned: string | null;
  agent_name: string | null;
  status: string;
  assessment_status: string;
  terms_accepted?: boolean | null;
  terms_accepted_at?: string | null;
  // Surety 1
  surety1_title: string;
  surety1_full_name: string;
  surety1_family: string;
  surety1_native_of: string | null;
  surety1_lga: string;
  surety1_state: string;
  surety1_address: string;
  surety1_phone_1: string | null;
  surety1_phone_2: string | null;
  surety1_id_number: string;
  surety1_sex: string;
  surety1_date_of_birth: string | null;
  surety1_vehicle_reg_no: string | null;
  surety1_occupation: string;
  surety1_religion: string | null;
  surety1_worship_with: string | null;
  surety1_post_position: string | null;
  surety1_church_address: string | null;
  surety1_passport_url: string | null;
  // Surety 2
  surety2_title: string;
  surety2_full_name: string;
  surety2_family: string;
  surety2_native_of: string | null;
  surety2_lga: string;
  surety2_state: string;
  surety2_address: string;
  surety2_phone_1: string | null;
  surety2_phone_2: string | null;
  surety2_id_number: string;
  surety2_sex: string;
  surety2_date_of_birth: string | null;
  surety2_vehicle_reg_no: string | null;
  surety2_occupation: string;
  surety2_religion: string | null;
  surety2_worship_with: string | null;
  surety2_post_position: string | null;
  surety2_church_address: string | null;
  surety2_passport_url: string | null;
  // Disbursement bank account
  account_name: string | null;
  account_number: string | null;
  bank_name: string | null;
  // Assessment verification flags
  proof_of_residence_verified?: boolean | null;
  proof_of_business_ownership_verified?: boolean | null;
  collateral_verified?: boolean | null;
  collateral_type?: string | null;
  collateral_value?: string | null;
  applicant_identity_verified?: boolean | null;
  surety_contacts_verified?: boolean | null;
  business_premises_visited?: boolean | null;
  physical_visit_date?: string | null;
  created_at: string;
}

function DetailTile({
  label,
  value,
  tel,
  mailto,
}: {
  label: string;
  value: string | null | undefined;
  tel?: boolean;
  mailto?: boolean;
}) {
  const display = value && value.trim() ? value.trim() : "—";
  return (
    <div className="min-w-0 rounded-lg bg-ink-50 p-3">
      <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">
        {label}
      </p>
      {display !== "—" && tel ? (
        <a
          href={`tel:${display.replace(/\s+/g, "")}`}
          className="text-sm font-medium text-brand-700 hover:underline break-words"
        >
          {display}
        </a>
      ) : display !== "—" && mailto ? (
        <a
          href={`mailto:${display}`}
          className="text-sm font-medium text-brand-700 hover:underline break-words"
        >
          {display}
        </a>
      ) : (
        <p className="text-sm font-medium text-ink-900 break-words">
          {display}
        </p>
      )}
    </div>
  );
}

function formatDob(value: string | null | undefined): string {
  if (!value) return "—";
  const text = String(value).trim();
  if (!text) return "—";
  return formatDate(text);
}

function SuretyCard({
  heading,
  subtitle,
  surety,
  altLabel,
}: {
  heading: string;
  subtitle: string;
  surety: LoanSuretyFields;
  altLabel: string;
}) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-brand-800">
            {heading}
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">{subtitle}</p>
        </div>
        {surety.passport_url ? (
          <a
            href={surety.passport_url}
            target="_blank"
            rel="noopener noreferrer"
            className="group shrink-0 text-center"
            title={`Open ${altLabel} full photo`}
          >
            <Image
              src={surety.passport_url}
              alt={altLabel}
              width={96}
              height={96}
              className="h-24 w-24 rounded-lg border border-ink-200 object-cover transition-opacity group-hover:opacity-90"
            />
            <span className="mt-1 block text-[11px] font-medium text-brand-700 group-hover:underline">
              View photo ↗
            </span>
          </a>
        ) : (
          <span className="rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-xs text-ink-500">
            No passport uploaded
          </span>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DetailTile label="Title" value={surety.title} />
        <DetailTile label="Full Name" value={surety.full_name} />
        <DetailTile label="Family Name" value={surety.family} />
        <DetailTile label="Native of (Town)" value={surety.native_of || "—"} />
        <DetailTile label="L.G.A." value={surety.lga} />
        <DetailTile label="State" value={surety.state} />
        <DetailTile label="Residential Address" value={surety.address} />
        <DetailTile label="Phone Number (1)" value={surety.phone_1} tel />
        <DetailTile label="Phone Number (2)" value={surety.phone_2} tel />
        <DetailTile label="ID Number" value={surety.id_number} />
        <DetailTile label="Sex" value={surety.sex} />
        <DetailTile label="Date of Birth" value={formatDob(surety.date_of_birth)} />
        <DetailTile label="Vehicle Registration No." value={surety.vehicle_reg_no} />
        <DetailTile label="Occupation / Post" value={surety.occupation} />
        <DetailTile label="Religion" value={surety.religion || "—"} />
        <DetailTile label="Worship With" value={surety.worship_with || "—"} />
        <DetailTile label="Post / Position" value={surety.post_position || "—"} />
        <DetailTile label="Church Address" value={surety.church_address || "—"} />
      </div>
    </div>
  );
}

export function LoanApplicantDetailsCard({
  app,
}: {
  app: FullLoanApplicationDetails;
}) {
  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-brand-800">
            Applicant details (submitted form)
          </h2>
          <p className="mt-0.5 text-xs text-ink-500">
            Verify applicant identity, contact information, residence, and occupation.
          </p>
        </div>
        {app.applicant_passport_url ? (
          <a
            href={app.applicant_passport_url}
            target="_blank"
            rel="noopener noreferrer"
            className="group shrink-0 text-center"
            title="Open applicant passport photograph"
          >
            <Image
              src={app.applicant_passport_url}
              alt="Applicant passport"
              width={96}
              height={96}
              className="h-24 w-24 rounded-lg border border-ink-200 object-cover transition-opacity group-hover:opacity-90"
            />
            <span className="mt-1 block text-[11px] font-medium text-brand-700 group-hover:underline">
              View photo ↗
            </span>
          </a>
        ) : null}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DetailTile label="Full name" value={app.full_name} />
        <DetailTile label="Phone Number (1)" value={app.phone_1} tel />
        <DetailTile label="Phone Number (2)" value={app.phone_2} tel />
        <DetailTile label="Email" value={app.email} mailto />
        <DetailTile label="Native of (Town)" value={app.native_of || "—"} />
        <DetailTile label="L.G.A." value={app.lga} />
        <DetailTile label="State" value={app.state} />
        <DetailTile label="Residential Address" value={app.residential_address} />
        <DetailTile label="ID Number" value={app.id_number} />
        <DetailTile label="Sex" value={app.sex} />
        <DetailTile label="Date of Birth" value={formatDob(app.date_of_birth)} />
        <DetailTile label="Vehicle Registration No." value={app.vehicle_reg_no} />
        <DetailTile label="Occupation / Post" value={app.occupation} />
        <DetailTile label="Religion" value={app.religion || "—"} />
        <DetailTile label="Worship With" value={app.worship_with || "—"} />
        <DetailTile label="Post / Position" value={app.post_position || "—"} />
        <DetailTile label="Church Address" value={app.church_address || "—"} />
      </div>
    </div>
  );
}

export function LoanSuretiesCards({
  app,
}: {
  app: FullLoanApplicationDetails;
}) {
  return (
    <>
      <SuretyCard
        heading="First Surety (Guarantor)"
        subtitle="Verify Surety 1 identity, address, phone lines, occupation, and church details."
        altLabel="Surety 1 passport"
        surety={{
          title: app.surety1_title,
          full_name: app.surety1_full_name,
          family: app.surety1_family,
          native_of: app.surety1_native_of,
          lga: app.surety1_lga,
          state: app.surety1_state,
          address: app.surety1_address,
          phone_1: app.surety1_phone_1,
          phone_2: app.surety1_phone_2,
          id_number: app.surety1_id_number,
          sex: app.surety1_sex,
          date_of_birth: app.surety1_date_of_birth,
          vehicle_reg_no: app.surety1_vehicle_reg_no,
          occupation: app.surety1_occupation,
          religion: app.surety1_religion,
          worship_with: app.surety1_worship_with,
          post_position: app.surety1_post_position,
          church_address: app.surety1_church_address,
          passport_url: app.surety1_passport_url,
        }}
      />

      <SuretyCard
        heading="Second Surety (Guarantor)"
        subtitle="Verify Surety 2 identity, address, phone lines, occupation, and church details."
        altLabel="Surety 2 passport"
        surety={{
          title: app.surety2_title,
          full_name: app.surety2_full_name,
          family: app.surety2_family,
          native_of: app.surety2_native_of,
          lga: app.surety2_lga,
          state: app.surety2_state,
          address: app.surety2_address,
          phone_1: app.surety2_phone_1,
          phone_2: app.surety2_phone_2,
          id_number: app.surety2_id_number,
          sex: app.surety2_sex,
          date_of_birth: app.surety2_date_of_birth,
          vehicle_reg_no: app.surety2_vehicle_reg_no,
          occupation: app.surety2_occupation,
          religion: app.surety2_religion,
          worship_with: app.surety2_worship_with,
          post_position: app.surety2_post_position,
          church_address: app.surety2_church_address,
          passport_url: app.surety2_passport_url,
        }}
      />
    </>
  );
}

export function LoanBankAndTermsCards({
  app,
}: {
  app: FullLoanApplicationDetails;
}) {
  return (
    <>
      <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-800">
          Bank Account Details (for disbursement)
        </h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <DetailTile label="Bank Name" value={app.bank_name} />
          <DetailTile label="Account Name" value={app.account_name} />
          <DetailTile label="Account Number" value={app.account_number} />
        </div>
      </div>

      <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
        <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-800">
          Applied Loan Summary
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <DetailTile label="Applied Amount (Figures)" value={formatMoney(app.loan_amount_figures)} />
          <DetailTile label="Applied Amount (Words)" value={app.loan_amount_words} />
          <DetailTile label="Loan Type" value={app.loan_type.replace(/_/g, " ")} />
          <DetailTile
            label="Duration"
            value={`${app.duration_months} month${app.duration_months === 1 ? "" : "s"}`}
          />
          <DetailTile label="Interest Rate (per month)" value={`${app.interest_rate_monthly}%`} />
          <DetailTile label="Monthly Interest Amount" value={formatMoney(app.monthly_interest_amount)} />
          <DetailTile label="Total Interest" value={formatMoney(app.total_interest)} />
          <DetailTile label="Total Repayable (Requested)" value={formatMoney(app.total_repayable)} />
          <DetailTile label="Repayment Frequency" value={app.repayment_frequency} />
          <DetailTile label="Date Received" value={formatDob(app.date_received)} />
          <DetailTile label="Creditor / Lender" value={app.creditor_name} />
          <DetailTile label="Assigned Agent" value={app.agent_name} />
        </div>
      </div>
    </>
  );
}

export function LoanVerificationSummaryCard({
  app,
}: {
  app: FullLoanApplicationDetails;
}) {
  const checks = [
    ["Proof of residence verified", app.proof_of_residence_verified],
    ["Business ownership verified", app.proof_of_business_ownership_verified],
    ["Applicant identity verified", app.applicant_identity_verified],
    ["Surety contacts verified", app.surety_contacts_verified],
    ["Business premises visited", app.business_premises_visited],
    ["Collateral inspected", app.collateral_verified],
  ] as const;

  return (
    <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
      <h2 className="mb-4 text-sm font-semibold uppercase tracking-wider text-brand-800">
        Physical assessment verification summary
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {checks.map(([label, checked]) => (
          <div
            key={label}
            className={`rounded-lg border p-3 ${
              checked
                ? "border-brand-200 bg-brand-50/50"
                : "border-ink-200 bg-ink-50"
            }`}
          >
            <p className="mb-1 text-xs uppercase tracking-wider text-ink-400">
              {label}
            </p>
            <p
              className={`text-sm font-semibold ${
                checked ? "text-brand-800" : "text-ink-600"
              }`}
            >
              {checked ? "Verified" : "Not marked"}
            </p>
          </div>
        ))}
        <DetailTile label="Physical visit date" value={formatDob(app.physical_visit_date)} />
        <DetailTile label="Collateral type" value={app.collateral_type} />
        <DetailTile label="Collateral estimated value" value={app.collateral_value} />
      </div>
    </div>
  );
}
