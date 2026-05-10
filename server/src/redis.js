import { createClient } from "redis";

const redisHost = process.env.REDIS_HOST || "localhost";
const redisPort = process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 6379;

export const redisClient = createClient({
  socket: {
    host: redisHost,
    port: redisPort
  }
});

export const pubClient = createClient({
  socket: {
    host: redisHost,
    port: redisPort
  }
});

export const subClient = createClient({
  socket: {
    host: redisHost,
    port: redisPort
  }
});

await redisClient.connect();
await pubClient.connect();
await subClient.connect();

console.log(`Redis connected to ${redisHost}:${redisPort}`);

