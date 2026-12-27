/**
 * Who may borrow, and who may stand as a surety.
 *
 * The Terms of Service promise that accounts, storefronts and loan applications
 * are for people aged 18 or over. Before this module existed that promise was
 * printed and never enforced: the loan form collected a date of birth for the
 * applicant and for both sureties and did nothing with it, so a 16-year-old
 * could submit an application and a child could be recorded as a guarantor —
 * a contract that cannot be enforced against them, and personal data about a
 * minor that the NDPA treats with more care than an adult's.
 *
 * It lives in `src/lib` rather than inside the `"use server"` action so the rule
 * can be tested directly: `scripts/test-compliance.ts` feeds `ageOn` known
 * birthdays, including 29 February and a birthday that falls today, and fails
 * the build if the arithmetic drifts.
 */

/** Minimum age to borrow and to act as a surety. Published in the Terms. */
export const MINIMUM_LOAN_AGE = 18;

/**
 * Upper sanity bound. Not a legal limit — a 101-year-old is an outlier far more
 * often than a real applicant, and a typo in the year is worth catching at the
 * form than discovering during a physical assessment.
 */
export const MAXIMUM_LOAN_AGE = 100;

/**
 * Whole years between a `yyyy-mm-dd` date of birth and `on`, or null when the
 * string is not a real date.
 *
 * Counted on the calendar rather than by dividing elapsed milliseconds, so a
 * birthday on 29 February behaves in a non-leap year and nobody's age jumps a
 * day early because of a leap second. A date the form's own picker could not
 * have produced — `2026-02-31`, month 13, day 0 — round-trips to a different
 * day through `Date`, and is treated as not-a-date rather than as an age.
 */
export function ageOn(dateOfBirth: string, on: Date): number | null {
  const text = String(dateOfBirth ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;

  const dob = new Date(`${text}T00:00:00Z`);
  if (Number.isNaN(dob.getTime())) return null;
  if (dob.toISOString().slice(0, 10) !== text) return null;

  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const monthDelta = on.getUTCMonth() - dob.getUTCMonth();
  if (monthDelta < 0 || (monthDelta === 0 && on.getUTCDate() < dob.getUTCDate())) {
    age -= 1;
  }
  return age;
}

/** The three dates of birth a loan application carries, with their field names. */
export const LOAN_DATE_OF_BIRTH_FIELDS = [
  { name: "date_of_birth", label: "Your date of birth" },
  { name: "surety1_date_of_birth", label: "Surety 1's date of birth" },
  { name: "surety2_date_of_birth", label: "Surety 2's date of birth" },
] as const;

/**
 * Check every date of birth on a loan form. Returns field errors keyed by the
 * input's `name`, so the form can point at the exact box. A blank value is not
 * an error here — it is already reported by the required-field pass, and
 * reporting it twice would show the applicant two messages for one mistake.
 */
export function validateLoanAges(
  read: (name: string) => string | null | undefined,
  on: Date = new Date(),
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of LOAN_DATE_OF_BIRTH_FIELDS) {
    const raw = String(read(field.name) ?? "").trim();
    if (!raw) continue;
    const age = ageOn(raw, on);
    if (age === null) {
      errors[field.name] = `${field.label} is not a valid date.`;
    } else if (age < MINIMUM_LOAN_AGE) {
      errors[field.name] =
        `${field.label} must show an age of ${MINIMUM_LOAN_AGE} or over. `
        + "Loans and suretieships are only available to adults.";
    } else if (age > MAXIMUM_LOAN_AGE) {
      errors[field.name] = `${field.label} looks incorrect — please check the year.`;
    }
  }
  return errors;
}
