import type { EmailStatus } from '../types';

const colors: Record<EmailStatus, string> = {
  scheduled: 'bg-orange-100 text-orange-700',
  sending: 'bg-blue-100 text-blue-700',
  sent: 'bg-green-100 text-green-700',
  failed: 'bg-red-100 text-red-700',
};

export default function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <span className={`rounded-full px-3 py-1 text-xs font-medium capitalize ${colors[status]}`}>{status}</span>
  );
}
