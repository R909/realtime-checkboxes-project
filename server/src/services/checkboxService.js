import { redisClient } from "../redis.js";

const KEY = "checkboxes";

export async function toggleCheckbox(id) {
  const current = await redisClient.getBit(KEY, id);

  const next = current ? 0 : 1;

  await redisClient.setBit(KEY, id, next);

  return next;
}

export async function getInitialState(total = 2500) {
  const result = [];

  for (let i = 0; i < total; i++) {
    const bit = await redisClient.getBit(KEY, i);

    result.push(bit);
  }

  return result;
}
