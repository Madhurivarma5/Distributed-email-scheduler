import type { Email, TabKey } from '../types';
import { formatDateTime } from '../lib/format';
import StatusBadge from './StatusBadge';
import Spinner from './ui/Spinner';
import EmptyState from './ui/EmptyState';

interface EmailTableProps {
  emails: Email[];
  loading: boolean;
  type: TabKey;
}

export default function EmailTable({ emails, loading, type }: EmailTableProps) {
  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );
  }

  if (emails.length === 0) {
    return type === 'scheduled' ? (
      <EmptyState title="No scheduled emails" description="Click “Compose” to schedule your first campaign." />
    ) : (
      <EmptyState title="No sent emails yet" description="Emails will appear here once they are sent." />
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="border-b text-xs uppercase text-gray-500">
          <tr>
            <th className="px-4 py-3">Email</th>
            <th className="px-4 py-3">Subject</th>
            <th className="px-4 py-3">{type === 'scheduled' ? 'Scheduled time' : 'Sent time'}</th>
            <th className="px-4 py-3">Status</th>
          </tr>
        </thead>
        <tbody>
          {emails.map((e) => (
            <tr key={e.id} className="border-b last:border-0 hover:bg-gray-50">
              <td className="px-4 py-3 font-medium">{e.recipient}</td>
              <td className="max-w-xs truncate px-4 py-3 text-gray-600">{e.subject}</td>
              <td className="px-4 py-3 text-gray-600">
                {formatDateTime(type === 'scheduled' ? e.scheduled_at : e.sent_at)}
              </td>
              <td className="px-4 py-3" title={e.error ?? ''}>
                <StatusBadge status={e.status} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
