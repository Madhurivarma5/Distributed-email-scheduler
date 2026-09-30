import axios from 'axios';
import { db } from '../db';

export async function saveSlackConnection(userEmail: string, webhookUrl: string, channel?: string) {
  await db.query(
    `INSERT INTO slack_connections (user_email, webhook_url, channel)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_email) DO UPDATE SET webhook_url = EXCLUDED.webhook_url, channel = EXCLUDED.channel`,
    [userEmail, webhookUrl, channel ?? null]
  );
}

export async function removeSlackConnection(userEmail: string) {
  await db.query('DELETE FROM slack_connections WHERE user_email = $1', [userEmail]);
}

export async function getSlackConnection(userEmail: string) {
  const { rows } = await db.query('SELECT * FROM slack_connections WHERE user_email = $1', [userEmail]);
  return rows[0] as { user_email: string; webhook_url: string; channel: string | null } | undefined;
}

// If the user never connected Slack, we just skip. Never crash the worker.
export async function notifySlack(userEmail: string, text: string) {
  try {
    const conn = await getSlackConnection(userEmail);
     if (!conn) {
      console.log(`Slack not connected for ${userEmail}, skipping notification`);
      return;
    }
    await axios.post(conn.webhook_url, { text });
    console.log(`🔔 Slack notified for ${userEmail}`);
  } catch (err) {
    console.error('Slack notify failed:', (err as Error).message);
  }
}