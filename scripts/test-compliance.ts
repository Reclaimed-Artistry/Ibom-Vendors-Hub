/**
 * Compliance guard.
 *
 * The 20-point legal and accessibility review of this site found failures that
 * no existing check could see, because none of them are type errors and none of
 * them break a feature:
 *
 *   - `--color-ink-400` was #74857c, a 3.90:1 grey used for text 398 times,
 *     311 of them at `text-xs`. Legible to the author, not to a low-vision
 *     visitor, and below WCAG AA.
 *   - There was no cookie policy, no refund policy and no consent banner, while
 *     the site set first-party analytics storage on every visitor and loaded
 *     Google AdSense unconditionally.
 *   - `/api/visit` stored a full IP address and a full user-agent string with no
 *     consent check, no length limit and no retention job, while the published
 *     privacy policy described that data as "anonymised".
 *   - A loan application required fifteen special-category answers — religion,
 *     place of worship, position held there, church address and town of origin,
 *     for the applicant and for both sureties — none of which affects
 *     creditworthiness, and two of the three data subjects never consented
 *     because the applicant typed their answers in.
 *   - Three public pages described the loan as "10% monthly reducing balance"
 *     while `loan-terms.ts` charges a flat 10% of the original principal. On a
 *     ₦100,000 borrowing over four months the published guide showed a total of
 *     ₦125,000 and the platform charges ₦140,000.
 *   - The terms promised accounts and loans were for people 18+, and nothing
 *     ever checked a date of birth.
 *
 * All of it was fixed. This script exists so none of it can silently come back.
 * It is deliberately static — filesystem plus two pure functions, no database,
 * no network, no server — so it can gate `npm run build`, `vercel-build` and CI
 * alike, the same way `scripts/test-adsense.ts` does.
 */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  PAGE_VISIT_RETENTION_DAYS,
  browserAskedNotToTrack,
  truncateIp,
} from "../src/lib/visit-analytics";
import {
  LOAN_DATE_OF_BIRTH_FIELDS,
  MAXIMUM_LOAN_AGE,
  MINIMUM_LOAN_AGE,
  ageOn,
  validateLoanAges,
} from "../src/lib/loan-eligibility";
import {
  CONSENT_COOKIE,
  CONSENT_VERSION,
  consentFromCookieHeader,
  hasConsent,
  parseConsent,
  serialiseConsent,
} from "../src/lib/consent";
import {
  DEFAULT_COOKIE_POLICY,
  DEFAULT_PRIVACY_POLICY,
  DEFAULT_REFUND_POLICY,
  DEFAULT_TERMS_OF_SERVICE,
} from "../src/lib/legal-defaults";

const read = (path: string) => readFileSync(path, "utf8");

function walk(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

const TSX_FILES = walk("src").filter((file) => /\.(ts|tsx)$/.test(file));

// ---------------------------------------------------------------------------
// WCAG 2.2 relative luminance and contrast ratio, implemented from the spec so
// the numbers asserted below are computed rather than remembered.
// ---------------------------------------------------------------------------
function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  assert.match(value, /^[0-9a-fA-F]{6}$/, `${hex} is not a 6-digit hex colour`);
  const channel = (offset: number) => {
    const raw = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return raw <= 0.04045 ? raw / 12.92 : ((raw + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Read the `--color-*` palette out of the real stylesheet. */
function paletteTokens(css: string): Record<string, string> {
  const tokens: Record<string, string> = {};
  for (const match of css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    tokens[match[1]] = match[2];
  }
  return tokens;
}

/** The surfaces muted text actually sits on, taken from the stylesheet too. */
/** The surfaces body text actually sits on. `ink-100` (#e7ece9) is excluded:
 *  it is a border and divider token, and 4.21:1 against ink-400 would otherwise
 *  forbid a grey that is fine everywhere it is really used. Its use as a text
 *  background is banned separately below. */
const LIGHT_SURFACES = ["#ffffff", "#f8fafc", "#f6f8f7"];
const DARK_SURFACES = ["#0e1a15", "#1f2b26"];

async function main() {
  const globalsCss = read("src/app/globals.css");
  const tokens = paletteTokens(globalsCss);

  // --- 1. Colour contrast: the palette itself ------------------------------
  // Text tokens must clear AA (4.5:1) on every light surface they are used on.
  // ink-300 is the exception with a rule of its own: it is reserved for muted
  // text on DARK surfaces, where the light-surface requirement does not apply
  // and 2.23:1 on white would be unreadable.
  const lightTextTokens = ["ink-400", "ink-500", "ink-600", "ink-700", "ink-800", "ink-900", "brand-700", "brand-800", "gold-700"];
  for (const name of lightTextTokens) {
    const colour = tokens[name];
    assert.ok(colour, `globals.css must define --color-${name}`);
    for (const surface of LIGHT_SURFACES) {
      const ratio = contrastRatio(colour, surface);
      assert.ok(
        ratio >= 4.5,
        `--color-${name} (${colour}) on ${surface} is ${ratio.toFixed(2)}:1 — WCAG AA needs 4.5:1 for text`,
      );
    }
  }
  for (const surface of DARK_SURFACES) {
    const ratio = contrastRatio(tokens["ink-300"], surface);
    assert.ok(
      ratio >= 4.5,
      `--color-ink-300 (${tokens["ink-300"]}) on ${surface} is ${ratio.toFixed(2)}:1 — `
      + "it is reserved for muted text on dark surfaces and must clear AA there",
    );
  }
  // White text needs a dark enough fill behind it. brand-700 and brand-800 are
  // the sanctioned green fills for white text; brand-500 and brand-600 are not.
  for (const fill of ["brand-700", "brand-800", "ink-900"]) {
    const ratio = contrastRatio("#ffffff", tokens[fill]);
    assert.ok(ratio >= 4.5, `white on --color-${fill} (${tokens[fill]}) is ${ratio.toFixed(2)}:1`);
  }
  // ink-900 on gold-500 is the .btn-gold combination.
  assert.ok(
    contrastRatio(tokens["ink-900"], tokens["gold-500"]) >= 4.5,
    "ink-900 on gold-500 (.btn-gold) must clear AA",
  );

  // --- 2. Colour contrast: banned combinations in the markup ----------------
  // A single element must never carry white text on a fill too light for it, or
  // a light-surface muted grey on a dark fill. Both were real before the fix.
  const BANNED_ON_ONE_ELEMENT: Array<[RegExp, string]> = [
    [/text-white[^"'`]*(?:bg-gold-[35]00|bg-brand-[456]00|bg-amber-[345]00)/, "white text on a fill that is too light for it"],
    [/(?:bg-gold-[35]00|bg-brand-[456]00)[^"'`]*text-white/, "a fill too light for white text"],
    [/bg-(?:ink|brand)-(?:700|800|900)[^"'`]*text-ink-(?:400|500|600)/, "a light-surface muted grey on a dark fill"],
  ];
  for (const file of TSX_FILES) {
    const source = read(file);
    for (const line of source.split("\n")) {
      for (const [pattern, problem] of BANNED_ON_ONE_ELEMENT) {
        assert.ok(
          !pattern.test(line),
          `${file}: ${problem} — ${line.trim().slice(0, 140)}`,
        );
      }
    }
  }

  // ink-100 (#e7ece9) gives ink-400 only 4.21:1, so on that surface it may
  // colour a graphic — where the rule is 3:1 — but not text.
  for (const file of TSX_FILES) {
    for (const line of read(file).split("\n")) {
      // A resting bg-ink-100 only: `hover:bg-ink-100` is a transient state and
      // the icon colour at rest is measured against the real page background.
      if (!/(?:^|[\s"'`])bg-ink-100/.test(line) || !/text-(?:ink-400|gold-700)/.test(line)) continue;
      assert.ok(
        /size-|place-items-center|<input|type="checkbox"/.test(line),
        `${file}: text-ink-400 is 4.21:1 on bg-ink-100 — icon containers are fine, text needs text-ink-500 (4.96:1): ${line.trim().slice(0, 140)}`,
      );
    }
  }

  // --- 3. text-ink-300 is a dark-surface-only token -------------------------
  // Recorded allowlist, not a count: a new use fails the build and forces the
  // author to decide whether the surface really is dark. Every entry below is
  // inside a bg-ink-900 panel or a bg-white/5 card over one.
  const INK300_ALLOWLIST: Record<string, number> = {
    "src/app/(auth)/layout.tsx": 2,
    "src/app/(site)/guides/[slug]/page.tsx": 1,
    "src/app/(site)/page.tsx": 8,
  };
  const ink300Actual: Record<string, number> = {};
  for (const file of TSX_FILES) {
    const hits = read(file).split("text-ink-300").length - 1;
    if (hits > 0) ink300Actual[file] = hits;
  }
  assert.deepEqual(
    ink300Actual,
    INK300_ALLOWLIST,
    "text-ink-300 is 2.23:1 on white and may only be used for text on dark surfaces; "
    + "use text-ink-400 or darker on a light background, and update INK300_ALLOWLIST if a new dark panel is genuine",
  );
  // The two other greys that failed AA for text must not come back as text.
  // ink-200 is deliberately absent: on the dark hero panels it is 11.86:1 and
  // perfectly correct. What is banned is a token too light for a LIGHT surface.
  for (const banned of ["text-gold-500", "text-gold-600", "text-brand-500"]) {
    for (const file of TSX_FILES) {
      assert.ok(
        !read(file).includes(banned),
        `${file} uses ${banned}, which is below 4.5:1 on a light surface — use text-gold-700 or text-brand-700`,
      );
    }
  }
  // brand-600 is 3.77:1: legal for a graphic, illegal for text. Every remaining
  // use must be on an icon or a form control, which the `size-` / `<input`
  // markers on the same line prove. A new text use fails here.
  for (const file of TSX_FILES) {
    for (const line of read(file).split("\n")) {
      if (!line.includes("text-brand-600")) continue;
      assert.ok(
        /size-|<input|type="checkbox"|type="radio"/.test(line),
        `${file}: text-brand-600 is 3.77:1 and may only colour an icon or a form control, never text — use text-brand-700 (5.48:1): ${line.trim().slice(0, 140)}`,
      );
    }
  }

  // --- 4. Keyboard access: skip link and landmarks -------------------------
  const rootLayout = read("src/app/layout.tsx");
  assert.match(globalsCss, /\.skip-link\s*{/, "globals.css must define .skip-link");
  assert.match(
    globalsCss,
    /\.skip-link:focus-visible\s*{/,
    ".skip-link must become visible on focus — a skip link nobody can see is not a skip link",
  );
  assert.ok(
    !/\.skip-link\s*{[^}]*display:\s*none/.test(globalsCss),
    ".skip-link must be moved off-screen with transform, not display:none, or it leaves the tab order",
  );
  assert.match(rootLayout, /href="#main-content"/, "the root layout must render a skip link to #main-content");
  assert.match(rootLayout, /Skip to main content/, "the skip link needs descriptive text, not an icon");
  assert.match(rootLayout, /<html lang="en"/, "the document must declare its language");

  // Every layout that renders a <main> must make it the skip link's target, or
  // the link points at nothing on that route.
  const layoutsWithMain = TSX_FILES.filter((file) => /<main[\s>]/.test(read(file)));
  assert.ok(layoutsWithMain.length >= 7, `expected at least 7 layouts rendering <main>, found ${layoutsWithMain.length}`);
  for (const file of layoutsWithMain) {
    const source = read(file);
    const mains = source.split("<main").length - 1;
    const targeted = source.split('<main id="main-content"').length - 1;
    assert.equal(
      mains,
      targeted,
      `${file} renders ${mains} <main> element(s) but only ${targeted} are id="main-content" — the skip link must land somewhere`,
    );
    assert.match(
      source,
      /<main id="main-content" tabIndex=\{-1\}/,
      `${file}: the skip-link target needs tabIndex={-1} so focus actually moves in every browser`,
    );
  }

  // --- 5. The four legal pages exist, render, and are reachable -------------
  /**
   * All four documents are resolved in one place, `src/lib/settings.ts`, which
   * substitutes the database's own copy only when it is at least 800 characters
   * long and otherwise falls back to the shipped document. Asserting that here —
   * rather than four times, once per page — is what stops the pages drifting
   * apart: three publishing a lawyer's revision while the fourth still shows the
   * built-in text, with nothing on screen to reveal the difference.
   */
  const LEGAL_PAGES: Record<string, { column: string; document: string }> = {
    privacy: { column: "privacy_markdown", document: "DEFAULT_PRIVACY_POLICY" },
    terms: { column: "terms_markdown", document: "DEFAULT_TERMS_OF_SERVICE" },
    "cookie-policy": { column: "cookie_policy_markdown", document: "DEFAULT_COOKIE_POLICY" },
    refunds: { column: "refund_policy_markdown", document: "DEFAULT_REFUND_POLICY" },
  };
  const settingsSource = read("src/lib/settings.ts");
  for (const [route, { column, document }] of Object.entries(LEGAL_PAGES)) {
    const page = `src/app/(site)/${route}/page.tsx`;
    assert.ok(existsSync(page), `${page} must exist — /${route} is a required public legal page`);
    const source = read(page);
    assert.match(source, /<LegalMarkdown/, `${page} must render its document through LegalMarkdown`);
    // The document has to reach a `markdown={...}` prop, and it has to be the
    // resolved settings value. Asserting only that the page mentions the column
    // would pass on the import line alone, which is how a gutted call site hides.
    assert.match(
      source,
      /markdown=\{[A-Za-z_$][\w$]*\}/,
      `${page} must pass a resolved document into LegalMarkdown's markdown prop`,
    );
    assert.ok(
      source.includes(`settings.${column}`),
      `${page} must render settings.${column} — a page that hardcodes its own document cannot be revised without a deploy`,
    );
    assert.equal(source.split("<h1").length - 1, 1, `${page} must render exactly one <h1>`);

    // And the resolution it depends on must actually exist, whole and guarded.
    assert.ok(
      settingsSource.includes(`row.${column} && row.${column}.trim().length >= 800`),
      `settings.ts must prefer the database's ${column} only when it is at least 800 characters — a shorter draft would publish a stub over the real document`,
    );
    assert.ok(
      settingsSource.includes(`: ${document},`),
      `settings.ts must fall back to ${document} for ${column} when the database has nothing long enough`,
    );
    assert.ok(
      settingsSource.includes(`${column}: ${document},`),
      `settings.ts must hold ${document} as the DEFAULTS value for ${column}, so a database outage still publishes the document`,
    );
  }
  // The narrowed return type is what makes `settings.cookie_policy_markdown`
  // assignable to a `string` prop without a null branch. Drop it and the four
  // pages fail to compile — but assert it anyway, because a `?? ""` "fix" would
  // compile fine and publish an empty policy instead.
  assert.match(
    settingsSource,
    /export type ResolvedSettings = Omit<PlatformSettings/,
    "settings.ts must export ResolvedSettings, narrowing the four legal documents to non-null strings",
  );
  assert.ok(
    settingsSource.includes("async function loadSettings(): Promise<ResolvedSettings>"),
    "loadSettings must return ResolvedSettings, not the raw nullable row type",
  );

  const footer = read("src/components/site-footer.tsx");
  for (const href of ["/about", "/contact", "/terms", "/privacy", "/cookie-policy", "/refunds"]) {
    assert.ok(footer.includes(`href="${href}"`), `the site footer must link ${href} — a legal page nobody can reach does not count as published`);
  }
  assert.match(
    footer,
    /<li>\s*<CookieChoicesTrigger[^>]*\/>\s*<\/li>/,
    "the footer must offer a way back into the consent panel after a choice is stored",
  );

  /**
   * Check 17: a customer must be able to see who they are contracting with.
   *
   * The footer publishes whatever registered business details an administrator
   * has confirmed, and nothing it has not. That is why every assertion here is
   * about the *mechanism* rather than about a value: the columns exist, they are
   * read, they are filtered when blank, and the section renders. Asserting a
   * literal RC number or street address would either fail (none is known) or
   * tempt someone to hardcode a plausible-looking one, which would publish false
   * registration details on a site that takes loan applications.
   */
  const BUSINESS_DETAILS: Array<[string, string]> = [
    ["registered_business_name", "Registered as"],
    ["registration_number", "CAC registration"],
    ["registered_address", "Registered address"],
    ["tax_identification_number", "Tax ID"],
    ["lending_licence_number", "Money lender's licence"],
    ["lending_licence_authority", "Licence issued by"],
    ["fccpc_registration_number", "FCCPC registration"],
    ["data_protection_officer", "Data protection contact"],
  ];
  assert.match(
    footer,
    /function businessDetails\(settings: ResolvedSettings\)/,
    "the footer must build its business details from the resolved settings row",
  );
  for (const [column, label] of BUSINESS_DETAILS) {
    assert.ok(
      footer.includes(`settings.${column}`),
      `the footer must publish ${column} once an administrator has confirmed it`,
    );
    assert.ok(footer.includes(label), `the footer must label ${column} as "${label}"`);
  }
  // Blank values must not render at all. A `?? ""` or a dash would publish an
  // empty "Registered address:" line, which reads as a withheld detail.
  assert.match(
    footer,
    /const text = value\?\.trim\(\) \?\? "";\s*\n\s*return text\.length > 0/,
    "the footer must drop an unfilled business detail entirely rather than render an empty label or a placeholder dash",
  );
  assert.match(
    footer,
    /\{details\.length > 0 \? \(/,
    "the footer must render the business-details section only when at least one detail is filled in",
  );
  assert.match(
    footer,
    /<dl className=/,
    "business details must be a definition list, so a screen reader announces each label with its value",
  );

  // --- 5b. Migration 0050: the columns behind all of the above -------------
  const policiesMigration = read("supabase/migrations/0050_legal_policies_and_business_details.sql");
  for (const column of [
    "cookie_policy_markdown", "refund_policy_markdown",
    ...BUSINESS_DETAILS.map(([name]) => name),
  ]) {
    assert.ok(
      policiesMigration.includes(`add column if not exists ${column} text`),
      `migration 0050 must add platform_settings.${column}, and must be idempotent — vercel-build runs it on every deploy`,
    );
  }
  // No defaults. A default here is a fabricated registration detail shipped to
  // production by a migration, which is precisely what must not happen.
  for (const [column] of BUSINESS_DETAILS) {
    assert.ok(
      !new RegExp(`add column if not exists ${column} text[^,;]*default`, "i").test(policiesMigration),
      `platform_settings.${column} must default to NULL — a seeded value would publish an invented registration detail`,
    );
  }
  assert.match(
    policiesMigration,
    /^\s*begin;\s*$/m,
    "migration 0050 must open a transaction for a manual psql run",
  );
  assert.match(
    policiesMigration,
    /^\s*commit;\s*$/m,
    "migration 0050 must close it — a guard that strips one keyword but not the other proves nothing",
  );

  // And an administrator has to be able to fill them in, or the mechanism is
  // only reachable by hand-editing production.
  const adminAction = read("src/app/actions/admin.ts");
  const settingsForm = read("src/components/admin-forms.tsx");
  for (const [column] of BUSINESS_DETAILS) {
    assert.ok(
      adminAction.includes(`${column}=$`),
      `savePlatformSettingsAction must persist ${column}`,
    );
  }
  for (const field of [
    "registeredBusinessName", "registrationNumber", "registeredAddress",
    "taxIdentificationNumber", "lendingLicenceNumber", "lendingLicenceAuthority",
    "fccpcRegistrationNumber", "dataProtectionOfficer",
  ]) {
    assert.ok(
      settingsForm.includes(`name="${field}"`),
      `Admin → Settings must expose an input named ${field}`,
    );
    assert.match(
      settingsForm,
      new RegExp(`<input[^>]*name="${field}"`),
      `Admin → Settings must render ${field} as a real form control, not merely mention it`,
    );
  }
  /**
   * The four document boxes are rendered by one `.map` rather than four copies of
   * the same `<Field>`, so the assertion has to cover the mechanism: every name
   * must be in the array the map iterates, and the map must bind it to a real
   * textarea. Asserting only the array would pass on a map that renders a
   * heading; asserting only the textarea would pass on one document.
   */
  const LEGAL_DOCUMENT_FIELDS = [
    "termsMarkdown", "privacyMarkdown", "cookiePolicyMarkdown", "refundPolicyMarkdown",
  ] as const;
  for (const document of LEGAL_DOCUMENT_FIELDS) {
    assert.ok(
      settingsForm.includes(`["${document}",`),
      `Admin → Settings must offer a box for the ${document} document`,
    );
    assert.ok(
      adminAction.includes(`${document.replace(/([A-Z])/g, "_$1").toLowerCase()}=$`),
      `savePlatformSettingsAction must persist ${document}`,
    );
  }
  assert.match(
    settingsForm,
    /<textarea id=\{name\} name=\{name\}[^>]*defaultValue=\{values\[name\]\}/,
    "each legal document must render as a textarea bound to its own name and prefilled with the current text",
  );
  /**
   * Scoped to `PlatformSettingsForm`: `src/components/admin-forms.tsx` holds a
   * dozen forms and eight other textareas (store rejection reasons, plan
   * features, category descriptions, a support reply), so counting the file would
   * assert nothing about this one. Slicing from the function's declaration to the
   * next top-level `export` bounds it without depending on a line number.
   */
  const settingsFormStart = settingsForm.indexOf("export function PlatformSettingsForm(");
  assert.ok(settingsFormStart > -1, "admin-forms.tsx must export PlatformSettingsForm");
  const nextExport = settingsForm.indexOf("\nexport ", settingsFormStart + 1);
  const platformForm = settingsForm.slice(
    settingsFormStart,
    nextExport === -1 ? settingsForm.length : nextExport,
  );
  assert.equal(
    platformForm.split("<textarea").length - 1,
    1,
    "PlatformSettingsForm renders its four legal-document boxes from one mapped textarea, so exactly one <textarea literal belongs in it",
  );
  // A blank box has to restore the built-in document, not store an empty policy.
  assert.ok(
    adminAction.includes('str("termsMarkdown") || null'),
    "a blank legal-document box must store NULL, so the built-in document publishes again",
  );

  // --- 6. What the published documents claim --------------------------------
  assert.ok(
    DEFAULT_PRIVACY_POLICY.length >= 800 && DEFAULT_TERMS_OF_SERVICE.length >= 800
    && DEFAULT_COOKIE_POLICY.length >= 800 && DEFAULT_REFUND_POLICY.length >= 800,
    "every default legal document must clear the 800-character override floor in src/lib/settings.ts",
  );
  // The telemetry used to be described as anonymised while the route stored a
  // full IP address and a full user-agent string. Describe it accurately or not
  // at all: "anonymised" is a claim about the data, and it was false.
  assert.ok(
    !/anonymis|anonymiz/i.test(DEFAULT_PRIVACY_POLICY),
    "the privacy policy must not describe visit telemetry as anonymised — it holds a session id, a referrer, a user-agent string and a truncated IP address",
  );
  assert.match(DEFAULT_PRIVACY_POLICY, /truncated/, "the privacy policy must say the stored IP address is truncated");
  // Retention is a promise with a number in it. If the cron job's window moves
  // and the policy does not, the published document becomes false.
  assert.ok(
    DEFAULT_PRIVACY_POLICY.includes(`${PAGE_VISIT_RETENTION_DAYS} days`),
    `the privacy policy retention table must state the real window: ${PAGE_VISIT_RETENTION_DAYS} days`,
  );
  assert.ok(
    DEFAULT_COOKIE_POLICY.includes(`${PAGE_VISIT_RETENTION_DAYS} days`),
    `the cookie policy must state the real visit-statistics retention window: ${PAGE_VISIT_RETENTION_DAYS} days`,
  );
  // The cookie policy must name the storage the code actually creates, so the
  // document and the implementation cannot drift.
  assert.ok(DEFAULT_COOKIE_POLICY.includes(CONSENT_COOKIE), `the cookie policy must name the \`${CONSENT_COOKIE}\` cookie`);
  assert.ok(DEFAULT_COOKIE_POLICY.includes("ivh_visit_session"), "the cookie policy must name the ivh_visit_session localStorage key");
  assert.ok(DEFAULT_COOKIE_POLICY.includes("page_visits"), "the cookie policy must name the page_visits record");
  // What we do NOT run is as much a part of the disclosure as what we do.
  for (const denied of ["Google Analytics", "Meta", "TikTok"]) {
    assert.ok(DEFAULT_COOKIE_POLICY.includes(denied), `the cookie policy must state that ${denied} tracking is not used`);
  }
  // A refund policy that quietly covered loans too would be meaningless.
  assert.match(DEFAULT_REFUND_POLICY, /[Ll]oans are not covered/, "the refund policy must say credit agreements are out of scope");
  assert.match(DEFAULT_REFUND_POLICY, /Federal Competition and Consumer Protection Commission/, "the refund policy must name the FCCPC escalation route");
  // Every document must offer a way to reach a human.
  for (const [name, doc] of Object.entries({
    privacy: DEFAULT_PRIVACY_POLICY,
    terms: DEFAULT_TERMS_OF_SERVICE,
    cookie: DEFAULT_COOKIE_POLICY,
    refund: DEFAULT_REFUND_POLICY,
  })) {
    assert.match(doc, /support@ibomvendorshub\.com/, `the ${name} policy must publish a contact address`);
  }
  // Unfilled business identity must stay visible until it is supplied, so it
  // cannot be mistaken for a finished document.
  const placeholders = (doc: string) => (doc.match(/\[PLACEHOLDER[^\]]*\]/g) ?? []).length;
  assert.ok(placeholders(DEFAULT_PRIVACY_POLICY) >= 3, "the privacy policy must still flag the unfilled controller identity, address and DPO");
  assert.ok(placeholders(DEFAULT_REFUND_POLICY) >= 3, "the refund policy must still flag its unfilled windows and seller identity");

  // --- 7. Loan pricing must be stated the way it is actually charged --------
  const loanTerms = read("src/lib/loan-terms.ts");
  const loanForm = read("src/app/(site)/loan/loan-form.tsx");
  const loanAction = read("src/app/actions/loans.ts");
  const guides = read("src/lib/guides.ts");
  const homepage = read("src/app/(site)/page.tsx");
  const aboutPage = read("src/app/(site)/about/page.tsx");

  const rateMatch = loanAction.match(/const MONTHLY_INTEREST_RATE = (\d+(?:\.\d+)?);/);
  assert.ok(rateMatch, "src/app/actions/loans.ts must declare MONTHLY_INTEREST_RATE");
  const rate = Number(rateMatch[1]);
  assert.equal(rate, 10, "the charged monthly rate changed — every disclosure asserted below must be updated with it");
  const apr = rate * 12;
  // The rate is applied to the original principal and repeated per month, so it
  // is flat. The disclosure must say flat and must give the annual figure.
  assert.match(loanAction, /loanAmountFigures \* \(interestRate \/ 100\)/, "the charged interest must still be flat on the original principal");
  for (const [name, source] of Object.entries({
    "loan terms & conditions": loanTerms,
    "loan application form": loanForm,
    "terms of service": DEFAULT_TERMS_OF_SERVICE,
    "loan readiness guide": guides,
    homepage,
    "about page": aboutPage,
  })) {
    assert.ok(
      source.includes(`${rate}%`),
      `${name} must state the ${rate}% monthly rate`,
    );
  }
  for (const [name, source] of Object.entries({
    "loan terms & conditions": loanTerms,
    "loan application form": loanForm,
    "terms of service": DEFAULT_TERMS_OF_SERVICE,
    "loan readiness guide": guides,
  })) {
    assert.ok(
      source.includes(`${apr}%`),
      `${name} must state the annual percentage rate (${apr}%) wherever it states a monthly rate — a monthly figure alone hides the cost of credit`,
    );
    assert.ok(
      /flat/i.test(source),
      `${name} must say the rate is flat`,
    );
  }
  // "Reducing balance" may only survive where it is being corrected or compared.
  // A borrower who reads that phrase as a description of this product is told
  // the loan costs less than it does.
  // Assert the exact corrective sentence each surface must carry: a heuristic
  // scan for a nearby "not" cannot distinguish "flat, not reducing balance" from
  // "a reducing balance: interest does not fall", which is how the original
  // error read for months.
  const REQUIRED_FLAT_DISCLOSURES: Array<[string, string, string]> = [
    ["loan terms & conditions", loanTerms, "The rate is flat, not reducing balance:"],
    ["terms of service", DEFAULT_TERMS_OF_SERVICE, "It is *not* a reducing-balance rate"],
    ["loan readiness guide", guides, "Ours does not work that way"],
    ["homepage", homepage, "at a flat 10% monthly rate on the approved principal"],
    ["about page", aboutPage, "at a flat 10% monthly rate on the amount approved"],
    ["loan application form", loanForm, "It is not a reducing balance"],
  ];
  for (const [name, source, sentence] of REQUIRED_FLAT_DISCLOSURES) {
    assert.ok(
      source.includes(sentence),
      `${name} must state in terms that the rate is flat — the published copy once said "reducing balance", which understated the cost of a ₦100,000 four-month loan by ₦15,000. Required sentence: ${sentence}`,
    );
  }
  // And no surface may call the product reducing balance without correcting it
  // in the same breath.
  for (const [name, source] of Object.entries({
    homepage,
    "about page": aboutPage,
    "loan terms & conditions": loanTerms,
    "loan application form": loanForm,
    "loan readiness guide": guides,
    "terms of service": DEFAULT_TERMS_OF_SERVICE,
  })) {
    for (const line of source.split("\n")) {
      if (!/reducing[- ]balance/i.test(line)) continue;
      const before = line.slice(0, line.search(/reducing[- ]balance/i)).slice(-70);
      assert.ok(
        /\bflat\b|\bnot\b|\bnever\b|isn't/i.test(before)
        || /another lender|would cost|difference|comparison/i.test(line),
        `${name} describes this loan as reducing balance with no correction before the phrase — it is flat: ${line.trim().slice(0, 160)}`,
      );
    }
  }
  // The worked example in the guide must be the one the platform really charges.
  assert.ok(guides.includes("140,000"), "the loan guide's worked example must total ₦140,000 on ₦100,000 over 4 months");

  // --- 8. Minimum age must be enforced, not just promised -------------------
  assert.equal(MINIMUM_LOAN_AGE, 18, "the minimum loan age is published as 18 in the Terms");
  assert.equal(LOAN_DATE_OF_BIRTH_FIELDS.length, 3, "a loan application carries three dates of birth: applicant and two sureties");
  assert.match(DEFAULT_TERMS_OF_SERVICE, /at least 18 years old/, "the Terms must state the minimum age");
  assert.match(loanAction, /Object\.assign\(fieldErrors, validateLoanAges\(/, "the loan action must fold the age result into the field errors it returns — calling it and discarding the result validates nothing");

  const reference = new Date("2026-12-01T00:00:00Z");
  assert.equal(ageOn("2008-12-01", reference), 18, "a birthday falling exactly today must already count");
  assert.equal(ageOn("2008-12-02", reference), 17, "the day before an 18th birthday is still 17");
  assert.equal(ageOn("2008-02-29", new Date("2026-03-01T00:00:00Z")), 18, "a 29 February birthday must not lose a year in a non-leap year");
  assert.equal(ageOn("2026-02-31", reference), null, "a date the picker could not produce is not a date");
  assert.equal(ageOn("2026-13-01", reference), null, "month 13 is not a date");
  assert.equal(ageOn("not-a-date", reference), null, "free text is not a date");
  assert.equal(ageOn("", reference), null, "a blank date of birth is handled by the required-field pass, not here");
  assert.equal(ageOn("1990-06-15", reference), 36, "an ordinary adult birthday");

  const ages = validateLoanAges(
    (name) =>
      ({
        date_of_birth: "2012-05-05",
        surety1_date_of_birth: "1990-01-01",
        surety2_date_of_birth: "2011-12-31",
      })[name] ?? null,
    reference,
  );
  assert.ok(ages.date_of_birth, "a 14-year-old applicant must be refused");
  assert.match(ages.date_of_birth, /18 or over/, "the refusal must say what the minimum is");
  assert.ok(ages.surety2_date_of_birth, "a 14-year-old surety must be refused — a guarantee from a child is unenforceable");
  assert.equal(ages.surety1_date_of_birth, undefined, "an adult surety must pass");
  assert.deepEqual(
    validateLoanAges((name) => (name === "date_of_birth" ? "1990-01-01" : ""), reference),
    {},
    "blank dates of birth are reported by the required-field pass, not twice",
  );
  assert.ok(
    MAXIMUM_LOAN_AGE > MINIMUM_LOAN_AGE,
    "the sanity bound must sit above the legal minimum",
  );

  // --- 9. Data minimisation on the loan application ------------------------
  const SENSITIVE_FIELDS = ["native_of", "religion", "worship_with", "post_position", "church_address"]
    .flatMap((field) => [field, `surety1_${field}`, `surety2_${field}`]);
  assert.equal(SENSITIVE_FIELDS.length, 15, "five optional fields across three people");

  const migration = read("supabase/migrations/0049_loan_optional_sensitive_fields.sql");
  for (const field of SENSITIVE_FIELDS) {
    assert.ok(
      migration.includes(`alter column ${field}`) && migration.includes("drop not null"),
      `migration 0049 must drop NOT NULL on loan_applications.${field}`,
    );
  }
  assert.match(migration, /^\s*begin;\s*$/m, "migration 0049 must open a transaction");
  assert.match(migration, /^\s*commit;\s*$/m, "migration 0049 must commit it — a guard that strips one but not the other proves nothing");
  assert.match(migration, /sensitive_consent boolean not null default false/, "consent must default to false so pre-existing rows are not retroactively marked as consented");
  assert.match(migration, /loan_applications_sensitive_consent_consistent/, "the consent flag and its timestamp must be bound by a constraint");

  // The server must not require what the migration made optional.
  for (const field of SENSITIVE_FIELDS) {
    assert.ok(
      !new RegExp(`\\{ name: "${field}", label:`).test(loanAction),
      `${field} must not be in requiredStringFields — it is optional sensitive data`,
    );
    assert.ok(
      loanAction.includes(`sensitiveText("${field}")`),
      `${field} must be read through sensitiveText(), which returns null without explicit consent`,
    );
  }
  assert.match(loanAction, /sensitiveConsent = form\.get\("sensitive_consent"\) === "on"/, "the action must read the separate sensitive-data consent");
  assert.ok(
    loanAction.includes("sensitive_consent, sensitive_consent_at"),
    "the insert must record the consent and when it was given",
  );

  // The form must not require it either, and must say it is optional.
  for (const field of SENSITIVE_FIELDS) {
    const block = new RegExp(
      `<Field\\s+label="([^"]*)"\\s+htmlFor="${field}"([\\s\\S]*?)</Field>`,
    ).exec(loanForm);
    assert.ok(block, `${field} must still be on the form — a loan officer may need it to locate someone during the physical assessment`);
    assert.match(block[1], /\(optional\)/, `${field} must be labelled optional on screen`);
    assert.ok(
      !/^\s*required\s*$/m.test(block[0]),
      `${field} must not carry a bare \`required\` anywhere in its Field — the browser would block submission before the server ever saw it`,
    );
  }
  assert.match(loanForm, /id="sensitive_consent"/, "the form must render the separate sensitive-data consent checkbox");
  assert.ok(
    !/id="sensitive_consent"[\s\S]{0,240}\brequired\b/.test(loanForm),
    "the sensitive-data consent must be unticked by default and must not be required — refusing it cannot block access to credit",
  );

  // --- 10. Consent: banner, gating, and server-side enforcement ------------
  assert.match(rootLayout, /<CookieConsent\s*\/>/, "the root layout must render the consent banner on every route");
  const banner = read("src/components/cookie-consent.tsx");
  assert.match(banner, /Reject non-essential/, "the banner must offer a rejection");
  assert.match(banner, /Accept all/, "the banner must offer an acceptance");
  // Rejecting must cost the same as accepting. Two things have to hold: the two
  // controls are the same size on screen, and the size is not achieved by
  // giving one of them a smaller button class than the other.
  const buttonAttrs = (label: string): string => {
    const pattern = new RegExp(
      `<button([\\s\\S]*?)>\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*</button>`,
    );
    const found = pattern.exec(banner);
    assert.ok(found, `the consent banner must render a "${label}" control`);
    return found[1];
  };
  const rejectAttrs = buttonAttrs("Reject non-essential");
  const acceptAttrs = buttonAttrs("Accept all");
  for (const [label, attrs] of [["reject", rejectAttrs], ["accept", acceptAttrs]] as const) {
    assert.match(attrs, /btn-sm/, `the ${label} control must use the shared small button size`);
    assert.match(attrs, /type="button"/, `the ${label} control must not be able to submit a form it is not part of`);
  }
  assert.match(rejectAttrs, /btn-secondary/, "rejection is a secondary action, but it must still be a real button");
  assert.match(acceptAttrs, /btn-primary/, "acceptance is the primary action");
  // And the two button classes must be the same SIZE. Compare only the
  // utilities that decide how big the target is and how large its label reads:
  // colour, border width and hover states are legitimate ways to make an action
  // look secondary, and are not what the rule is about.
  const SIZING = /^(?:p[xytrbl]?-|m[xytrbl]?-|gap-|rounded-|font-(?:thin|light|normal|medium|semibold|bold)|text-(?:xs|sm|base|lg|xl|\d))/;
  const buttonSize = (name: string): string => {
    const found = new RegExp(`\\.${name}\\s*\\{[^}]*@apply([^;]*);`).exec(globalsCss);
    assert.ok(found, `globals.css must define .${name}`);
    return found[1]
      .split(/\s+/)
      .filter((utility) => utility && SIZING.test(utility))
      .sort()
      .join(" ");
  };
  assert.equal(
    buttonSize("btn-secondary"),
    buttonSize("btn-primary"),
    ".btn-primary and .btn-secondary must be the same size — a physically smaller reject button is the dark pattern this guard exists to stop",
  );
  assert.ok(buttonSize("btn-primary").includes("py-2.5"), "the consent buttons must keep a real touch target height");
  assert.ok(
    banner.indexOf("Reject non-essential") < banner.indexOf("Accept all"),
    "rejection must come first in the DOM — accept-then-bury-reject is the dark pattern the rule exists to stop",
  );
  assert.match(banner, /role="region"/, "a non-modal banner must be a labelled region, not a dialog that traps focus");
  assert.match(banner, /aria-labelledby/, "the banner region needs an accessible name");
  assert.match(banner, /google\.com\/settings\/ads/, "the banner must hand over Google's own ad opt-out");
  assert.match(banner, /aboutads\.info\/choices/, "the banner must hand over YourAdChoices");
  // It must not claim to block something it cannot block.
  assert.ok(
    /only Google can stop/i.test(banner),
    "the banner must say plainly that Google's advertising cookies are not ours to switch off",
  );

  const beacon = read("src/components/visit-beacon.tsx");
  assert.match(beacon, /readConsent\(\)\?\.analytics !== true/, "the beacon must not fire without analytics consent");
  assert.match(beacon, /localStorage\.removeItem\(SESSION_KEY\)/, "a rejection must wipe the persisted session identifier");

  const visitRoute = read("src/app/api/visit/route.ts");
  assert.match(visitRoute, /hasConsent\(consent, "analytics"\)/, "/api/visit must check consent server-side — the beacon is client code anyone can call directly");
  assert.match(visitRoute, /if \(browserAskedNotToTrack\(req\.headers\)\)/, "/api/visit must actually branch on Do Not Track / Global Privacy Control — an unused import is not enforcement");
  assert.match(visitRoute, /truncateIp\(/, "/api/visit must truncate the IP address before storing it");
  assert.match(visitRoute, /clipUserAgent\(/, "/api/visit must bound the stored user-agent string");

  const cron = read("src/app/api/cron/subscriptions/route.ts");
  assert.match(cron, /const visitPrune = await prunePageVisits\(\)/, "the daily maintenance cron must actually await the retention prune — an unused import is not enforcement");

  // --- 11. The pure minimisation rules themselves ---------------------------
  assert.equal(truncateIp("197.210.55.42"), "197.210.55.0", "IPv4 must lose its last octet");
  assert.equal(truncateIp("8.8.8.8"), "8.8.8.0", "IPv4 must lose its last octet");
  assert.equal(truncateIp("127.0.0.1"), "127.0.0.0", "IPv4 must lose its last octet");
  assert.equal(truncateIp("::ffff:197.210.55.42"), "197.210.55.0", "an IPv4-mapped IPv6 address must be reduced as IPv4");
  assert.equal(truncateIp("2001:db8::1"), "2001:db8:0:0::", "compressed IPv6 must expand before truncation");
  assert.equal(truncateIp("2001:0db8:85a3:0000:0000:8a2e:0370:7334"), "2001:0db8:85a3:0000::", "a full IPv6 address must keep exactly its first four groups");
  assert.equal(truncateIp("::1"), "0:0:0:0::", "the IPv6 loopback must reduce to a zero prefix");
  assert.equal(truncateIp(null), null, "no address stores nothing");
  assert.equal(truncateIp(""), null, "an empty address stores nothing");
  assert.equal(truncateIp("197.210.55"), null, "a malformed address stores nothing rather than the raw header");
  assert.equal(truncateIp("999.1.1.1"), null, "an out-of-range octet is not an address");
  assert.equal(truncateIp("not-an-ip"), null, "free text is not an address");
  assert.equal(truncateIp("  197.210.55.42  "), "197.210.55.0", "surrounding whitespace must not defeat truncation");

  const headers = (map: Record<string, string>) => ({ get: (name: string) => map[name.toLowerCase()] ?? null });
  assert.equal(browserAskedNotToTrack(headers({ dnt: "1" })), true, "DNT: 1 must be honoured");
  assert.equal(browserAskedNotToTrack(headers({ "sec-gpc": "1" })), true, "Global Privacy Control must be honoured");
  assert.equal(browserAskedNotToTrack(headers({ dnt: "0" })), false, "DNT: 0 is not a request not to track");
  assert.equal(browserAskedNotToTrack(headers({})), false, "no signal means fall back to consent");
  assert.equal(browserAskedNotToTrack(headers({ dnt: "1", "sec-gpc": "0" })), true, "either signal is enough");

  // --- 12. The consent cookie round-trips, and denies by default ------------
  assert.equal(parseConsent(null), null, "no cookie means no consent");
  assert.equal(parseConsent("garbage"), null, "an unreadable cookie means no consent");
  // `serialiseConsent` always stamps the current version, so a legacy cookie has
  // to be built the way a real one would have been written by older code.
  const legacyCookie = encodeURIComponent(
    JSON.stringify({ v: CONSENT_VERSION - 1, analytics: true, advertising: true, at: "2026-01-01T00:00:00.000Z" }),
  );
  assert.equal(
    parseConsent(legacyCookie),
    null,
    "a choice recorded under an older schema must be treated as no choice, so the visitor is asked again rather than inheriting a meaning that may have changed",
  );
  assert.equal(
    parseConsent(serialiseConsent({ v: CONSENT_VERSION - 1, analytics: true, advertising: true, at: "" }))?.v,
    CONSENT_VERSION,
    "the writer must always stamp the current version, so new cookies are never born stale",
  );
  const granted = parseConsent(serialiseConsent({ v: CONSENT_VERSION, analytics: true, advertising: false, at: "2026-12-01T00:00:00.000Z" }));
  assert.ok(granted, "a well-formed cookie must parse");
  assert.equal(hasConsent(granted, "analytics"), true, "granted analytics must read as granted");
  assert.equal(hasConsent(granted, "advertising"), false, "a rejected category must read as rejected");
  assert.equal(hasConsent(null, "analytics"), false, "with no cookie, analytics is off");
  assert.equal(hasConsent(null, "necessary"), true, "essential storage is never a choice");
  assert.equal(hasConsent(parseConsent(serialiseConsent({ v: CONSENT_VERSION, analytics: false, advertising: true, at: "" })), "analytics"), false, "advertising consent must not imply analytics consent");
  assert.equal(
    consentFromCookieHeader(`other=1; ${CONSENT_COOKIE}=${serialiseConsent({ v: CONSENT_VERSION, analytics: true, advertising: true, at: "" })}; more=2`)
      ?.analytics,
    true,
    "the cookie must be readable out of a full Cookie header",
  );
  assert.equal(consentFromCookieHeader("other=1"), null, "a header without our cookie means no consent");

  // --- 13. Consent on the forms that collect personal data ------------------
  const contactForm = read("src/components/contact-form.tsx");
  const publicActions = read("src/app/actions/public.ts");
  const checkoutForm = read("src/components/checkout-form.tsx");
  const authForms = read("src/components/auth-forms.tsx");
  const loginExperience = read("src/components/login-experience.tsx");

  assert.match(contactForm, /name="consent"/, "the contact form must collect consent to process the message");
  assert.match(contactForm, /href="\/privacy"/, "the contact form must link the privacy policy next to the consent");
  assert.match(publicActions, /formData\.get\("consent"\) !== "on"/, "submitContactAction must enforce consent server-side");
  assert.match(checkoutForm, /name="acceptOrderTerms"/, "checkout must collect agreement to the terms and refund policy");
  assert.match(checkoutForm, /href="\/refunds"/, "checkout must link the refund policy — that is the document a buyer needs before paying");
  assert.match(publicActions, /formData\.get\("acceptOrderTerms"\) !== "on"/, "submitCheckoutAction must enforce the agreement server-side");
  for (const [name, source] of Object.entries({ "vendor sign-up": authForms, "customer sign-up": loginExperience })) {
    assert.match(source, /name="acceptTerms"/, `${name} must collect terms agreement`);
    assert.match(source, /href="\/terms"/, `${name} must link the terms`);
    assert.match(source, /href="\/privacy"/, `${name} must also link the privacy policy — agreeing to be sold to is not the same as being told what is collected`);
  }

  // --- 14. Only the sanctioned third-party script may load ------------------
  // Adding a pixel or an analytics tag later is exactly the change that would
  // invalidate the cookie policy's "what we do not use" section, so it has to
  // fail a build rather than slip through review.
  const externalScripts = new Set<string>();
  for (const file of TSX_FILES) {
    for (const match of read(file).matchAll(/<script[^>]*\ssrc=["'`]https:\/\/([^/"'`]+)/g)) {
      externalScripts.add(match[1]);
    }
  }
  assert.deepEqual(
    [...externalScripts].sort(),
    ["pagead2.googlesyndication.com"],
    "the AdSense loader is the only third-party script this site may embed — anything else is a tracker the cookie policy does not disclose",
  );

  // --- 15. This guard is itself wired into every build gate -----------------
  // A guard that nothing runs is a guard that cannot fail. These assertions stop
  // this file being dropped out of the build while still sitting in the
  // repository looking like coverage.
  const packageJson = read("package.json");
  assert.ok(
    packageJson.includes('"test:compliance": "tsx scripts/test-compliance.ts"'),
    "the compliance guard must have its own npm script",
  );
  for (const gate of ['"build":', '"vercel-build":', '"test":']) {
    const line = packageJson.split("\n").find((candidate) => candidate.trimStart().startsWith(gate));
    assert.ok(line, `package.json must define a ${gate} script`);
    assert.ok(
      /test[:-]compliance/.test(line),
      `${gate} must run the compliance guard — a legal or accessibility regression has to stop the artifact, not just fail a suite someone may choose not to run`,
    );
  }
  const buildLine = packageJson.split("\n").find((line) => line.trimStart().startsWith('"build":')) ?? "";
  assert.ok(
    buildLine.indexOf("test-compliance.ts") > -1
      && buildLine.indexOf("test-compliance.ts") < buildLine.indexOf("next build"),
    "the compliance guard must run before `next build`, so a failure stops the artifact rather than following it",
  );
  // CI reports it at pull-request time, not only at deploy time.
  const workflow = read(".github/workflows/compliance-guard.yml");
  assert.ok(workflow.includes("run: npm run test:compliance"), "CI must run the compliance guard");
  assert.ok(
    workflow.includes("on:\n  pull_request:\n  push:\n    branches: [main]"),
    "CI must run the compliance guard on every pull request and every push to main",
  );
  assert.ok(
    workflow.includes("- run: npm ci --no-audit --no-fund"),
    "CI must install dependencies before running the compliance guard",
  );

  // And it must stay filesystem-only, or it would fail in vercel-build where no
  // database is reachable.
  const ownSource = read("scripts/test-compliance.ts");
  assert.ok(
    !/from\s+"(?:\.\.\/src\/lib\/db|@\/lib\/db)"/.test(ownSource),
    "the compliance guard must not import the database — it gates vercel-build, where no database is reachable",
  );

  // --- 16. A non-Google sign-up is not trusted until the code is right ------
  // Registration used to create the account, write the session cookie, and email
  // a verification *link* that nothing ever enforced — so any address could be
  // claimed by whoever typed it, and the account worked immediately. Each
  // assertion below is one way that gate could be quietly removed while the form
  // still looks like it verifies something.
  const authActions = read("src/app/actions/auth.ts");
  const otpLib = read("src/lib/otp.ts");
  const otpConfig = read("src/lib/otp-config.ts");
  const otpForm = read("src/components/otp-form.tsx");
  const storesLib = read("src/lib/stores.ts");
  const googleCallback = read("src/app/auth/google/callback/route.ts");
  const otpMigration = read("supabase/migrations/0051_signup_otp_tokens.sql");
  const welcomePage = read("src/app/(auth)/welcome/page.tsx");

  /** One top-level function body, so an assertion cannot be satisfied by a neighbouring one. */
  const actionBody = (name: string) => {
    const start = authActions.indexOf(`export async function ${name}(`);
    assert.ok(start > -1, `${name} must exist in src/app/actions/auth.ts`);
    const rest = authActions.slice(start);
    const end = rest.search(/\n(?:export |function |\/\*\*)/);
    return end === -1 ? rest : rest.slice(0, end);
  };

  const registerBody = actionBody("registerCustomerAction");
  const verifyBody = actionBody("verifySignupOtpAction");

  // Registration opens the challenge and grants nothing.
  assert.match(registerBody, /createSignupOtp\(/, "registration must open a one-time-code challenge");
  assert.match(
    registerBody,
    /setSignupOtpCookie\(/,
    "the challenge must live in an httpOnly cookie — in the form it could be edited to point at somebody else's account",
  );
  assert.ok(
    !/setSessionCookie\(/.test(registerBody),
    "registration must not sign the person in: the account has to stay unusable until the code is entered",
  );
  assert.ok(
    !/redirect\(/.test(registerBody),
    "registration must return the code step instead of redirecting past it",
  );
  assert.ok(
    !/customer_welcome/.test(registerBody),
    "registration must not send the welcome email — that message tells someone an address is theirs to use before anybody has proven it",
  );
  assert.match(
    authActions,
    /otpCode: \(await devLinks\(\)\) \? code : undefined/,
    "the plaintext code may reach the browser only when no mail provider exists to deliver it",
  );

  // Verification compares first and writes the session second — that order is the gate.
  const comparedAt = verifyBody.indexOf("otpCodeMatches(");
  const sessionAt = verifyBody.indexOf("setSessionCookie(");
  assert.ok(comparedAt > -1, "the code must be compared on the server, not in the browser");
  assert.ok(sessionAt > -1, "a correct code must produce a session");
  assert.ok(
    comparedAt < sessionAt,
    "the session cookie must be written only after the code has been compared",
  );
  assert.match(verifyBody, /registerOtpFailure\(/, "a wrong code must be counted against the attempt limit");
  assert.match(verifyBody, /consumeSignupOtp\(/, "a correct code must be spent so it cannot be replayed");
  assert.match(verifyBody, /email_verified_at = now\(\)/, "a correct code must mark the address verified");
  assert.match(verifyBody, /customer_welcome/, "the welcome must follow the proof, not precede it");
  assert.match(
    verifyBody,
    /clearSignupOtpCookie\(/,
    "the challenge cookie must be cleared once it has been spent",
  );

  // The code itself: hashed, uniform, constant-time, limited, cooled down.
  assert.match(otpLib, /code_hash: hashSecret\(code\)/, "the row must store a hash of the code, never the code");
  assert.ok(!otpLib.includes('"code"'), "the plaintext code must not be written into the token payload");
  assert.match(otpLib, /crypto\.randomInt\(/, "the code must come from a uniform CSPRNG draw");
  assert.ok(!otpLib.includes("Math.random"), "Math.random is not a secure source for a one-time code");
  assert.match(
    otpLib,
    /crypto\.timingSafeEqual/,
    "the comparison must not short-circuit, or the code leaks a digit at a time through timing",
  );
  assert.match(otpLib, /attempts >= OTP_MAX_ATTEMPTS/, "the attempt limit must be enforced where the code is checked");
  assert.match(
    otpLib,
    /OTP_RESEND_COOLDOWN_SECONDS \* 1000/,
    "a resend must be cooled down server-side, or the form is a mail bomb pointed at any inbox",
  );

  // Google is deliberately exempt: Google has already confirmed the address, so a
  // code there would be friction without proof.
  assert.ok(
    !/otp/i.test(googleCallback),
    "Google sign-in must not gain a code step — it would slow down the one flow that already proves the address",
  );

  // The browser must never be handed the server half of this.
  for (const [name, source] of Object.entries({
    "the code form": otpForm,
    "the register page form": authForms,
    "the login page sign-up tab": loginExperience,
  })) {
    assert.ok(
      !/from "@\/lib\/otp"/.test(source),
      `${name} must import @/lib/otp-config, not @/lib/otp — the latter drags next/headers, node:crypto and the database into the browser bundle`,
    );
  }
  assert.ok(!/^import /m.test(otpConfig), "otp-config.ts must stay import-free to be safe in a client bundle");
  assert.match(otpForm, /"use client"/, "the code form is a client component");
  assert.match(
    otpForm,
    /autoComplete="one-time-code"/,
    "the code input must ask the platform for the SMS/mail autofill, or people retype six digits by hand for no reason",
  );

  // Both non-Google sign-up surfaces must reach the code step, and the welcome
  // that follows must not be public.
  for (const [name, source] of Object.entries({
    "the register page form": authForms,
    "the login page sign-up tab": loginExperience,
  })) {
    assert.match(
      source,
      /<SignupOtpForm/,
      `${name} must render the code step — a sign-up surface that skips it hands out an unverified account`,
    );
  }
  // Presence alone is satisfied by dead code, so pin the condition that reaches it.
  assert.match(
    authForms,
    /if \(state\?\.otpPending\) \{/,
    "the register form must swap to the code step *because* a challenge is open, not unconditionally or never",
  );
  assert.match(
    loginExperience,
    /const awaitingCode = Boolean\(signupState\.otpPending\);/,
    "the login page must derive its code step from the sign-up action's pending challenge",
  );
  assert.match(
    loginExperience,
    /\{awaitingCode \? \(\s*<SignupOtpForm/,
    "the login page must render the code step when — and only when — a challenge is open",
  );
  assert.match(welcomePage, /requireUser\(/, "the welcome page must be reachable only once signed in");
  const customerCreateStart = storesLib.indexOf("export async function registerCustomer(");
  assert.ok(customerCreateStart > -1, "registerCustomer must still exist in src/lib/stores.ts");
  const customerCreate = storesLib.slice(
    customerCreateStart,
    storesLib.indexOf("\nexport ", customerCreateStart + 1),
  );
  assert.ok(
    !customerCreate.includes("customer_welcome"),
    "creating the row must not send the welcome — that email is earned by a correct code",
  );
  assert.ok(
    !customerCreate.includes("verify_email"),
    "registration no longer issues a verification link; the code replaces it",
  );

  // The schema has to accept the new token type, and keep accepting the old ones.
  assert.match(
    otpMigration,
    /drop constraint if exists auth_tokens_type_check/,
    "the migration must drop the CHECK by its real name — a wrong name silently leaves the old constraint rejecting signup_otp",
  );
  // The type name also appears in the partial index and the prose, so searching
  // the file for it proves nothing; read the constraint's own list instead.
  const checkList = /add constraint auth_tokens_type_check\s+check \(type in \(([^)]*)\)\)/.exec(
    otpMigration,
  );
  assert.ok(checkList, "the migration must re-add auth_tokens_type_check with an explicit list of types");
  for (const type of ["verify_email", "reset_password", "email_change", "signup_otp"]) {
    assert.ok(
      checkList![1].includes(`'${type}'`),
      `the widened CHECK must allow '${type}' — password resets and pre-existing verification links still depend on the first three`,
    );
  }

  console.log(
    "PASS: compliance guard — "
    + `${lightTextTokens.length} text tokens clear WCAG AA on ${LIGHT_SURFACES.length} light surfaces, `
    + "ink-300 stays inside its dark-surface allowlist, "
    + "every layout gives the skip link a focusable #main-content, "
    + "privacy / terms / cookie / refund pages exist and are linked from the footer, "
    + `the published retention window matches the ${PAGE_VISIT_RETENTION_DAYS}-day cron prune, `
    + `the loan is disclosed as flat ${rate}% per month (${apr}% APR) in all six places it is described, `
    + "the 18+ minimum is enforced for the applicant and both sureties, "
    + "all 15 sensitive loan fields are optional and consent-gated end to end, "
    + "the consent banner rejects before it accepts and gates telemetry in the browser and on the server, "
    + "the AdSense loader is still the only third-party script on the site, "
    + "a non-Google sign-up is granted a session only after a hashed, constant-time-compared, attempt-limited code is entered, "
    + "and this guard is wired into build, vercel-build and test",
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
