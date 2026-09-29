import { Client } from '@elastic/elasticsearch';
import { config } from '../config';

const es = new Client({ node: config.esUrl });
const INDEX = 'emails';

export interface EmailDoc {
  id: string;
  user_email: string;
  recipient: string;
  subject: string;
  body: string;
  status: string;
  scheduled_at: string | Date;
  sent_at?: string | Date | null;
}

// Search is "best effort": if ES is down, scheduling/sending still works
export async function indexEmail(doc: EmailDoc) {
  try {
    await es.index({ index: INDEX, id: doc.id, document: doc });
  } catch (err) {
    console.error('ES index failed:', (err as Error).message);
  }
}

export async function searchEmails(userEmail: string, q: string) {
  const res = await es.search({
    index: INDEX,
    size: 50,
    query: {
      bool: {
        must: [{ multi_match: { query: q, fields: ['recipient', 'subject', 'body'], fuzziness: 'AUTO' } }],
        filter: [{ term: { 'user_email.keyword': userEmail } }],
      },
    },
  });
  return res.hits.hits.map((h) => h._source);
}