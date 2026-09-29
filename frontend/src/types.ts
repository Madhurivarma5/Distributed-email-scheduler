export interface User {
  name: string;
  email: string;
  picture: string;
}

export type EmailStatus = 'scheduled' | 'sending' | 'sent' | 'failed';

export interface Email {
  id: string;
  recipient: string;
  subject: string;
  sender: string;
  status: EmailStatus;
  scheduled_at: string;
  sent_at: string | null;
  error: string | null;
}

export interface SchedulePayload {
  userEmail: string;
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delayBetweenMs: number;
  hourlyLimit: number;
}

export interface ScheduleResponse {
  count: number;
}

export type TabKey = 'scheduled' | 'sent';
