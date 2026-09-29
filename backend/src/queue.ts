import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import { config } from './config';

// BullMQ needs maxRetriesPerRequest: null for workers
export const redis = new IORedis(config.redisUrl, { maxRetriesPerRequest: null });

export const EMAIL_QUEUE = 'emails';

export const emailQueue = new Queue(EMAIL_QUEUE, { connection: redis });