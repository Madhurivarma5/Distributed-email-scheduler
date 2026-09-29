import axios from 'axios';
import type { Email, SchedulePayload, ScheduleResponse, TabKey } from '../types';

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000';

const api = axios.create({ baseURL: `${API_URL}/api` });

export async function fetchEmails(userEmail: string, type: TabKey): Promise<Email[]> {
  const { data } = await api.get<Email[]>('/emails', { params: { userEmail, type } });
  return data;
}

export async function searchEmails(userEmail: string, q: string): Promise<Email[]> {
  const { data } = await api.get<Email[]>('/emails/search', { params: { userEmail, q } });
  return data;
}

export async function scheduleEmails(payload: SchedulePayload): Promise<ScheduleResponse> {
  const { data } = await api.post<ScheduleResponse>('/emails/schedule', payload);
  return data;
}

export async function getSlackStatus(userEmail: string): Promise<{ connected: boolean; channel: string | null }> {
  const { data } = await api.get('/slack/status', { params: { userEmail } });
  return data;
}

export async function disconnectSlack(userEmail: string): Promise<void> {
  await api.post('/slack/disconnect', { userEmail });
}

export function slackConnectUrl(userEmail: string) {
  return `${API_URL}/api/slack/connect?userEmail=${encodeURIComponent(userEmail)}`;
}
