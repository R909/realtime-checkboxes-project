FROM node:24-alpine

WORKDIR /app

COPY server/package*.json ./server/

RUN cd server && npm ci

# Copy the server source
COPY server ./server

# Run backend
EXPOSE 8081

CMD ["node", "server/src/server.js"]

