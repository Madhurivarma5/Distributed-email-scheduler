import type { User } from '../types';
import Button from './ui/Button';

interface HeaderProps {
  user: User;
  slackConnected: boolean;
  onConnectSlack: () => void;
  onDisconnectSlack: () => void;
  onLogout: () => void;
}

export default function Header({ user, slackConnected, onConnectSlack, onDisconnectSlack, onLogout }: HeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 border-b bg-white px-6 py-3">
      <div className="text-xl font-bold">
        Reach<span className="text-green-600">Inbox</span>
      </div>
      <div className="flex items-center gap-3">
        {slackConnected ? (
          <Button variant="secondary" onClick={onDisconnectSlack}>
            ✅ Slack connected · Disconnect
          </Button>
        ) : (
          <Button variant="secondary" onClick={onConnectSlack}>
            Connect Slack
          </Button>
        )}
        <div className="flex items-center gap-3">
          <img src={user.picture} alt={user.name} className="h-9 w-9 rounded-full" referrerPolicy="no-referrer" />
          <div className="hidden leading-tight sm:block">
            <p className="text-sm font-medium">{user.name}</p>
            <p className="text-xs text-gray-500">{user.email}</p>
          </div>
        </div>
        <Button variant="ghost" onClick={onLogout}>
          Logout
        </Button>
      </div>
    </header>
  );
}
