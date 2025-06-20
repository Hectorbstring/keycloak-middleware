# Etapa 1: build
FROM node:20-alpine as build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .

# Etapa 2: produção
FROM node:20-alpine
WORKDIR /app
COPY --from=build /app /app
RUN npm install --omit=dev
EXPOSE 3355
CMD ["npm", "run", "dev"]
