# Login design

The `/login` screen adapts the owner's supplied `index.html`, `style.css` and
`script.js`: soft neumorphic surfaces, floating background circles and labels,
electric focus borders, independent password reveal buttons, and a 3D flip
between login and account creation. Its forest-green backdrop, emerald/gold
floating circles, focus glows and animated buttons now reuse the marketplace's
shared theme tokens rather than the demo's grey-and-blue palette.

## Implementation and scope

- `src/app/(login)/login/page.tsx` keeps the existing login URL, server-side
  authenticated-user redirects, checkout notices, password-reset success,
  Google OAuth messages and conditional real Google buttons. It explicitly
  retains private/noindex metadata.
- Login has its own route group so the new full-screen design does **not** wrap
  registration, password reset, verification, the marketplace or storefronts.
- `src/components/login-experience.tsx` uses the existing password-login and
  customer-registration server actions. The demo's fake success timeout and
  global document event handlers are not included.
- All CSS and animations are namespaced with `ivh-login`; no global body/heading
  resets or `overflow: hidden` viewport lock are imported from the demo.
- Poppins is self-hosted through the pinned `@fontsource/poppins` package (OFL).
  Icons use the existing local Lucide package, not Font Awesome's CDN.
- Colors reference `--color-ink-*`, `--color-brand-*` and `--color-gold-*` from
  `globals.css`, matching the marketplace hero. The pale card keeps its soft
  shadows; decorative circles, rotating electric borders, focus glow, controls
  and animated button fills use the site's greens and golds, not a separate
  blue palette. The dark-backdrop footer has contrasting text and gold focus.
- The real platform logo is preserved on its existing white chip so it remains
  legible on the dark backdrop. The lock/user emblems mirror the supplied
  design without replacing the site's brand artwork or search favicons.

## Working interactions

- Login verifies the actual password, handles inactive/Google-only accounts,
  preserves rate limits and sends vendors, customers and admins to their
  existing destinations. Safe `next` values carry through checkout and signup;
  external/protocol-relative/backslash redirects remain rejected.
- **Remember me** sets the existing HTTP-only, SameSite=Lax, shared first-party
  session cookie for up to 30 days. Unchecked creates a browser-session cookie,
  with no Max-Age/Expires. Browsers may restore session cookies when restoring a
  browser session; no password or token is stored in localStorage. Other auth
  flows keep their existing persistent-cookie default.
- The reverse face creates a real shopping account, including password hashing,
  a customer profile and terms acceptance. Confirmation is checked both in the
  UI and on the server. The older standalone registration form stays compatible
  without that optional confirmation field; an existing account cannot be
  silently duplicated. Neither form signs the person in any more: both stop at
  the one-time code described below.
- The signup face uses the backend's existing optional-phone support; customers
  can supply their contact number in their profile/checkout. Storefront creation
  still goes through `/register` and its existing business verification; it is
  not replaced by this short account form.
- Both faces retain vendor-registration links. Forgot password points to the
  real reset flow. The circular signup link has a real registration URL for
  JavaScript-disabled browsers and open-in-new-tab, rather than a dead `#` link.
- Only the visible face is interactive: the other is inert, aria-hidden and its
  fieldset disabled. Focus follows the active heading. Inputs have unique IDs,
  real labels, autocomplete hints and associated validation errors. Requests
  expose busy/pending state, and errors never claim success.
- Shared [site-wide motion](SITE_MOTION.md) adds repeating scroll reveals to
  headings/accents, an emerald/gold scroll-progress line and bounded parallax on
  decorative circles only. Inputs stay stationary and keep native focus/scroll.
- Card height follows active content. Narrow/short viewports can scroll to all
  controls and messages. Reduced-motion users get no decorative animation or
  animated flip; focus borders and controls still work. Forced-colors users
  retain visible boundaries.

## Email one-time code (non-Google sign-up)

Signing up with an email and password used to create the account, write the
session cookie, and email a verification *link* that nothing ever enforced — so
any address could be claimed by whoever typed it, and the account worked
immediately. Registration now stops at a six-digit code, and the person is
welcomed to Ibom Vendors Hub only after entering it correctly.

- **Google sign-in is exempt.** Google has already confirmed the address, so a
  code there would be friction without proof. `/auth/google/callback` never
  touches this flow.
- **The scope is sign-up only.** Password login is unchanged, so accounts that
  existed before this — including the ones whose address was never confirmed —
  are not asked for a code. The trade-off is deliberate: an address is proven
  when an account is created, not on every visit.
- The code is stored in `auth_tokens` as `type = 'signup_otp'` (migration
  0051), hashed. The row is keyed by a separate random **challenge** held in an
  `httpOnly`, `SameSite=Lax` cookie, so the code is not the lookup key and a
  leaked code cannot be replayed against somebody else's pending sign-up.
- Codes are six digits from `crypto.randomInt`, valid for 10 minutes, compared
  with `crypto.timingSafeEqual`, and destroyed after five wrong guesses. The
  attempt counter lives in the row rather than in server memory, so it survives
  the instance rotation of a serverless deployment.
- Resending is cooled down for 60 seconds on the server, and rotating the code
  invalidates the previous one.
- A correct code marks `email_verified_at`, spends the token, clears the
  challenge cookie, writes the session, sends the `customer_welcome` email and
  redirects to `/welcome` — a confirmation screen that hands on to the
  dashboard, where `?welcome=1` raises the greeting.
- **Failure to deliver is a dead end by design.** If the code cannot be sent the
  form says so rather than pretending it was; there is no bypass. Recovery is
  "Resend code", then `support@ibomvendorshub.com`.

`scripts/test-compliance.ts` §16 fails the build if this gate is weakened — if
registration signs the person in, if the session is written before the
comparison, if the code is stored in the clear, if the comparison short-circuits,
if the attempt limit or resend cooldown goes, if Google gains a code step, or if
either sign-up surface stops reaching the code step.

Two consequences worth knowing:

- Someone who abandons the code step owns an account that was never verified and
  can still sign in with the password they chose. Closing that gap means gating
  login on `email_verified_at`, which was explicitly declined here.
- `email_logs` stores the rendered message, so an outstanding code is readable by
  anyone with database or Admin → Emails access until it expires. That
  pre-existing retention behaviour is unchanged and is already an open item.

## Checks

```bash
npm run test:login        # DOM interactions, validation, auth navigation, shared palette and color contrast; no DB writes
npm run test:login:http   # Local-only real form actions, cookie options, the sign-up code walk and account/reset workflows
npm run test:signup-otp   # One-time-code lifecycle against a real database; needs `npm run dev:db`
npm run test:compliance   # Includes §16, the sign-up code gate
npm run typecheck
npm run lint
npm run build
```

The HTTP suite requires a running **local** build at port 3000 and a local test
DB. `LOGIN_TEST_BASE_URL` can override the local port. Start that local server
with the same fixture `AUTH_SECRET` as `LOGIN_TEST_AUTH_SECRET` (default
`local-category-preview-auth-secret-only`); never use that public test value in
production. Disable local SMTP credentials for fixture emails. The suite
rejects non-local server/database hosts and removes its fixture users, tokens,
profiles, activity and email logs in `finally`. It tests actual password login,
role/checkout redirects, inactive and Google-only accounts, remember-me cookie
persistence, confirmation/terms/duplicate rejection, real signup, legacy signup,
the complete password-reset path, and the whole sign-up code walk: no session,
welcome email or verified flag before the code; a wrong code and a replayed code
both refused; then a session, a spent token, `/welcome` and the dashboard
greeting. Because there is no local provider, it reads the code back out of
`email_logs` — the suite proves the code was *issued and accepted*, not that an
inbox received it. It does not claim a live Google OAuth round trip or email
inbox delivery.
