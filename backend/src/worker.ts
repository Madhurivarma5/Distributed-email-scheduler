import { Worker, Job, DelayedError } from 'bullmq';
import { redis, EMAIL_QUEUE } from './queue';
import { db, initDb } from './db';
import { config } from './config';
import { sendMail } from './services/mailer';
import { indexEmail } from './services/search';
import { tryReserveSlot, shouldNotifyLimitHit, nextHourStart } from './services/rateLimiter';
import { notifySlack } from './services/slack';

interface EmailJobData {
  emailId: string;
}

async function processEmail(job: Job<EmailJobData>, token?: string) {
  const { rows } = await db.query('SELECT * FROM emails WHERE id = $1', [job.data.emailId]);
  const email = rows[0];

  // 1. Idempotency: never send an email twice
  if (!email || email.status !== 'scheduled') {
    console.log(`Skipping ${job.data.emailId} (status: ${email?.status ?? 'missing'})`);
    return;
  }

  // 2. Hourly rate limit per sender (Redis counter, safe across workers)
  const allowed = await tryReserveSlot(email.sender);
  if (!allowed) {
    console.log(`⏳ Hourly limit hit for ${email.sender} → moving ${email.recipient} to next hour`);
    if (await shouldNotifyLimitHit(email.sender)) {
      await notifySlack(
        email.user_email,
        `:warning: Hourly limit of ${config.maxPerHourPerSender} emails reached for sender ${email.sender}. Remaining emails were moved to the next hour.`
      );
    }
    // Move to next hour window (+ small offset keeps original order roughly)
    const runAt = nextHourStart() + (job.opts.delay ?? 0) % 60000;
    await db.query('UPDATE emails SET scheduled_at = $2 WHERE id = $1', [email.id, new Date(runAt)]);
    await job.moveToDelayed(runAt, token);
    throw new DelayedError(); // tells BullMQ: not failed, just delayed
  }

  // 3. Atomically claim the email so parallel workers can't both send it
  const claim = await db.query(
    `UPDATE emails SET status = 'sending' WHERE id = $1 AND status = 'scheduled' RETURNING id`,
    [email.id]
  );
  if (claim.rowCount === 0) return;

  // 4. Send
  try {
    await sendMail({ from: email.sender, to: email.recipient, subject: email.subject, body: email.body });
    const { rows: updated } = await db.query(
      `UPDATE emails SET status = 'sent', sent_at = NOW() WHERE id = $1 RETURNING *`,
      [email.id]
    );
    await indexEmail(updated[0]);
  } catch (err) {
    const { rows: updated } = await db.query(
      `UPDATE emails SET status = 'failed', error = $2 WHERE id = $1 RETURNING *`,
      [email.id, (err as Error).message]
    );
    await indexEmail(updated[0]);
    console.error(`❌ Failed to send ${email.id}:`, (err as Error).message);
  }
}

async function main() {
  await initDb();

  // Recovery: emails stuck in 'sending' because the worker crashed mid-send
  await db.query(`UPDATE emails SET status = 'scheduled' WHERE status = 'sending'`);

  const worker = new Worker<EmailJobData>(EMAIL_QUEUE, processEmail, {
    connection: redis,
    concurrency: config.concurrency,
    // Minimum delay between sends: at most 1 email per MIN_DELAY_BETWEEN_SENDS_MS
    limiter: { max: 1, duration: config.minDelayMs },
  });

  worker.on('ready', () =>
    console.log(
      `👷 Worker ready | concurrency=${config.concurrency} | minDelay=${config.minDelayMs}ms | maxPerHourPerSender=${config.maxPerHourPerSender}`
    )
  );
  worker.on('failed', (job, err) => console.error(`Job ${job?.id} failed:`, err.message));

  // Graceful shutdown: finish current jobs, then exit
  const shutdown = async () => {
    console.log('Shutting down worker...');
    await worker.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});