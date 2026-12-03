# Self-hosting Ibom Vendors Hub (no Vercel)

## Quick setup (recommended)

If the step-by-step detail below feels like a lot, the first two phases are
automated: SSH into your new Ubuntu server and run **one command**

```bash
curl -fsSL https://raw.githubusercontent.com/Reclaimed-Artistry/Ibom-Vendors-Hub/main/scripts/setup-server.sh -o /tmp/setup.sh && bash /tmp/setup.sh
```

It installs Docker, opens the web ports (Ubuntu's tricky hidden firewall rule
*and* Oracle Linux's firewalld are both handled), and walks you through every
setting with prompts — generating `AUTH_SECRET` and `CRON_SECRET` for you.
Ubuntu (`ubuntu@`) and Oracle Linux (`opc@`) both work as the server OS. Run the same command with `certs` as
the argument later to paste your Cloudflare certificate. The rest of this
document is the reference for everything the script does.

Run the script from the branch if `main` doesn't have it yet (raw URL with the
branch name instead of `main`).

## What we're doing

```
GitHub (main) ──▶ GitHub Actions ──▶ VM: docker compose up -d --build
                                        │
browser ── Cloudflare (free wildcard TLS) ──▶ Caddy (TLS) ──▶ Next.js app :3000
                                        │
                     Supabase (Postgres + Storage) stays exactly as it is
```

- **GitHub** stays the source of truth; every push to `main` deploys.
- **Cloudflare** (free plan) serves the domain and every `*.ibomvendorshub.com`
  storefront subdomain with wildcard TLS — this is why DNS moves there.
- **Caddy** terminates TLS on the VM with a Cloudflare Origin certificate.
- **docker-compose** runs the app; migrations and the admin bootstrap run
  automatically on every container start (both idempotent).
- **GitHub Actions** also fires the daily `06:00 UTC` subscription cron that
  `vercel.json` used to run.

---

## 1. Provision a VM

Any Linux VM works. Requirements:

| | |
| --- | --- |
| RAM | **≥ 2 GB** (the Next.js build needs ~1 GB;4 GB is comfortable) |
| Disk | ≥ 20 GB (Docker images are ~2 GB) |
| Region | **Europe** — Amsterdam / London / Dublin keep today's `dub1` latency for Nigeria |
| OS | Ubuntu 22.04/24.04 LTS (or any systemd distro) |

Free option: **Oracle Cloud Always Free** (ARM, up to 4 OCPU / 24 GB — signup
needs a card and capacity varies by region). Paid-but-cheap: any ~$4–6/mo VPS
with 2 GB RAM (Hetzner, Contabo, DigitalOcean, Racknerd…).

Install Docker:

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker "$USER"   # then log out and back in
docker compose version            # verify
```

## 2. Server bootstrap

```bash
mkdir -p ~/ibom-vendors-hub/caddy
cd ~/ibom-vendors-hub
```

Create the `.env` file here (never committed — `.gitignore` and the rsync
exclude list both protect it). Start from `.env.example`, then copy **every
variable from Vercel → Project → Settings → Environment Variables**. The app
reads at least:

| Group | Keys |
| --- | --- |
| Database | `DATABASE_URL`, `DATABASE_SSL=true`, (optional `DATABASE_POOL_MAX`) |
| Auth | `AUTH_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CRON_SECRET` |
| Supabase | `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET=storefronts` |
| Public | `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_ROOT_DOMAIN`, `NEXT_PUBLIC_DEV_EMAIL_LINKS`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY`, `NEXT_PUBLIC_CHRISTMAS_THEME` (optional) |
| Email | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `EMAIL_FROM`, `ADMIN_NOTIFICATION_COPY_EMAILS` |
| Payments | `PAYSTACK_ENABLED`, `PAYSTACK_PUBLIC_KEY`, `PAYSTACK_SECRET_KEY`, `MONIFY_API_KEY`, `MONIFY_SECRET_KEY`, `MONIFY_CONTRACT_CODE`, `MONIFY_WEBHOOK_SECRET` |
| Google / SEO | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` |
| Loans | `LOAN_AGENTS`, `LOAN_NOTIFICATION_EMAIL` |

Notes:

- **Vercel "sensitive" variables cannot be read back from the API.** Take
  those from their source systems instead: `SUPABASE_SERVICE_ROLE_KEY` from
  *Supabase → Project Settings → API*; `SMTP_PASS` from your mail provider;
  Paystack/Monnify secrets from their dashboards; `CRON_SECRET`/`AUTH_SECRET`
  can be rotated (generate new random values — rotating `AUTH_SECRET` signs
  everyone out once, which is fine at cutover).
- `DATABASE_URL` is an *encrypted* Vercel variable — its value is visible in
  the Vercel dashboard; copy it as-is (the Supabase **pooler** URL, port 6543).
- Do **not** set `VERCEL`, and leave `DEMO_MODE` unset in production.
- Test-only variables (`*_TEST_*`, `*_BASE_URL`, `PGLITE_*`) are not needed.

## 3. Move DNS to Cloudflare (free plan)

Your nameservers are currently `ns1/ns2.vercel-dns.com`. Wildcard TLS for
storefront subdomains is only practical behind Cloudflare, so:

1. Create a free Cloudflare account → *Add a domain* → follow the prompts to
   change the nameservers at your registrar to the two Cloudflare ones.
2. Create these records (all **proxied**, orange cloud):

   | Type | Name | Content |
   | --- | --- | --- |
   | A | `@` | `<your VM's public IP>` |
   | CNAME | `www` | `@` (ibomvendorshub.com) |
   | CNAME | `*` | `@` (ibomvendorshub.com) — every storefront subdomain |

3. *SSL/TLS → Overview* → set encryption mode to **Full (strict)**.
4. *SSL/TLS → Origin Server* → **Create Certificate** (include
   `ibomvendorshub.com` and `*.ibomvendorshub.com`,15-year default) → save
   both PEM blocks on the VM:

   ```bash
   # on the VM
   nano ~/ibom-vendors-hub/caddy/origin.crt   # paste "-----BEGIN CERTIFICATE-----" block
   nano ~/ibom-vendors-hub/caddy/origin.key   # paste "-----BEGIN ... PRIVATE KEY-----" block
   chmod 600 ~/ibom-vendors-hub/caddy/origin.key
   ```

   These two files are gitignored — they live only on the server.

## 4. GitHub secrets

Repository → *Settings → Secrets and variables → Actions*:

| Secret | Value |
| --- | --- |
| `VM_HOST` | VM public IP (or hostname) |
| `VM_USER` | SSH user (e.g. `ubuntu`) |
| `VM_SSH_KEY` | Private key whose public half is in the VM's `~/.ssh/authorized_keys` (`ssh-keygen -t ed25519` locally, paste the private key here) |
| `CRON_SECRET` | Same value the app validates for `/api/cron/subscriptions` |

The workflows only trigger on **`main`**, so working branches never deploy.

## 5. First deploy

Either push/merge to `main` (the *Deploy to VM* workflow runs), or do it
manually over SSH once:

```bash
cd ~/ibom-vendors-hub
docker compose up -d --build
docker compose ps          # both services "running" / app "healthy"
curl -s http://127.0.0.1:3000/api/health   # {"status":"ok","database":true,...}
```

The app container runs, on every start:
`tsx scripts/migrate.ts` (idempotent, `schema_migrations`-tracked) →
`tsx scripts/bootstrap-admin.ts` (no-op once an admin exists) → `npm start`.

## 6. Cutover checklist

1. `curl -s https://www.ibomvendorshub.com/api/health` from your machine →
   `"status":"ok"`.
2. Open a storefront subdomain (e.g. `https://kemcycollections.ibomvendorshub.com`)
   — certificate valid, page renders, images load.
3. Sign in, save a settings page, upload a product image (exercises server
   actions + Supabase Storage + the image optimizer).
4. **Disable the Vercel cron** so the job doesn't fire twice: delete the
   `crons` block from `vercel.json` and redeploy, or delete the Vercel
   project once you're confident. `cron.yml` in this repo now owns the
   06:00 UTC run.
5. Keep the Vercel project (and its DNS zone, if you skipped step 3) for a
   few days as a rollback path, then delete it — that also ends any Vercel
   billing prompts. The site itself no longer touches Vercel.

## 7. Day-to-day operations

| Task | How |
| --- | --- |
| Deploy a change | Push to `main` — the *Deploy to VM* workflow rsyncs the tree and rebuilds. Manual fallback: rsync your checkout to `~/ibom-vendors-hub/`, then `ssh vm 'cd ~/ibom-vendors-hub && docker compose up -d --build'` |
| View logs | `docker compose logs -f app` (or `caddy`) |
| Restart | `docker compose restart app` |
| Health | `https://www.ibomvendorshub.com/api/health` (reports database + payment gateway state) |
| Rollback | `git revert` the offending commit and push to `main` |
| Server updates | `sudo apt update && sudo apt upgrade` occasionally; Docker is self-contained |
| Backups | Database and files live in Supabase — back up there; the server holds no unique state (`.env` + `caddy/origin.*` are the only secrets on it) |

Notes:

- GitHub disables **scheduled workflows after 60 days without repo activity** —
  any push/commit keeps `cron.yml` alive (or re-enable it in the Actions tab).
- The deploy rsync uses `.dockerignore` as its exclude list: `node_modules`,
  `.next` and `.git` are rebuilt on the server, while `.env` and
  `caddy/origin.*` are excluded **and protected from `--delete`**, so server
  secrets are never overwritten or removed by a deploy.
- Builds run on the VM itself (native CPU), so ARM vs x86 is never an issue.

## 8. Troubleshooting

| Symptom | Fix |
| --- | --- |
| Container build dies with OOM | VM has < 2 GB RAM — add swap (`fallocate -l4G /swapfile …`) or use a bigger VM |
| `caddy` exits: `failed to load certificate` | `caddy/origin.crt` / `origin.key` missing or wrong paths — see step 3.4 |
| `/api/health` → `"status":"degraded"` | `DATABASE_URL`/`DATABASE_SSL` wrong in `.env`, then `docker compose restart app` |
| Images broken only on your site | Confirm Cloudflare SSL mode is **Full (strict)** and the origin cert covers `*.ibomvendorshub.com` |
| Cron workflow fails with401 | `CRON_SECRET` GitHub secret doesn't match the app's env — align both |
| Deploy wiped something on the server | It can't: everything the rsync excludes (`.env`, certs, `node_modules`) is exempt from `--delete` |

## 9. Why each choice

- **Caddy** instead of nginx: automatic config, HTTP/3, one-line TLS.
- **Cloudflare in front** instead of Let's Encrypt on the origin: LE can't
  issue wildcards over HTTP-01, and per-subdomain certs hit rate limits as
  storefronts grow; Cloudflare's free plan covers the whole wildcard zone.
- **Migrations at container start** instead of image build: a new image always
  matches the schema it serves, and builds stay database-free.
- **`sharp`** stays a normal dependency — the image optimizer runs inside the
  app container exactly as it did on Vercel (that's where the cached-egress
  savings from the image work are realized).
