"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { submitLoanAssessmentAction, type AssessmentState } from "@/app/actions/loan-assessments";
import { Alert } from "@/components/ui";
import { ConfirmSubmit } from "@/components/confirm-button";
import {
  LoanApplicantDetailsCard,
  LoanBankAndTermsCards,
  LoanSuretiesCards,
  type FullLoanApplicationDetails,
} from "@/components/loan-sureties-cards";

interface AgentLoanAssessFormProps {
  app: FullLoanApplicationDetails;
}

export function AgentLoanAssessForm({ app }: AgentLoanAssessFormProps) {
  const [state, formAction, isPending] = useActionState(
    submitLoanAssessmentAction,
    {} as AssessmentState,
  );

  const [decision, setDecision] = useState<"approve" | "reject">("approve");
  const [approvedAmountInput, setApprovedAmountInput] = useState(
    String(app.loan_amount_figures),
  );
  const prevDecisionRef = useRef(decision);

  useEffect(() => {
    if (decision !== prevDecisionRef.current) {
      prevDecisionRef.current = decision;
      if (decision !== "approve") {
        setApprovedAmountInput("");
      } else if (!approvedAmountInput) {
        setApprovedAmountInput(String(app.loan_amount_figures));
      }
    }
  }, [decision, approvedAmountInput, app.loan_amount_figures]);

  return (
    <div className="container-page py-10 max-w-5xl mx-auto ivh-animate-in">
      <h1 className="text-xl font-bold tracking-tight text-ink-900 sm:text-2xl mb-1">
        Assess Loan Application
      </h1>
      <p className="mt-1 max-w-2xl text-sm text-ink-500">
        Physical assessment for <strong>{app.full_name}</strong> —{" "}
        {new Intl.NumberFormat("en-NG", {
          style: "currency",
          currency: "NGN",
        }).format(app.loan_amount_figures)}
      </p>

      {state?.error ? <Alert tone="danger">{state.error}</Alert> : null}
      {state?.message ? <Alert tone="success">{state.message}</Alert> : null}

      <form action={formAction} className="space-y-6 mt-6">
        <input type="hidden" name="application_id" value={app.id} />

        {/* Applicant details card */}
        <LoanApplicantDetailsCard app={app} />

        {/* Surety 1 & Surety 2 verification cards */}
        <LoanSuretiesCards app={app} />

        {/* Disbursement bank account & applied loan terms */}
        <LoanBankAndTermsCards app={app} />

        {/* Physical assessment checklist */}
        <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-800 uppercase tracking-wider mb-4">
            Physical assessment — tick what you observed
          </h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="proof_of_residence" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Proof of residence</span>
            </label>
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="proof_of_business_ownership" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Proof of business ownership</span>
            </label>
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="collateral" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Collateral inspected</span>
            </label>
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="applicant_identity" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Applicant identity verified</span>
            </label>
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="surety_contacts" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Surety contacts verified</span>
            </label>
            <label className="flex items-center gap-2 p-3 border rounded-lg bg-ink-50/50 cursor-pointer hover:bg-ink-100 transition-colors">
              <input name="business_premises_visited" type="checkbox" className="size-4 text-brand-600" />
              <span className="text-sm text-ink-900">Business premises visited</span>
            </label>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label mb-1">Collateral type (optional)</label>
              <input name="collateral_type" className="input" placeholder="e.g. Vehicle, Land, Equipment" />
            </div>
            <div>
              <label className="label mb-1">Collateral estimated value (optional)</label>
              <input name="collateral_value" className="input" placeholder="e.g. ₦500,000" />
            </div>
          </div>
        </div>

        {/* Assessment form */}
        <div className="rounded-2xl border border-ink-100 bg-white p-6 shadow-sm">
          <h2 className="text-sm font-semibold text-brand-800 uppercase tracking-wider mb-4">
            Assessment decision
          </h2>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-400 uppercase tracking-wider">
                Decision
              </label>
              <div className="grid gap-2">
                <label className="cursor-pointer item">
                  <input
                    type="radio"
                    name="decision"
                    value="approve"
                    checked={decision === "approve"}
                    onChange={() => setDecision("approve")}
                    className="form-radio"
                  />
                  <span className="text-sm font-medium text-ink-900">Approve</span>
                </label>
                <label className="cursor-pointer item">
                  <input
                    type="radio"
                    name="decision"
                    value="reject"
                    checked={decision === "reject"}
                    onChange={() => setDecision("reject")}
                    className="form-radio"
                  />
                  <span className="text-sm font-medium text-ink-900">Reject</span>
                </label>
              </div>
            </div>
            {decision === "approve" && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-ink-400 uppercase tracking-wider">
                  Approved amount (₦)
                </label>
                <input
                  name="approved_amount"
                  type="number"
                  step="0.01"
                  min="1"
                  max={app.loan_amount_figures}
                  required
                  value={approvedAmountInput}
                  onChange={(e) => setApprovedAmountInput(e.target.value)}
                  className="input"
                  placeholder={String(app.loan_amount_figures)}
                />
              </div>
            )}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-ink-400 uppercase tracking-wider">
                Physical visit date
              </label>
              <input
                name="physical_visit_date"
                type="date"
                className="input"
                defaultValue={new Date().toISOString().slice(0, 10)}
              />
            </div>
          </div>

          <div className="space-y-2 mt-4">
            <label className="text-xs font-semibold text-ink-400 uppercase tracking-wider">
              Assessment notes
            </label>
            <textarea
              name="assessment_notes"
              rows={4}
              className="input"
              placeholder="Record your physical assessment findings..."
            />
          </div>

          <div className="flex items-center gap-4 pt-4">
            <ConfirmSubmit
              className={`btn-primary btn-sm ${isPending || (decision === "approve" && !approvedAmountInput) ? "opacity-50 pointer-events-none" : ""}`}
              message="Once submitted, this decision cannot be changed. Are you sure?"
            >
              {isPending ? "Recording assessment…" : "Submit assessment"}
            </ConfirmSubmit>
            <p className="text-xs text-ink-400">
              Once submitted, this decision cannot be changed.
            </p>
          </div>
        </div>

        <div className="mt-6 flex gap-3">
          <Link href="/agent/loan-assessments" className="btn-secondary">
            Back to assessments
          </Link>
        </div>
      </form>
    </div>
  );
}
