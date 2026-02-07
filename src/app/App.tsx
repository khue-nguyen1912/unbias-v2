import { useState, useEffect } from 'react';
import { Login } from './components/Login';
import { Signup } from './components/Signup';
import Home from './components/Home';
import { EditorWorkspace } from './components/EditorWorkspace';
import { User } from './services/api';
import { Toaster } from './components/ui/sonner';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showSignup, setShowSignup] = useState(false);
  const [showLogin, setShowLogin] = useState(false);

  // Check for existing session on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    const storedUser = localStorage.getItem('user');
    
    if (token && storedUser) {
      try {
        setUser(JSON.parse(storedUser));
      } catch (error) {
        console.error('Failed to parse stored user:', error);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
      }
    }
  }, []);

  const handleLogin = (loggedInUser: User) => {
    setUser(loggedInUser);
  };

  const handleSignup = (signedUpUser: User) => {
    setUser(signedUpUser);
  };

  const handleLogout = () => {
    setUser(null);
  };

  if (!user) {
    // Show landing/home with optional full-screen auth modals
    if (showSignup) {
      return (
        <>
          <Signup onSignup={handleSignup} onSwitchToLogin={() => { setShowSignup(false); setShowLogin(true); }} />
          <Toaster />
        </>
      );
    }

    if (showLogin) {
      return (
        <>
          <Login onLogin={handleLogin} onSwitchToSignup={() => { setShowLogin(false); setShowSignup(true); }} />
          <Toaster />
        </>
      );
    }

    return (
      <>
        <Home onOpenLogin={() => setShowLogin(true)} onOpenSignup={() => setShowSignup(true)} />
        <Toaster />
      </>
    );
  }

  return (
    <>
      <EditorWorkspace user={user} onLogout={handleLogout} />
      <Toaster />
    </>
  );
}
