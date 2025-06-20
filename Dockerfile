FROM node:22-alpine

# Install required system dependencies for Prisma
RUN apk add --no-cache openssl

# Set working directory
WORKDIR /app

# Copy package files and install all deps (including dev)
COPY package*.json ./
RUN npm install

# Copy all project files
COPY . .

# Ensure Prisma client is generated
RUN npx prisma generate

# Optional: Add .env if needed (or mount it in docker-compose)
# COPY .env .env

# Expose Fastify port
EXPOSE 3355

# Start in dev mode using tsx (ESM-aware)
CMD ["npm", "run", "dev"]
