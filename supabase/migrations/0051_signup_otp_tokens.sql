-- Signup OTP: prove the person owns the email address before they are welcomed in.
--
-- Registration with an email and password used to create the account, sign the
-- person in immediately, and email a verification *link* that nothing ever
-- enforced. Anyone could therefore register with somebody else's address and use
-- the account straight away. Google sign-in is untouched: Google has already
-- confirmed the address, so asking for a code there would be friction without
-- proof.
--
-- The one-time codes reuse `auth_tokens` rather than getting their own table, so
-- expiry, single use, and the existing hash index all keep working. Two rules
-- make the code safe to store there:
--
--   * `token_hash` holds the hash of a random *challenge*, not of the code. The
--     challenge lives in an httpOnly cookie and is what identifies the pending
--     signup, so a leaked code cannot be replayed against a different account and
--     the lookup still uses `auth_tokens_hash_idx`.
--   * the code itself is stored only as `payload->>'code_hash'`, and the number of
--     wrong guesses as `payload->>'attempts'`. Keeping the attempt counter in the
--     row (rather than in server memory) is what makes the limit hold across
--     serverless instances, which do not share a process.

alter table auth_tokens drop constraint if exists auth_tokens_type_check;

alter table auth_tokens
  add constraint auth_tokens_type_check
  check (type in ('verify_email', 'reset_password', 'email_change', 'signup_otp'));

comment on table auth_tokens is
  'One-time tokens: email verification links, password resets, email changes, and 6-digit signup OTP codes.';

-- Pending signups are looked up by challenge hash and must be filtered on
-- type + single use + expiry; the composite index the table already has
-- (`auth_tokens_user_idx on (user_id, type)`) does not cover that path.
create index if not exists auth_tokens_pending_signup_idx
  on auth_tokens (type, expires_at)
  where type = 'signup_otp' and used_at is null;
