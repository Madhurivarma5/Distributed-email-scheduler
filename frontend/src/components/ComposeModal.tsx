import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import toast from 'react-hot-toast';
import Modal from './ui/Modal';
import Input from './ui/Input';
import Button from './ui/Button';
import { parseEmails } from '../lib/parseEmails';
import { scheduleEmails } from '../lib/api';

interface ComposeModalProps {
  open: boolean;
  userEmail: string;
  onClose: () => void;
  onScheduled: () => void;
}

// Default start time = 1 minute from now, in the format <input type="datetime-local"> expects
function defaultStart() {
  const d = new Date(Date.now() + 60_000);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export default function ComposeModal({ open, userEmail, onClose, onScheduled }: ComposeModalProps) {
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [recipients, setRecipients] = useState<string[]>([]);
  const [fileName, setFileName] = useState('');
  const [startTime, setStartTime] = useState(defaultStart);
  const [delaySec, setDelaySec] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(50);
  const [submitting, setSubmitting] = useState(false);

    // Refresh the default start time every time the modal opens
  useEffect(() => {
    if (open) setStartTime(defaultStart());
  }, [open]);
  
  const handleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const emails = parseEmails(await file.text());
    setRecipients(emails);
    setFileName(file.name);
    if (emails.length === 0) toast.error('No email addresses found in that file');
  };

  const reset = () => {
    setSubject('');
    setBody('');
    setRecipients([]);
    setFileName('');
    setStartTime(defaultStart());
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (recipients.length === 0) return toast.error('Please upload a file with email leads');

    setSubmitting(true);
    try {
      const res = await scheduleEmails({
        userEmail,
        subject,
        body,
        recipients,
        startTime: new Date(startTime).toISOString(),
        delayBetweenMs: delaySec * 1000,
        hourlyLimit,
      });
      toast.success(`${res.count} emails scheduled`);
      reset();
      onScheduled();
      onClose();
    } catch {
      toast.error('Failed to schedule emails. Is the backend running?');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} title="Compose New Email" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} required />

        <label className="block">
          <span className="mb-1 block text-sm font-medium text-gray-700">Body</span>
          <textarea
            className="h-32 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm outline-none focus:border-green-600 focus:ring-1 focus:ring-green-600"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
        </label>

        <div>
          <span className="mb-1 block text-sm font-medium text-gray-700">Email leads (CSV / TXT)</span>
          <label className="flex cursor-pointer items-center justify-between rounded-lg border border-dashed border-gray-300 px-4 py-3 text-sm hover:border-green-600">
            <span className="text-gray-600">{fileName || 'Click to upload a file'}</span>
            {recipients.length > 0 && (
              <span className="rounded-full bg-green-100 px-3 py-1 text-xs font-medium text-green-700">
                {recipients.length} emails detected
              </span>
            )}
            <input type="file" accept=".csv,.txt" className="hidden" onChange={handleFile} />
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input
            label="Start time"
            type="datetime-local"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            required
          />
          <Input
            label="Delay between emails (sec)"
            type="number"
            min={1}
            value={delaySec}
            onChange={(e) => setDelaySec(Number(e.target.value))}
          />
          <Input
            label="Hourly limit"
            type="number"
            min={1}
            value={hourlyLimit}
            onChange={(e) => setHourlyLimit(Number(e.target.value))}
          />
        </div>

        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            Schedule
          </Button>
        </div>
      </form>
    </Modal>
  );
}
