import { Router } from 'express';
import axios from 'axios';
import { config } from '../config';
import { saveSlackConnection, removeSlackConnection, getSlackConnection } from '../services/slack';

const router = Router();

// Step 1: frontend sends user here -> we redirect to Slack's OAuth page
router.get('/connect', (req, res) => {
  const userEmail = String(req.query.userEmail || '');
  if (!userEmail) return res.status(400).send('userEmail is required');

  const url = new URL('https://slack.com/oauth/v2/authorize');
  url.searchParams.set('client_id', config.slack.clientId);
  url.searchParams.set('scope', 'incoming-webhook');
  url.searchParams.set('redirect_uri', config.slack.redirectUri);
  url.searchParams.set('state', userEmail); // tells us who is connecting
  res.redirect(url.toString());
});

// Step 2: Slack redirects back here with a code -> exchange for a webhook URL
router.get('/callback', async (req, res) => {
  const code = String(req.query.code || '');
  const userEmail = String(req.query.state || '');
  if (!code || !userEmail) return res.redirect(`${config.frontendUrl}/?slack=error`);

  try {
    const params = new URLSearchParams({
      code,
      client_id: config.slack.clientId,
      client_secret: config.slack.clientSecret,
      redirect_uri: config.slack.redirectUri,
    });
    const { data } = await axios.post('https://slack.com/api/oauth.v2.access', params);
    if (!data.ok) throw new Error(data.error);

    await saveSlackConnection(userEmail, data.incoming_webhook.url, data.incoming_webhook.channel);
    res.redirect(`${config.frontendUrl}/?slack=connected`);
  } catch (err) {
    console.error('Slack OAuth failed:', (err as Error).message);
    res.redirect(`${config.frontendUrl}/?slack=error`);
  }
});

router.get('/status', async (req, res) => {
  const conn = await getSlackConnection(String(req.query.userEmail || ''));
  res.json({ connected: !!conn, channel: conn?.channel ?? null });
});

router.post('/disconnect', async (req, res) => {
  await removeSlackConnection(req.body.userEmail);
  res.json({ connected: false });
});

export default router;