import { Router } from 'express';
import { randomUUID } from 'crypto';
import { db } from '../db';
import { emailQueue } from '../queue';
import { pickSender } from '../services/mailer';
import { indexEmail, searchEmails } from '../services/search';

const router = Router();

interface ScheduleBody {
  userEmail: string;
  subject: string;
  body: string;
  recipients: string[];
  startTime: string; // ISO date string
  delayBetweenMs?: number;
  hourlyLimit?: number;
}

// POST /api/emails/schedule
router.post('/schedule', async (req, res) => {
  try {
    const { userEmail, subject, body, recipients, startTime, delayBetweenMs = 2000, hourlyLimit } =
      req.body as ScheduleBody;

    if (!userEmail || !subject || !body || !Array.isArray(recipients) || recipients.length === 0) {
      return res.status(400).json({ error: 'userEmail, subject, body and recipients are required' });
    }

    const start = startTime ? new Date(startTime).getTime() : Date.now();
    if (Number.isNaN(start)) return res.status(400).json({ error: 'Invalid startTime' });

    // If the user set an hourly limit, spread emails so we never exceed it
    const gap = Math.max(delayBetweenMs, hourlyLimit ? Math.ceil(3600000 / hourlyLimit) : 0);

    const created = [];
    for (let i = 0; i < recipients.length; i++) {
      const id = randomUUID();
      const sender = pickSender(i); // round-robin across Ethereal senders
      const scheduledAt = new Date(start + i * gap);

      const { rows } = await db.query(
        `INSERT INTO emails (id, user_email, recipient, subject, body, sender, scheduled_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
        [id, userEmail, recipients[i].trim(), subject, body, sender, scheduledAt]
      );

      // jobId = email id -> BullMQ ignores duplicates (idempotency)
      await emailQueue.add(
        'send-email',
        { emailId: id },
        {
          jobId: id,
          delay: Math.max(0, scheduledAt.getTime() - Date.now()),
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
        }
      );

      await indexEmail(rows[0]);
      created.push(rows[0]);
    }

    res.status(201).json({ count: created.length, emails: created });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to schedule emails' });
  }
});

// GET /api/emails?userEmail=...&type=scheduled|sent
router.get('/', async (req, res) => {
  const { userEmail, type } = req.query as { userEmail?: string; type?: string };
  if (!userEmail) return res.status(400).json({ error: 'userEmail is required' });

  const statuses = type === 'sent' ? ['sent', 'failed'] : ['scheduled', 'sending'];
  const orderBy = type === 'sent' ? 'sent_at DESC NULLS LAST' : 'scheduled_at ASC';

  const { rows } = await db.query(
    `SELECT id, recipient, subject, sender, status, scheduled_at, sent_at, error
     FROM emails WHERE user_email = $1 AND status = ANY($2) ORDER BY ${orderBy} LIMIT 500`,
    [userEmail, statuses]
  );
  res.json(rows);
});

// GET /api/emails/search?userEmail=...&q=...
router.get('/search', async (req, res) => {
  const { userEmail, q } = req.query as { userEmail?: string; q?: string };
  if (!userEmail || !q) return res.status(400).json({ error: 'userEmail and q are required' });
  try {
    res.json(await searchEmails(userEmail, q));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Search failed' });
  }
});

export default router;