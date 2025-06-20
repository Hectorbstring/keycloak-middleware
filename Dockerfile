# Stage 1: Build
FROM node:20-alpine AS build

# Set workdir and copy files
WORKDIR /app
COPY package*.json ./
RUN npm install

COPY . .

# Optional: generate prisma client before build
RUN npm run prisma:generate

# Compile TypeScript to JS
RUN npm run build

# Stage 2: Production
FROM node:22-alpine
WORKDIR /app

COPY --from=build /app /app

# Install only production dependencies
RUN npm ci --omit=dev

# Environment variables, if needed
ENV NODE_ENV=production

EXPOSE 3355

# Run compiled ESM module
CMD ["node", "--no-warnings", "--loader", "ts-node/esm", "dist/server.js"]
