FROM node:20-alpine

# Set working directory
WORKDIR /app

# Install dependencies
COPY package*.json ./
RUN npm install

# Copy all project files
COPY . .

# Expose dev port
EXPOSE 3355

# Run in dev mode using tsx
CMD ["npm", "run", "dev"]
