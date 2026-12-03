#!/usr/bin/env bash
# Ibom Vendors Hub — interactive server bootstrap (docs/SELF-HOSTING.md).
#
#   bash setup-server.sh          Docker + web firewall + guided .env creation
#   bash setup-server.sh certs    paste the Cloudflare origin certificate/key
#
# Run it *after* you SSH into your new Ubuntu server. Every prompt shows a
# default in [brackets] — press Enter to accept it.
set -euo pipefail

DIR="$HOME/ibom-vendors-hub"
ENV_FILE="$DIR/.env"
CRT="$DIR/caddy/origin.crt"
KEY="$DIR/caddy/origin.key"

say()  { printf '\n\033[1;36m== %s\033[0m\n' "$*"; }
ok()   { printf '\033[1;32m  ✔\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m  !\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m  ✘ %s\033[0m\n' "$*" >&2; exit 1; }

# ---------------------------------------------------------------- helpers ---
PROMPT_VAL=""
prompt() { # prompt "Label" ["default"] ["secret"]
  local label="$1" default="${2:-}" mode="${3:-}" out=""
  if [ "$mode" = "secret" ]; then
    if [ -n "$default" ]; then
      read -r -s -p "$label [$default]: " out || true
      echo
      out="${out:-$default}"
    else
      while [ -z "$out" ]; do
        read -r -s -p "$label: " out || true
        echo
        [ -n "$out" ] || echo "    (a value is required)"
      done
    fi
  else
    if [ -n "$default" ]; then
      read -r -p "$label [$default]: " out || true
      out="${out:-$default}"
    else
      while [ -z "$out" ]; do
        read -r -p "$label: " out || true
        [ -n "$out" ] || echo "    (a value is required)"
      done
    fi
  fi
  PROMPT_VAL="$out"
}
line() { printf '%s=%s\n' "$1" "$2" >>"$ENV_TMP"; }

# ------------------------------------------------------------- firewall -----
open_firewall() {
  say "Opening web ports 80/443 in the server firewall"
  # Oracle Linux images run firewalld; Ubuntu images use raw iptables with a
  # trailing blanket REJECT. Handle whichever is present.
  if command -v firewall-cmd >/dev/null 2>&1 && systemctl is-active --quiet firewalld 2>/dev/null; then
    sudo firewall-cmd --permanent --add-service=http >/dev/null
    sudo firewall-cmd --permanent --add-service=https >/dev/null
    sudo firewall-cmd --reload >/dev/null
    ok "Ports 80/443 opened in firewalld (Oracle Linux) — persists across reboots"
    warn "Never run 'ufw enable' on this server."
    return
  fi
  for port in 80 443; do
    if sudo iptables -C INPUT -p tcp --dport "$port" -m state --state NEW -j ACCEPT 2>/dev/null; then
      ok "Port $port already open"
      continue
    fi
    # Oracle's Ubuntu image ends its rules with a blanket REJECT — insert ABOVE it.
    local n
    n=$(sudo iptables -L INPUT --line-numbers | awk '$2=="REJECT"{print $1; exit}')
    sudo iptables -I INPUT "${n:-1}" -p tcp --dport "$port" -m state --state NEW -j ACCEPT
    ok "Port $port opened"
  done
  if command -v netfilter-persistent >/dev/null 2>&1; then
    sudo netfilter-persistent save >/dev/null 2>&1 || true
  else
    sudo sh -c 'iptables-save > /etc/iptables/rules.v4' 2>/dev/null || true
    warn "If this is Ubuntu, rules were saved to /etc/iptables/rules.v4; they load on boot when iptables-persistent is installed."
  fi
  ok "Firewall rules saved"
  warn "Never run 'ufw enable' on this server — it fights Oracle's firewall."
}

# ---------------------------------------------------------------- docker ----
install_docker() {
  say "Making sure Docker is installed"
  if command -v docker >/dev/null 2>&1; then
    ok "Docker already installed"
  else
    curl -fsSL https://get.docker.com | sudo sh
    ok "Docker installed"
  fi
  if ! id -nG | grep -qw docker; then
    sudo usermod -aG docker "$USER"
    warn "Added $USER to the docker group (applies on your NEXT SSH login)."
  fi
  mkdir -p "$DIR/caddy"
}

# ----------------------------------------------------------------- .env -----
write_env() {
  say "Creating your settings file ($ENV_FILE)"
  if [ -f "$ENV_FILE" ]; then
    warn "A settings file already exists."
    read -r -p "  Overwrite it? [y/N] " ans || true
    case "${ans:-n}" in y|Y) ;; *) ok "Keeping the existing file"; return ;; esac
  fi

  ENV_TMP="$(mktemp)"
  trap 'rm -f "$ENV_TMP"' RETURN

  local auth_secret cron_secret
  auth_secret=$(openssl rand -base6432)
  cron_secret=$(openssl rand -hex24)

  echo "  Press Enter to accept the value in [brackets]."
  echo "  Secrets marked (hidden) won't show as you type."

  prompt "DATABASE_URL  — Supabase pooler connection string (from Vercel, or Supabase → Connect → Session pooler)" "" secret
  line DATABASE_URL "$PROMPT_VAL"
  line DATABASE_SSL "true"

  line AUTH_SECRET "$auth_secret"
  ok "Generated AUTH_SECRET (stays on this server only)"

  line CRON_SECRET "$cron_secret"
  printf '  \033[1;33mCRON_SECRET = %s\033[0m\n' "$cron_secret"
  warn "Copy that CRON_SECRET into GitHub → Settings → Secrets → Actions (you'll need it later)."

  prompt "ADMIN_EMAIL — your admin login email" "admin@ibomvendorshub.com"
  line ADMIN_EMAIL "$PROMPT_VAL"
  prompt "ADMIN_PASSWORD — a NEW strong password for the admin account (never overwrites an existing one)" "" secret
  line ADMIN_PASSWORD "$PROMPT_VAL"

  line NEXT_PUBLIC_SUPABASE_URL "https://zjoktecqfdjprjwiwdgj.supabase.co"
  prompt "SUPABASE_SERVICE_ROLE_KEY — Supabase dashboard → Project Settings → API → service_role" "" secret
  line SUPABASE_SERVICE_ROLE_KEY "$PROMPT_VAL"
  line SUPABASE_STORAGE_BUCKET "storefronts"

  line NEXT_PUBLIC_APP_URL "https://www.ibomvendorshub.com"
  line NEXT_PUBLIC_ROOT_DOMAIN "ibomvendorshub.com"
  line NEXT_PUBLIC_DEV_EMAIL_LINKS "false"
  prompt "NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY — Paystack dashboard → Settings → API" "pk_test_5aafd66f3d6310dd374311f8708149399f8977f2"
  line NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY "$PROMPT_VAL"

  prompt "SMTP_HOST — your mail host (outgoing server)" "da44.host-ww.net"
  line SMTP_HOST "$PROMPT_VAL"
  prompt "SMTP_PORT" "587"
  line SMTP_PORT "$PROMPT_VAL"
  prompt "SMTP_USER — the mailbox you send from" "noreply@ibomvendorshub.com"
  line SMTP_USER "$PROMPT_VAL"
  prompt "SMTP_PASS — that mailbox's password (mail provider dashboard)" "" secret
  line SMTP_PASS "$PROMPT_VAL"
  prompt "SMTP_SECURE — true only if your mail host demands it on submission" "false"
  line SMTP_SECURE "$PROMPT_VAL"
  prompt "EMAIL_FROM" "Ibom Vendors Hub <noreply@ibomvendorshub.com>"
  line EMAIL_FROM "$PROMPT_VAL"
  line ADMIN_NOTIFICATION_COPY_EMAILS ""

  prompt "PAYSTACK_ENABLED — true to take payments" "true"
  line PAYSTACK_ENABLED "$PROMPT_VAL"
  prompt "PAYSTACK_SECRET_KEY — Paystack dashboard → Settings → API (secret)" "" secret
  line PAYSTACK_SECRET_KEY "$PROMPT_VAL"
  prompt "MONIFY_API_KEY — Monnify dashboard → API credentials" "" secret
  line MONIFY_API_KEY "$PROMPT_VAL"
  prompt "MONIFY_SECRET_KEY — Monnify dashboard → API credentials" "" secret
  line MONIFY_SECRET_KEY "$PROMPT_VAL"
  prompt "MONIFY_CONTRACT_CODE — Monnify dashboard" ""
  line MONIFY_CONTRACT_CODE "$PROMPT_VAL"
  prompt "MONIFY_WEBHOOK_SECRET — Monnify dashboard → settings" "" secret
  line MONIFY_WEBHOOK_SECRET "$PROMPT_VAL"

  prompt "GOOGLE_CLIENT_ID — Google Cloud Console → Credentials (OAuth client)" ""
  line GOOGLE_CLIENT_ID "$PROMPT_VAL"
  prompt "GOOGLE_CLIENT_SECRET — same place" "" secret
  line GOOGLE_CLIENT_SECRET "$PROMPT_VAL"
  prompt "GOOGLE_REDIRECT_URI — leave empty to auto-derive from the site URL" ""
  line GOOGLE_REDIRECT_URI "$PROMPT_VAL"
  prompt "GOOGLE_SITE_VERIFICATION — optional (Google Search Console)" ""
  line GOOGLE_SITE_VERIFICATION "$PROMPT_VAL"
  prompt "BING_SITE_VERIFICATION — optional (Bing Webmaster)" ""
  line BING_SITE_VERIFICATION "$PROMPT_VAL"

  prompt "LOAN_AGENTS — optional, format: email:Name:phone,email2:Name:phone" ""
  line LOAN_AGENTS "$PROMPT_VAL"
  prompt "LOAN_NOTIFICATION_EMAIL — where loan applications are emailed" "admin@ibomvendorshub.com"
  line LOAN_NOTIFICATION_EMAIL "$PROMPT_VAL"

  # ---- validation -------------------------------------------------------
  local bad="" key val
  while IFS='=' read -r key val; do
    [ -n "$key" ] || continue
    case "$val" in *PASTE_ME*) bad="$bad $key (still says PASTE_ME)";; esac
    if [ -z "$val" ]; then
      case "$key" in
        DATABASE_URL|SUPABASE_SERVICE_ROLE_KEY|ADMIN_PASSWORD|SMTP_PASS|PAYSTACK_SECRET_KEY) bad="$bad $key (empty)";;
      esac
    fi
  done <"$ENV_TMP"
  if [ -n "$bad" ]; then
    rm -f "$ENV_TMP"
    die "Missing required values:$bad — run the script again."
  fi
  if ! head -1 "$ENV_TMP" | grep -q '^DATABASE_URL=postgres'; then
    if ! grep -q '^DATABASE_URL=postgresql' "$ENV_TMP"; then
      rm -f "$ENV_TMP"
      die "DATABASE_URL must start with postgres:// or postgresql://"
    fi
  fi

  mkdir -p "$DIR"
  [ -f "$ENV_FILE" ] && cp "$ENV_FILE" "$ENV_FILE.bak" 2>/dev/null || true
  chmod600 "$ENV_TMP"
  mv "$ENV_TMP" "$ENV_FILE"
  trap - RETURN
  ok "Settings file written to $ENV_FILE"
}

# --------------------------------------------------------------- certs ------
install_cert() {
  mkdir -p "$DIR/caddy"
  say "Paste the CERTIFICATE from Cloudflare (SSL/TLS → Origin Server)"
  echo "  Paste the whole block, then type END on its own line and press Enter."
  : >"$CRT"
  while IFS= read -r l; do
    [ "$l" = "END" ] && break
    printf '%s\n' "$l" >>"$CRT"
  done
  grep -q -- '-----BEGIN CERTIFICATE-----' "$CRT" || die "That doesn't look like a certificate — run the script again."

  say "Paste the PRIVATE KEY from Cloudflare"
  echo "  Paste the whole block, then type END on its own line and press Enter."
  : >"$KEY"
  while IFS= read -r l; do
    [ "$l" = "END" ] && break
    printf '%s\n' "$l" >>"$KEY"
  done
  grep -q -- 'PRIVATE KEY-----' "$KEY" || die "That doesn't look like a private key — run the script again."

  chmod 644 "$CRT"
  chmod 600 "$KEY"
  ok "Saved $CRT"
  ok "Saved $KEY (private, chmod600)"
}

# ---------------------------------------------------------------- main ------
summary() {
  local ip
  ip=$(curl -s --max-time5 https://api.ipify.org 2>/dev/null || hostname -I 2>/dev/null | awk '{print $1}')
  say "All set! Your remaining steps:"
  cat <<EOF
 1. Cloudflare origin certificate:
        bash $DIR/setup-server.sh certs
    (paste the certificate and private key from Cloudflare → SSL/TLS → Origin Server)
 2. GitHub → repo → Settings → Secrets and variables → Actions → New secret, four times:
        VM_HOST   = $ip
        VM_USER   = ubuntu
        VM_SSH_KEY= (entire contents of the private key file you downloaded from Oracle)
        CRON_SECRET = $CRON_SECRET_SHOWN
 3. Merge the pull request on GitHub (the "Deploy to VM" workflow runs itself).
 4. At your domain registrar, replace the two nameservers with the two
    Cloudflare gave you, then fix the DNS records in Cloudflare
    (A @ → this IP, CNAME www → @, CNAME * → @, all proxied).
 5. Open https://www.ibomvendorshub.com/api/health — expect "status":"ok".
EOF
  ok "Full details: docs/SELF-HOSTING.md in the repository"
}

case "${1:-setup}" in
  setup)
    [ -f /etc/os-release ] || die "Run this AFTER SSH-ing into your Ubuntu server."
    # shellcheck source=/dev/null
    . /etc/os-release
    [ "${ID:-}" = "ubuntu" ] || warn "Expected Ubuntu, found ${ID:-unknown} — continuing."
    install_docker
    open_firewall
    write_env
    # re-capture the generated cron secret for the summary
    CRON_SECRET_SHOWN=$(grep '^CRON_SECRET=' "$ENV_FILE" | cut -d= -f2-)
    summary
    ;;
  certs)
    install_cert
    ;;
  *)
    die "Usage: bash setup-server.sh [setup|certs]"
    ;;
esac
