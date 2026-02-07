import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Login } from './components/Login';
import { Signup } from './components/Signup';
const Home = lazy(() => import('./components/Home'));
import { User } from './services/api';
import { Toaster } from './components/ui/sonner';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showSignup, setShowSignup] = useState(false);
  const [showLogin, setShowLogin] = useState(true); // show login first by default

  
  // Check for existing session on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    
    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
        setShowLogin(false);
      } catch (error) {
        console.error('Failed to parse stored user:', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }, []);

  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    setShowLogin(false);
    setShowSignup(false);
  };

  const handleSignup = (signedUpUser: User) => {
    setUser(signedUpUser);
    setShowSignup(false);
    setShowLogin(false);
  };

  const handleLogout = () => {
    // clear session and show login
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setShowLogin(true);
  };

  if (!user) {
    // Force users to authenticate first (show login or signup)
    if (showSignup) {
      return (
        <>
          <Signup onSignup={handleSignup} onSwitchToLogin={() => { setShowSignup(false); setShowLogin(true); }} />
          <Toaster />
        </>
      );
    }

    return (
      <>
        <Login onLogin={handleLogin} onSwitchToSignup={() => { setShowLogin(false); setShowSignup(true); }} />
        <Toaster />
      </>
    );
  }

  // Authenticated: show the main screen (upload/analyze)
  return (
    <>
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center">Loading…</div>}>
        <Home user={user!} onLogout={handleLogout} />
      </Suspense>
      <Toaster />
    </>
  );
}
