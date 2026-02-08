import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
// @ts-ignore
import { Loader2, Sparkles } from 'lucide-react';
import { authAPI, User } from '../services/api';
import { toast } from 'sonner';
import backgroundImage from './unbiasBackground.png';

interface LoginProps {
  onLogin: (user: User) => void;
  onSwitchToSignup: () => void;
  onBackToLanding: () => void;
}

export function Login({ onLogin, onSwitchToSignup, onBackToLanding }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const user = await authAPI.login(email, password);
      localStorage.setItem('token', user.token);
      localStorage.setItem('user', JSON.stringify(user));
      onLogin(user);
      toast.success('Logged in successfully!');
    } catch (err: any) {
      const errorMsg = err?.message || 'Invalid email or password';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="relative min-h-screen bg-cover bg-center bg-no-repeat bg-fixed text-foreground"
      style={{ backgroundImage: `url(${backgroundImage})`, backgroundPosition: '50% 35%' }}
    >
      <button
        type="button"
        onClick={onBackToLanding}
        className="absolute left-4 top-4 z-20 inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-sm font-medium text-foreground shadow-sm transition hover:bg-white/95 cursor-pointer"
      >
        <span aria-hidden="true">←</span>
        Back
      </button>

      <div className="relative z-10 mx-auto flex min-h-screen w-full max-w-3xl items-center justify-center">
        <div className="w-full max-w-md" id="login-panel">
        <Card className="shadow-xl border-pink-100 backdrop-blur-sm bg-white/95">
          <CardHeader className="space-y-1 text-center pb-6">
            <CardTitle className="text-2xl font-serif text-foreground">Welcome Back</CardTitle>
            <CardDescription className="text-base">
              Sign in to continue improving your evaluations
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-5" id="login-form">
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="h-12 px-4 border-pink-100 focus:border-primary focus:ring-primary/20"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password" className="text-sm font-medium">Password</Label>
                  <button type="button" className="text-xs text-primary hover:underline">
                    Forgot password?
                  </button>
                </div>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-12 px-4 border-pink-100 focus:border-primary focus:ring-primary/20"
                />
              </div>
              {error && (
                <div className="text-sm text-destructive text-center bg-destructive/10 py-3 px-4 rounded-xl border border-destructive/20">
                  {error}
                </div>
              )}
              <Button 
                type="submit" 
                className="w-full h-12 bg-gradient-to-r from-primary to-purple-300 hover:from-primary/90 hover:to-purple-300/90 shadow-md hover:shadow-lg transition-all duration-200" 
                disabled={loading}
              >
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  <>
                    Sign In
                    <Sparkles className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm text-muted-foreground">
              Don't have an account?{' '}
              <button
                onClick={onSwitchToSignup}
                className="text-primary hover:underline font-normal transition-colors"
              >
                Create account
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="mt-6 text-center text-xs text-white">
          © 2024 unbias.
        </div>
      </div>
      </div>
    </div>
  );
}