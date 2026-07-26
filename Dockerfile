# Multi-stage Dockerfile for LumiiRing Backend (Workspace Root Context)
# Used by Render when Docker build context is set to project root (.)

# Stage 1: Install production dependencies
FROM node:22-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: Production runner stage
FROM node:22-alpine AS runner
RUN apk add --no-cache libc6-compat

WORKDIR /app

# Set default production environment variables
ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

# Copy node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy backend package.json and source code from backend directory
COPY backend/package.json ./
COPY backend/src ./src

# Ensure non-root ownership for security
RUN chown -R node:node /app
USER node

EXPOSE 4000

# Start backend using Express entry point
CMD ["node", "src/index.js"]
