/**
 * AdSense regression guard.
 *
 * The publisher snippet, the publisher meta tag, ads.txt and the Google
 * verification file are the only things that keep this site authorised to show
 * ads. They are static text, so nothing in the test suite or the type system
 * notices when a refactor drops them or moves them out of <head> — and Google's
 * verifier ignores a publisher tag that renders in <body>.
 *
 * This script fails the build when that happens. It is deliberately static
 * (filesystem only: no database, no network) so it can gate `npm run build`,
 * `vercel-build`, Docker image builds and CI alike.
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { middleware } from "../src/middleware";

process.env.NEXT_PUBLIC_APP_URL = "https://www.ibomvendorshub.com";
process.env.NEXT_PUBLIC_ROOT_DOMAIN = "ibomvendorshub.com";

const PUBLISHER_NUMBER = "8913201913917754";
const PUBLISHER_ID = `ca-pub-${PUBLISHER_NUMBER}`;
const LOADER_SRC = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${PUBLISHER_ID}`;
const ADS_TXT_LINE = `google.com, pub-${PUBLISHER_NUMBER}, DIRECT, f08c47fec0942fa0`;
const VERIFICATION_FILE = "google5165a16b9a302297.html";
const VERIFICATION_BODY = `google-site-verification: ${VERIFICATION_FILE}`;

const LAYOUT = "src/app/layout.tsx";
const MIDDLEWARE = "src/middleware.ts";

const read = (path: string) => readFileSync(path, "utf8");
const count = (haystack: string, needle: string) => haystack.split(needle).length - 1;

function walk(dir: string, found: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, found);
    else found.push(full);
  }
  return found;
}

async function main() {
  const layout = read(LAYOUT);
  const headOpen = layout.indexOf("<head>");
  const headClose = layout.indexOf("</head>");
  assert(headOpen >= 0, `${LAYOUT} must render an explicit <head> element to hold the AdSense tags`);
  assert(headClose > headOpen, `${LAYOUT} has an unclosed <head> element`);
  const head = layout.slice(headOpen, headClose);

  // The loader snippet must be inside <head>, exactly as Google supplies it.
  assert(head.includes(LOADER_SRC), `${LAYOUT} <head> must load ${LOADER_SRC}`);
  assert(head.includes("crossOrigin=\"anonymous\""), "the AdSense loader must keep crossorigin=\"anonymous\"");
  assert(/\basync\b/.test(head.slice(0, head.indexOf("adsbygoogle.js"))), "the AdSense loader must stay async");

  // The publisher meta tag must be inside <head> too. Emitted through the
  // Metadata API it resolves after the shell is flushed and lands in <body>,
  // which is why it is declared here instead of in `metadata.other`.
  assert(
    head.includes(`name="google-adsense-account"`) && head.includes(`content="${PUBLISHER_ID}"`),
    `${LAYOUT} <head> must contain <meta name="google-adsense-account" content="${PUBLISHER_ID}"> — `
    + "in <body> the AdSense verifier ignores it",
  );
  assert(!/other:\s*{[^}]*google-adsense-account/.test(layout),
    "do not also emit google-adsense-account through metadata.other: it renders in <body> and duplicates the head tag");

  // Exactly one of each — duplicates make future maintenance ambiguous.
  assert.equal(count(layout, "google-adsense-account"), 1, "exactly one google-adsense-account meta tag");
  assert.equal(count(layout, "adsbygoogle.js"), 1, "exactly one adsbygoogle.js loader");

  // ads.txt must be byte-exact: no BOM, no trailing space, a single seller line.
  // Served as anything other than text/plain, or with stray bytes, AdSense
  // reports the file as missing even though it downloads fine in a browser.
  const adsTxtBytes = readFileSync("public/ads.txt");
  assert(!adsTxtBytes.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf])), "public/ads.txt must not start with a UTF-8 BOM");
  const adsTxt = adsTxtBytes.toString("utf8");
  assert.equal(adsTxt.replace(/\r?\n$/, ""), ADS_TXT_LINE, `public/ads.txt must contain exactly: ${ADS_TXT_LINE}`);
  assert.equal(adsTxt.split("\n").filter((line) => line.trim() !== "").length, 1, "public/ads.txt must hold one seller line per network");
  assert(!/[ \t]+\r?\n/.test(adsTxt), "public/ads.txt must not have trailing whitespace");

  // Search Console / AdSense ownership file.
  assert.equal(read(`public/${VERIFICATION_FILE}`).trim(), VERIFICATION_BODY,
    `public/${VERIFICATION_FILE} must contain exactly: ${VERIFICATION_BODY}`);

  // Both files must bypass auth, tenant rewriting and no-store/noindex headers,
  // or Google's crawler gets a redirect or a login page instead of the file.
  const middlewareSource = read(MIDDLEWARE);
  assert(middlewareSource.includes('pathname === "/ads.txt"'), `${MIDDLEWARE} must let /ads.txt through untouched`);
  assert(/GOOGLE_VERIFICATION_FILE/.test(middlewareSource), `${MIDDLEWARE} must let /google*.html verification files through untouched`);

  // The apex (no www) is the domain registered in AdSense. Its ads.txt and the
  // verification file must answer directly — ad-verification crawlers start at
  // the registered root and follow at most one redirect — while robots.txt must
  // keep redirecting to www, because the host-aware apex copy disallows
  // everything and Google ignores an ads.txt whose robots.txt disallows it.
  const viaApex = (path: string) =>
    middleware(new NextRequest(`https://ibomvendorshub.com${path}`, { headers: { host: "ibomvendorshub.com" } }));
  const viaWww = (path: string) =>
    middleware(new NextRequest(`https://www.ibomvendorshub.com${path}`, { headers: { host: "www.ibomvendorshub.com" } }));

  assert.equal((await viaApex("/ads.txt")).headers.get("location"), null,
    "apex /ads.txt must answer 200 directly — a redirect here is what makes AdSense report ads.txt Not found");
  assert.equal((await viaApex(`/${VERIFICATION_FILE}`)).headers.get("location"), null,
    `apex /${VERIFICATION_FILE} must answer 200 directly`);
  assert.equal((await viaApex("/robots.txt")).headers.get("location"), "https://www.ibomvendorshub.com/robots.txt",
    "apex /robots.txt must redirect to www: the apex copy disallows everything, which would make Google ignore the apex ads.txt");
  assert.equal((await viaApex("/")).headers.get("location"), "https://www.ibomvendorshub.com/",
    "every other apex path keeps its canonical 301 to www");
  assert.equal((await viaWww("/ads.txt")).headers.get("location"), null, "www /ads.txt must answer 200 directly");
  assert.equal((await viaWww("/")).headers.get("location"), null, "www must never redirect to itself");

  // One publisher ID everywhere: a stray second ID (copied from a tutorial or
  // another site) silently sends revenue to someone else.
  const ids = new Set<string>();
  for (const dir of ["src", "public", "scripts"]) {
    for (const file of walk(dir)) {
      if (!/\.(ts|tsx|js|jsx|txt|html|json)$/.test(file)) continue;
      // Matches both spellings — ca-pub-… (ad code, meta tag) and pub-…
      // (ads.txt) — and keeps only the digits so they can be compared.
      for (const match of read(file).matchAll(/(?:ca-)?pub-(\d{16})/g)) ids.add(match[1]);
    }
  }
  assert.deepEqual([...ids], [PUBLISHER_NUMBER],
    `only publisher ${PUBLISHER_NUMBER} may appear in the codebase; found: ${[...ids].join(", ") || "none"}`);

  console.log(
    "PASS: AdSense loader and google-adsense-account meta tag render inside <head>, "
    + "ads.txt and the Google verification file are byte-exact, "
    + "the apex host answers ads.txt directly while robots.txt and pages keep their 301 to www, "
    + `and ${PUBLISHER_ID} is the only publisher ID in the codebase`,
  );
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
