# Multi-stage Dockerfile for LumiiRing Node.js Backend

# Stage 1: Install production dependencies
FROM node:20-alpine AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 2: Production runner stage
FROM node:20-alpine AS runner
RUN apk add --no-cache libc6-compat ffmpeg

WORKDIR /app

# Set default production environment variables
ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

# Copy node_modules from deps stage
COPY --from=deps /app/node_modules ./node_modules

# Copy package.json and backend source code
COPY package.json ./
COPY src ./src

# Ensure non-root ownership for security and temp file writes
RUN chown -R node:node /app
USER node

EXPOSE 4000

# Start the application using existing startup command
CMD ["node", "src/index.js"]
