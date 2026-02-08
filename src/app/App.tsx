import React, { useState, useEffect, lazy, Suspense } from 'react';
import { Login } from './components/Login';
import { Signup } from './components/Signup';
import { Landing } from './components/Landing';
const Home = lazy(() => import('./components/Home'));
import { User } from './services/api';
import { Toaster } from './components/ui/sonner';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showSignup, setShowSignup] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [showLanding, setShowLanding] = useState(true);
  const [signupOrigin, setSignupOrigin] = useState<'landing' | 'login'>('landing');

  
  // Check for existing session on mount
  // Always start without a current user on app load.
  useEffect(() => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setShowLogin(false);
    setShowSignup(false);
    setShowLanding(true);
  }, []);

  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
    setShowLogin(false);
    setShowSignup(false);
    setShowLanding(false);
  };

  const handleSignup = (signedUpUser: User) => {
    setUser(signedUpUser);
    setShowSignup(false);
    setShowLogin(false);
    setShowLanding(false);
  };

  const handleLogout = () => {
    // clear session and show login
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setShowLogin(true);
    setShowSignup(false);
    setShowLanding(false);
  };

  if (!user) {
    if (showLanding) {
      return (
        <>
          <Landing
            onLoginClick={() => { setShowLanding(false); setShowLogin(true); setShowSignup(false); }}
            onSignupClick={() => {
              setSignupOrigin('landing');
              setShowLanding(false);
              setShowSignup(true);
              setShowLogin(false);
            }}
          />
          <Toaster />
        </>
      );
    }

    // Force users to authenticate (show login or signup)
    if (showSignup) {
      return (
        <>
          <Signup
            onSignup={handleSignup}
            onSwitchToLogin={() => { setSignupOrigin('login'); setShowSignup(false); setShowLogin(true); }}
            onBack={() => {
              if (signupOrigin === 'login') {
                setShowSignup(false);
                setShowLogin(true);
                setShowLanding(false);
              } else {
                setShowSignup(false);
                setShowLogin(false);
                setShowLanding(true);
              }
            }}
          />
          <Toaster />
        </>
      );
    }

    return (
      <>
        <Login
          onLogin={handleLogin}
          onSwitchToSignup={() => { setSignupOrigin('login'); setShowLogin(false); setShowSignup(true); }}
          onBackToLanding={() => { setShowLogin(false); setShowSignup(false); setShowLanding(true); }}
        />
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
