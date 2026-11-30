import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import {
  LOAN_LENDER_NAME,
  LOAN_TERMS_EFFECTIVE_DATE,
  LOAN_TERMS_SECTIONS,
} from "@/lib/loan-terms";
import { publicMetadata, siteUrl } from "@/lib/seo";

export const metadata: Metadata = publicMetadata({
  title: "Loan Terms & Conditions · Ibom Vendors Hub",
  description:
    "Read the full MONEY STEWARD and Ibom Vendors Hub Loan Facility Terms & Conditions covering eligibility, sureties, physical verification, 10% monthly interest, and repayment obligations.",
  url: siteUrl("/loan/terms"),
});

export default function LoanTermsPage() {
  return (
    <div className="container-page max-w-4xl mx-auto py-10">
      <nav className="mb-6 flex items-center gap-1 text-xs text-ink-500">
        <Link href="/" className="hover:underline">Home</Link>
        <span>/</span>
        <Link href="/loan" className="hover:underline">Take a loan</Link>
        <span>/</span>
        <span className="font-medium text-ink-900">Loan Terms &amp; Conditions</span>
      </nav>

      <div className="rounded-3xl border border-ink-100 bg-white p-6 shadow-sm sm:p-10">
        <div className="border-b border-ink-100 pb-6 mb-6 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800">
              <ShieldCheck className="size-3.5" /> {LOAN_LENDER_NAME} · Loan Facility Agreement
            </span>
            <h1 className="mt-3 font-display text-2xl text-ink-900 sm:text-3xl">
              Loan Terms &amp; Conditions
            </h1>
            <p className="mt-1.5 text-sm text-ink-500">
              Effective {LOAN_TERMS_EFFECTIVE_DATE} · Applies to all loan applications submitted on Ibom Vendors Hub.
            </p>
          </div>
          <Link href="/loan" className="btn-secondary btn-sm shrink-0">
            <ArrowLeft className="size-3.5" /> Back to application
          </Link>
        </div>

        <div className="space-y-6 text-sm leading-7 text-ink-700">
          {LOAN_TERMS_SECTIONS.map((section) => (
            <section key={section.number} className="space-y-2">
              <h2 className="text-base font-bold text-ink-900 flex items-center gap-2">
                <FileText className="size-4 text-brand-700 shrink-0" />
                <span>
                  {section.number}. {section.title}
                </span>
              </h2>
              {section.paragraphs.map((paragraph, idx) => (
                <p key={idx}>{paragraph}</p>
              ))}
              {section.bullets ? (
                <ul className="list-disc pl-6 space-y-1.5">
                  {section.bullets.map((bullet, idx) => (
                    <li key={idx}>{bullet}</li>
                  ))}
                </ul>
              ) : null}
            </section>
          ))}
        </div>

        <div className="mt-8 border-t border-ink-100 pt-6 flex flex-wrap items-center justify-between gap-3 text-xs text-ink-500">
          <span>
            Also read our{" "}
            <Link href="/terms" className="font-semibold text-brand-700 hover:underline">
              Platform Terms of Service
            </Link>{" "}
            and{" "}
            <Link href="/privacy" className="font-semibold text-brand-700 hover:underline">
              Privacy Policy
            </Link>
            .
          </span>
          <Link href="/loan" className="btn-primary btn-sm">
            Proceed to Loan Application
          </Link>
        </div>
      </div>
    </div>
  );
}
