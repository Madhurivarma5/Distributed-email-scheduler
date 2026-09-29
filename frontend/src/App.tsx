import { useState } from 'react';
import type { User } from './types';
import { clearUser, loadUser, saveUser } from './lib/auth';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';

export default function App() {
  const [user, setUser] = useState<User | null>(loadUser);

  const handleLogin = (u: User) => {
    saveUser(u);
    setUser(u);
  };

  const handleLogout = () => {
    clearUser();
    setUser(null);
  };

  return user ? <DashboardPage user={user} onLogout={handleLogout} /> : <LoginPage onLogin={handleLogin} />;
}
