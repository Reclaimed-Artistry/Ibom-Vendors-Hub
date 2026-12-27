export interface LoanTermSection {
  number: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
}

export const LOAN_TERMS_EFFECTIVE_DATE = "November 2026";
export const LOAN_LENDER_NAME = "MONEY STEWARD";

export const LOAN_TERMS_SECTIONS: LoanTermSection[] = [
  {
    number: "1",
    title: "Parties, Facility Scope & Eligibility",
    paragraphs: [
      `This Loan Application Agreement ("Terms & Conditions") governs applications submitted through Ibom Vendors Hub for credit facilities financed and administered by ${LOAN_LENDER_NAME} ("the Lender") in partnership with authorised Ibom Vendors Hub loan officers and administrators.`,
      "To apply, you must be at least 18 years old, maintain a verified customer or vendor account on Ibom Vendors Hub, and possess legal capacity to enter into binding financial obligations in the Federal Republic of Nigeria.",
    ],
  },
  {
    number: "2",
    title: "Accuracy of Application & Identity Documents",
    paragraphs: [
      "You declare and warrant that all personal details, residential and business addresses, identification numbers, vehicle details (where provided), religious/community affiliations, bank account details, and uploaded passport photographs are complete, genuine, and accurate as at the date of submission.",
      "Submitting forged identity credentials, altered passport photographs, fictitious residential or business addresses, or third-party bank accounts results in immediate rejection, account suspension, and cancellation of any pending or approved facility prior to disbursement.",
    ],
  },
  {
    number: "3",
    title: "Two Verifiable Sureties (Guarantors)",
    paragraphs: [
      "Every loan application requires two independent adult sureties (First Surety and Second Surety), each supported by valid contact information, residential address, identification number, and a clear passport photograph.",
    ],
    bullets: [
      "You confirm that both nominated sureties have been informed of this application and consent to verification contact by an assigned loan officer.",
      "Both sureties must be reachable by phone and/or physical inspection and be familiar with your identity and ongoing business or occupation.",
      "If scheduled repayments fall overdue, the Lender and its authorised officers may contact either or both sureties to locate the borrower and facilitate settlement in accordance with Nigerian law.",
    ],
  },
  {
    number: "4",
    title: "Loan Assessment, Physical Inspection & Approval Discretion",
    paragraphs: [
      "Submitting a loan application does not create an automatic entitlement to credit or guarantee disbursement. Upon submission, your application is assigned to an authorised loan officer who conducts identity verification, surety checks, and physical assessment of your residence, business premises, and stated collateral (where applicable).",
      "Following physical assessment, the Lender may approve the requested amount in full, approve a reduced principal amount based on assessed business capacity, or decline the application. Where a lower principal is approved, your repayment figures recalculate strictly from the approved principal.",
    ],
  },
  {
    number: "5",
    title: "Interest Rate, Tenure & Repayment Structures",
    paragraphs: [
      "Approved facilities run for a tenure of 1 to 12 months at a fixed interest rate of 10% per month calculated on the approved loan principal (Monthly Interest = Approved Principal × 10%; Total Interest = Monthly Interest × Duration in Months; Total Repayable = Approved Principal + Total Interest). The rate is flat, not reducing balance: monthly interest does not fall as you repay, so a ₦100,000 facility over 4 months accrues ₦10,000 every month and ₦140,000 in total. Expressed annually, 10% per month flat is a nominal APR of 120%, and the effective annual cost is higher because interest is charged on the full original principal for the whole term. Your preferred repayment cadence (Weekly, Bi-weekly, or Monthly) is recorded at application and changes when you pay, not how much interest accrues.",
    ],
    bullets: [
      "Pure Loan: Total repayable (Approved Principal + Total Interest) is divided into equal monthly instalments across the approved tenure (for example, ₦100,000 approved over 4 months accrues ₦10,000/month interest, totalling ₦140,000 payable in 4 equal instalments of ₦35,000).",
      "Financial Lease: Monthly instalments during months 1 to N − 1 cover interest only (10% of Approved Principal per month), while the final month instalment covers the final month's interest plus 100% of the Approved Principal as a balloon settlement.",
      "Your final approved principal, total repayable balance, and instalment schedule appear inside My Account → My Loans once approved.",
    ],
  },
  {
    number: "6",
    title: "Disbursement & Timely Repayment Obligations",
    paragraphs: [
      "Approved loans are disbursed by the platform administrator into the disbursement bank account submitted on your application (or via verified disbursement reference recorded in your loan dashboard). You are responsible for ensuring your Bank Name, Account Name, and 10-digit Account Number are accurate before submission.",
      "Repayments must be made on or before each scheduled due date using the payment channels provided under My Account → Repay Loan (including authorised Monify checkout or recorded settlement channels) so payments reflect cleanly against your remaining balance.",
    ],
  },
  {
    number: "7",
    title: "Default, Misrepresentation & Recovery Remedies",
    paragraphs: [
      "Failure to honour scheduled instalments on due dates constitutes default. Upon default, the Lender reserves the right to issue formal demand notices to you and your sureties, suspend platform vendor or borrowing privileges, accelerate outstanding unpaid balances, and pursue lawful debt recovery under Nigerian law.",
    ],
  },
  {
    number: "8",
    title: "Data Protection, Verification Consent & Governing Law",
    paragraphs: [
      "Personal, financial, guarantor, bank account, and photograph records provided on this form are collected and processed in compliance with the Nigeria Data Protection Act (NDPA) strictly for underwriting, physical inspection, disbursement, repayment tracking, fraud prevention, and statutory accounting, as described in our Privacy Policy.",
      "These Loan Terms & Conditions are governed by the laws of the Federal Republic of Nigeria. Enquiries regarding pending applications, officer visits, or approved schedules may be sent via the Contact Support page or support@ibomvendorshub.com.",
    ],
  },
];
