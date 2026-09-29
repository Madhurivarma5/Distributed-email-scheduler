import { GoogleLogin } from '@react-oauth/google';
import toast from 'react-hot-toast';
import type { User } from '../types';
import { userFromCredential } from '../lib/auth';

interface LoginPageProps {
  onLogin: (user: User) => void;
}

export default function LoginPage({ onLogin }: LoginPageProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100 p-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-lg">
        <h1 className="mb-1 text-2xl font-bold">
          Reach<span className="text-green-600">Inbox</span>
        </h1>
        <p className="mb-8 text-sm text-gray-500">Login to schedule your email campaigns</p>
        <div className="flex justify-center">
          <GoogleLogin
            onSuccess={(res) => {
              if (res.credential) onLogin(userFromCredential(res.credential));
            }}
            onError={() => toast.error('Google login failed')}
          />
        </div>
      </div>
    </div>
  );
}
