import { jwtDecode } from 'jwt-decode';
import type { User } from '../types';

const KEY = 'reachinbox_user';

interface GoogleIdToken {
  name: string;
  email: string;
  picture: string;
}

export function userFromCredential(credential: string): User {
  const { name, email, picture } = jwtDecode<GoogleIdToken>(credential);
  return { name, email, picture };
}

export function saveUser(user: User) {
  localStorage.setItem(KEY, JSON.stringify(user));
}

export function loadUser(): User | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function clearUser() {
  localStorage.removeItem(KEY);
}
