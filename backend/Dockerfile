FROM node:20-alpine

WORKDIR /app

# Install dependencies
COPY package.json ./
RUN npm install --production

# Copy source
COPY src ./src

# Create logs directory
RUN mkdir -p logs

# Run migrations on start
CMD ["sh", "-c", "node src/config/migrate.js && node src/server.js"]

EXPOSE 5000
