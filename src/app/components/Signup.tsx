import { useState } from 'react';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { Loader2, Sparkles, Shield, Zap } from 'lucide-react';
import { authAPI, User } from '../services/api';
import { toast } from 'sonner';

interface SignupProps {
  onSignup: (user: User) => void;
  onSwitchToLogin: () => void;
}

export function Signup({ onSignup, onSwitchToLogin }: SignupProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters');
      return;
    }

    setLoading(true);

    try {
      const user = await authAPI.signup(email, password, name);
      localStorage.setItem('token', user.token);
      localStorage.setItem('user', JSON.stringify(user));
      onSignup(user);
      toast.success('Account created successfully!');
    } catch (err: any) {
      const errorMsg = err?.message || 'Failed to create account. Please try again.';
      setError(errorMsg);
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-rose-50 via-pink-50 to-purple-50 p-4 relative overflow-hidden">
      {/* Decorative elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/5 rounded-full blur-3xl"></div>
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-purple-200/20 rounded-full blur-3xl"></div>
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo/Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-primary to-purple-300 rounded-2xl shadow-lg mb-4">
            <Sparkles className="h-8 w-8 text-white" />
          </div>
          <h1 className="text-3xl font-serif text-foreground mb-2">unbias.</h1>
          <p className="text-sm text-muted-foreground">Remove bias from evaluations with AI</p>
        </div>

        <Card className="shadow-xl border-pink-100 backdrop-blur-sm bg-white/95">
          <CardHeader className="space-y-1 text-center pb-6">
            <CardTitle className="text-2xl font-serif text-foreground">Create Your Account</CardTitle>
            <CardDescription className="text-base">
              Join thousands of employers improving their evaluations
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">Full Name</Label>
                <Input
                  id="name"
                  type="text"
                  placeholder="Jane Smith"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="h-12 px-4 border-pink-100 focus:border-primary focus:ring-primary/20"
                />
              </div>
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
                <Label htmlFor="password" className="text-sm font-medium">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Minimum 8 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="h-12 px-4 border-pink-100 focus:border-primary focus:ring-primary/20"
                />
                <p className="text-xs text-muted-foreground">Must be at least 8 characters</p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirmPassword" className="text-sm font-medium">Confirm Password</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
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
                    Creating your account...
                  </>
                ) : (
                  <>
                    Create Account
                    <Sparkles className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            {/* Features highlight */}
            <div className="mt-8 pt-6 border-t border-pink-100">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div className="space-y-2">
                  <div className="inline-flex items-center justify-center w-10 h-10 bg-primary/10 rounded-xl">
                    <Shield className="h-5 w-5 text-primary" />
                  </div>
                  <p className="text-xs text-muted-foreground">Secure</p>
                </div>
                <div className="space-y-2">
                  <div className="inline-flex items-center justify-center w-10 h-10 bg-purple-100 rounded-xl">
                    <Zap className="h-5 w-5 text-purple-400" />
                  </div>
                  <p className="text-xs text-muted-foreground">Fast</p>
                </div>
                <div className="space-y-2">
                  <div className="inline-flex items-center justify-center w-10 h-10 bg-pink-100 rounded-xl">
                    <Sparkles className="h-5 w-5 text-pink-400" />
                  </div>
                  <p className="text-xs text-muted-foreground">Smart</p>
                </div>
              </div>
            </div>

            <div className="mt-6 text-center text-sm text-muted-foreground">
              Already have an account?{' '}
              <button
                onClick={onSwitchToLogin}
                className="text-primary hover:underline font-medium transition-colors"
              >
                Sign in
              </button>
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="mt-6 text-center text-xs text-muted-foreground">
          © 2024 unbias.. Professional writing assistance.
        </div>
      </div>
    </div>
  );
}