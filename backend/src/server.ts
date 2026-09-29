import express from 'express';
import cors from 'cors';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';
import { config } from './config';
import { initDb } from './db';
import { emailQueue } from './queue';
import emailRoutes from './routes/emails';
import slackRoutes from './routes/slack';

async function main() {
  await initDb();

  const app = express();
  app.use(cors({ origin: config.frontendUrl }));
  app.use(express.json({ limit: '5mb' }));

  // Live BullMQ dashboard at http://localhost:4000/admin/queues
  const serverAdapter = new ExpressAdapter();
  serverAdapter.setBasePath('/admin/queues');
  createBullBoard({ queues: [new BullMQAdapter(emailQueue)], serverAdapter });
  app.use('/admin/queues', serverAdapter.getRouter());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/emails', emailRoutes);
  app.use('/api/slack', slackRoutes);

  app.listen(config.port, () => {
    console.log(`🚀 API running on http://localhost:${config.port}`);
    console.log(`📊 Queue dashboard: http://localhost:${config.port}/admin/queues`);
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});