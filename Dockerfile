# Etapa 1: build
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# Etapa 2: produção
FROM node:20-alpine
WORKDIR /app
COPY --from=build /app /app
ENV NODE_ENV=production
RUN npm ci --omit=dev
EXPOSE 3355

# Use node instead of npm run dev (safer in containers)
CMD ["node", "dist/main.js"]