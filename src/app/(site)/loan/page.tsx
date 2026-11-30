import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Calculator, CheckCircle2, ClipboardCheck, ShieldCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { publicMetadata, siteUrl } from "@/lib/seo";
import { LoanApplicationForm } from "./loan-form";

export const dynamic = "force-dynamic";

export const metadata: Metadata = publicMetadata({
  title: "Take a Loan · Ibom Vendors Hub",
  description:
    "Apply for business funding with MONEY STEWARD on Ibom Vendors Hub. Learn how 10% monthly reducing-balance interest, Pure Loans, Financial Leases and physical assessment work.",
  url: siteUrl("/loan"),
});

export default async function LoanApplicationPage() {
  const user = await getCurrentUser();
  return (
    <>
      <LoanApplicationForm
        isSignedIn={Boolean(user)}
        defaultFullName={user?.fullName ?? ""}
      />
      <section className="container-page max-w-5xl mx-auto pb-12">
        <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm space-y-5 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
              <ShieldCheck className="size-3.5" /> Money Steward · Business Financing Guide
            </span>
            <Link
              href="/guides/msme-business-loan-readiness-akwa-ibom"
              className="inline-flex items-center gap-1 text-xs font-semibold text-brand-800 hover:underline"
            >
              <BookOpen className="size-3.5" /> Read full loan readiness guide →
            </Link>
          </div>

          <h2 className="font-display text-2xl text-ink-900">
            How our business loans &amp; reducing-balance schedules work
          </h2>
          <p className="text-sm leading-7 text-ink-600">
            Whether you need working capital to restock fast-moving goods (Pure Loan) or funding to acquire business equipment such as generators, ovens, freezers, or industrial sewing machines (Financial Lease), every application is reviewed personally by an assigned Akwa Ibom loan officer before approval.
          </p>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl bg-ink-50 p-5">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-800">
                <Calculator className="size-4 text-brand-700" /> Worked reducing-balance example
              </p>
              <p className="mt-2 text-xs leading-6 text-ink-600">
                On an approved <strong>₦100,000</strong> loan over <strong>4 months</strong> (₦25,000 principal per month + 10% monthly interest on the unpaid balance):
              </p>
              <ul className="mt-2 space-y-1 text-xs text-ink-700">
                <li>• Month 1: ₦25,000 principal + ₦10,000 interest = ₦35,000</li>
                <li>• Month 2: ₦25,000 principal + ₦7,500 interest = ₦32,500</li>
                <li>• Month 3: ₦25,000 principal + ₦5,000 interest = ₦30,000</li>
                <li>• Month 4: ₦25,000 principal + ₦2,500 interest = ₦27,500</li>
              </ul>
            </div>
            <div className="rounded-2xl bg-ink-50 p-5">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-ink-800">
                <ClipboardCheck className="size-4 text-brand-700" /> Physical assessment checklist
              </p>
              <ul className="mt-2 space-y-2 text-xs leading-5 text-ink-600">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
                  Active business shop or operating address matching your submitted description.
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
                  Valid identification and clear passport photographs for applicant and both guarantors (sureties).
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-brand-700" />
                  Both sureties verified in person or by phone and familiar with your business activity.
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
