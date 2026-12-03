# Ibom Vendors Hub — self-hosted image (see docs/SELF-HOSTING.md)
FROM node:22-slim AS build
WORKDIR /app

# NEXT_PUBLIC_* values are inlined into the client bundle at build time, so they
# must be provided here (docker-compose passes them from the server's .env file).
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_ROOT_DOMAIN
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY
ARG NEXT_PUBLIC_DEV_EMAIL_LINKS
ARG NEXT_PUBLIC_CHRISTMAS_THEME
ENV NEXT_PUBLIC_APP_URL=${NEXT_PUBLIC_APP_URL} \
    NEXT_PUBLIC_ROOT_DOMAIN=${NEXT_PUBLIC_ROOT_DOMAIN} \
    NEXT_PUBLIC_SUPABASE_URL=${NEXT_PUBLIC_SUPABASE_URL} \
    NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY=${NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY} \
    NEXT_PUBLIC_DEV_EMAIL_LINKS=${NEXT_PUBLIC_DEV_EMAIL_LINKS} \
    NEXT_PUBLIC_CHRISTMAS_THEME=${NEXT_PUBLIC_CHRISTMAS_THEME}

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

# No database is needed at build time — verified: `next build` succeeds with
# DATABASE_URL unset. Schema migrations run when the container starts.
RUN npm run build

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app /app
EXPOSE 3000

# Migrations and the admin bootstrap are idempotent (schema_migrations table +
# "skip when an admin exists"), so this is safe on every container start.
CMD ["sh", "-c", "npx tsx scripts/migrate.ts && npx tsx scripts/bootstrap-admin.ts && npm start"]
