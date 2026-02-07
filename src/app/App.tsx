import { useState, useEffect } from 'react';
import { Login } from './components/Login';
import { Signup } from './components/Signup';
import { EditorWorkspace } from './components/EditorWorkspace';
import { User } from './services/api';
import { Toaster } from './components/ui/sonner';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [showSignup, setShowSignup] = useState(false);

  // Check for existing session on mount
  useEffect(() => {
    // Always clear localStorage to show login first on app start
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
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
    return (
      <>
        {showSignup ? (
          <Signup
            onSignup={handleSignup}
            onSwitchToLogin={() => setShowSignup(false)}
          />
        ) : (
          <Login
            onLogin={handleLogin}
            onSwitchToSignup={() => setShowSignup(true)}
          />
        )}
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
