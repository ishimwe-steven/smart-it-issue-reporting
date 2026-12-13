
# Use Node.js 24 as the base image
FROM node:24-bookworm-slim

# Set the application working directory
WORKDIR /app

# Configure the application environment
ENV NODE_ENV=production
ENV PORT=3000
ENV DB_PATH=/app/data/issues.db

# Copy dependency configuration
COPY package.json package-lock.json ./

# Install production dependencies
RUN npm ci --omit=dev

# Copy application source code
COPY src/ ./src/
COPY public/ ./public/

# Prepare persistent database storage
RUN mkdir -p /app/data \
    && chown -R node:node /app

# Run the application as a non-root user
USER node

# Expose the application port
EXPOSE 3000

# Configure container health monitoring
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD node -e "fetch('http://127.0.0.1:3000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Start the application
CMD ["node", "src/server.js"]
