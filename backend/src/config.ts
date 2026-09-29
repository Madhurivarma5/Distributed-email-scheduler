import dotenv from 'dotenv';
dotenv.config();

export interface Sender {
  user: string;
  pass: string;
}

export const config = {
  port: Number(process.env.PORT || 4000),
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL!,
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  esUrl: process.env.ES_URL || 'http://localhost:9200',
  concurrency: Number(process.env.WORKER_CONCURRENCY || 5),
  minDelayMs: Number(process.env.MIN_DELAY_BETWEEN_SENDS_MS || 2000),
  maxPerHourPerSender: Number(process.env.MAX_EMAILS_PER_HOUR_PER_SENDER || 50),
  senders: JSON.parse(process.env.SENDERS || '[]') as Sender[],
  slack: {
    clientId: process.env.SLACK_CLIENT_ID || '',
    clientSecret: process.env.SLACK_CLIENT_SECRET || '',
    redirectUri: process.env.SLACK_REDIRECT_URI || '',
  },
};