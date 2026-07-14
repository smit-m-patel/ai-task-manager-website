# Stage 1: Build dependencies
FROM node:18-alpine AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production

# Stage 2: Run image
FROM node:18-alpine
WORKDIR /app
COPY --from=builder /app/node_modules ./node_modules
COPY package*.json ./
COPY src/ ./src/
COPY public/ ./public/

# Set env
ENV NODE_ENV=production
ENV PORT=3000

# Use non-root node user
USER node

EXPOSE 3000
CMD ["node", "src/server.js"]
