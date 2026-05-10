import { redisClient } from "../redis.js";

export async function socketRateLimit(userId) {
  const key = `rate:${userId}`;

  const count = await redisClient.incr(key);

  if (count === 1) {
    await redisClient.expire(key, 10);
  }

  return count <= 20;
}
