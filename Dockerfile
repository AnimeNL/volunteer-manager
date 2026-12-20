# syntax=docker/dockerfile:1

# ============================================
# Stage 1: Dependencies Installation Stage
# ============================================

ARG NODE_VERSION=26.15.1-slim@sha256:733cc443cf6497f7bbaa3e522c0367f36a806b53713eae68cbc28bfbc5e8849b

FROM node:${NODE_VERSION} AS dependencies

# Install Git, to be able to authenticate when fetching the source tree
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
  apt-get update && apt-get install -y --no-install-recommends git ca-certificates

# Set working directory
WORKDIR /app

# Copy package-related files first to leverage Docker's caching mechanism
COPY package.json package-lock.json ./

# Install project dependencies with frozen lockfile for reproducible builds
RUN --mount=type=secret,id=GH_TOKEN \
    --mount=type=cache,target=/root/.npm \
  if [ -s /run/secrets/GH_TOKEN ]; then \
    export GIT_CONFIG_COUNT=1 \
           GIT_CONFIG_KEY_0="url.https://x-access-token:$(cat /run/secrets/GH_TOKEN)@github.com/.insteadOf" \
           GIT_CONFIG_VALUE_0="https://git@github.com/"; \
  fi && \
  npm ci --no-audit --no-fund --ignore-scripts

# ============================================
# Stage 2: Build Next.js application in standalone mode
# ============================================

FROM node:${NODE_VERSION} AS builder

# Set working directory
WORKDIR /app

# Copy project dependencies from dependencies stage
COPY --from=dependencies /app/node_modules ./node_modules

# Copy application source code
COPY . .

ENV NODE_ENV=production
ENV NEXT_BUILD_STANDALONE=1

ARG APP_ANALYTICS
ARG NEXT_PUBLIC_MUI_LICENSE_KEY

# Build Next.js application
RUN --mount=type=secret,id=APP_ANALYTICS \
    --mount=type=secret,id=NEXT_PUBLIC_MUI_LICENSE_KEY \
    --mount=type=cache,target=/app/.next/cache \
  for var in APP_ANALYTICS NEXT_PUBLIC_MUI_LICENSE_KEY; do \
    if [ -s "/run/secrets/${var}" ]; then \
      export "${var}=$(cat "/run/secrets/${var}")"; \
    fi; \
  done && \
  npm run build

# ============================================
# Stage 3: Run Next.js application
# ============================================

FROM node:${NODE_VERSION} AS runner

# Install curl for lightweight container healthchecks (cached across code rebuilds)
RUN --mount=type=cache,target=/var/cache/apt,sharing=locked \
    --mount=type=cache,target=/var/lib/apt/lists,sharing=locked \
  apt-get update && apt-get install -y --no-install-recommends curl

# Set working directory
WORKDIR /app

# Set production environment variables
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Copy production assets
COPY --from=builder --chown=node:node /app/public ./public

# Set the correct permission for prerender cache
RUN mkdir -p .next && chown node:node .next

# Automatically leverage output traces to reduce image size
# https://nextjs.org/docs/advanced-features/output-file-tracing
COPY --from=builder --chown=node:node /app/.next/standalone ./
COPY --from=builder --chown=node:node /app/.next/static ./.next/static

# Switch to non-root user for security best practices
USER node

# Expose port 3000 to allow HTTP traffic
EXPOSE 3000

# Verify the standalone server responds cleanly on /statusz
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s --retries=3 \
  CMD ["curl", "-fsS", "http://127.0.0.1:3000/statusz"]

# Start Next.js standalone server
CMD ["node", "server.js"]
