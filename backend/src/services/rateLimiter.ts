import { redis } from '../queue';
import { config } from '../config';

const HOUR_MS = 60 * 60 * 1000;

export function currentHourWindow(now = Date.now()) {
  return Math.floor(now / HOUR_MS);
}

export function nextHourStart(now = Date.now()) {
  return (currentHourWindow(now) + 1) * HOUR_MS;
}

/**
 * Tries to reserve one send slot for this sender in the current hour.
 * Uses a Redis counter keyed by sender + hour, so it works across
 * many workers / server instances (INCR is atomic).
 */
export async function tryReserveSlot(sender: string): Promise<boolean> {
  const key = `ratelimit:${sender}:${currentHourWindow()}`;
  const count = await redis.incr(key);
  if (count === 1) await redis.expire(key, 60 * 60 + 60);
  if (count > config.maxPerHourPerSender) {
    await redis.decr(key); // give the slot back, we didn't use it
    return false;
  }
  return true;
}

/** Returns true only the FIRST time the limit is hit for this sender in this hour */
export async function shouldNotifyLimitHit(sender: string): Promise<boolean> {
  const key = `ratelimit-notified:${sender}:${currentHourWindow()}`;
  const res = await redis.set(key, '1', 'EX', 60 * 60 + 60, 'NX');
  return res === 'OK';
}