import { useCallback, useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import type { Email, TabKey, User } from '../types';
import { disconnectSlack, fetchEmails, getSlackStatus, searchEmails, slackConnectUrl } from '../lib/api';
import Header from '../components/Header';
import EmailTable from '../components/EmailTable';
import ComposeModal from '../components/ComposeModal';
import Button from '../components/ui/Button';

interface DashboardPageProps {
  user: User;
  onLogout: () => void;
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'scheduled', label: 'Scheduled Emails' },
  { key: 'sent', label: 'Sent Emails' },
];

export default function DashboardPage({ user, onLogout }: DashboardPageProps) {
  const [tab, setTab] = useState<TabKey>('scheduled');
  const [emails, setEmails] = useState<Email[]>([]);
  const [loading, setLoading] = useState(true);
  const [composeOpen, setComposeOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [slackConnected, setSlackConnected] = useState(false);

  const load = useCallback(
    async (showSpinner = true) => {
      if (showSpinner) setLoading(true);
      try {
        const data = search.trim()
          ? (await searchEmails(user.email, search.trim())).filter((e) =>
              tab === 'sent' ? ['sent', 'failed'].includes(e.status) : ['scheduled', 'sending'].includes(e.status)
            )
          : await fetchEmails(user.email, tab);
        setEmails(data);
      } catch {
        toast.error('Could not load emails');
      } finally {
        setLoading(false);
      }
    },
    [user.email, tab, search]
  );

  // Load when tab/search changes, then auto-refresh every 5s
  useEffect(() => {
    load();
    const id = setInterval(() => load(false), 5000);
    return () => clearInterval(id);
  }, [load]);

  // Slack status + handle redirect back from Slack OAuth
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const slack = params.get('slack');
    if (slack === 'connected') toast.success('Slack connected!');
    if (slack === 'error') toast.error('Slack connection failed');
    if (slack) window.history.replaceState({}, '', '/');

    getSlackStatus(user.email)
      .then((s) => setSlackConnected(s.connected))
      .catch(() => setSlackConnected(false));
  }, [user.email]);

  const handleDisconnectSlack = async () => {
    await disconnectSlack(user.email);
    setSlackConnected(false);
    toast.success('Slack disconnected');
  };

  return (
    <div className="min-h-screen">
      <Header
        user={user}
        slackConnected={slackConnected}
        onConnectSlack={() => (window.location.href = slackConnectUrl(user.email))}
        onDisconnectSlack={handleDisconnectSlack}
        onLogout={onLogout}
      />

      <main className="mx-auto max-w-6xl p-6">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2 rounded-full bg-gray-200 p-1">
            {TABS.map((t) => (
              <button
                key={t.key}
                onClick={() => setTab(t.key)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  tab === t.key ? 'bg-white shadow' : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <input
              placeholder="Search emails..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="rounded-full border border-gray-300 px-4 py-2 text-sm outline-none focus:border-green-600"
            />
            <Button onClick={() => setComposeOpen(true)}>+ Compose New Email</Button>
          </div>
        </div>

        <div className="rounded-2xl border bg-white">
          <EmailTable emails={emails} loading={loading} type={tab} />
        </div>
      </main>

      <ComposeModal
        open={composeOpen}
        userEmail={user.email}
        onClose={() => setComposeOpen(false)}
        onScheduled={() => load()}
      />
    </div>
  );
}
