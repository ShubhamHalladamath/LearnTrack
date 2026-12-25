import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Moon, Sun, User, AlertCircle } from 'lucide-react';
import { useAuth } from '../hooks/useAuth';
import { useTheme } from '../hooks/useTheme';
import { useToast } from '../hooks/useToast';
import AnimatedLogo from '../components/AnimatedLogo';
import SnowfallBackground from '../components/SnowfallBackground';

export default function LoginPage() {
  const { hasUsers, login, register } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const [mode, setMode] = useState(hasUsers ? 'login' : 'register');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleCardMouseMove = (event) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    event.currentTarget.style.setProperty('--spot-x', `${x}px`);
    event.currentTarget.style.setProperty('--spot-y', `${y}px`);
  };

  const isRegister = mode === 'register';

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setError('Please enter both username and password.');
      return;
    }

    if (isRegister && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      if (isRegister) {
        const user = await register(cleanUser, password);
        showToast(`Welcome to LearnTrack, ${user.username}.`, 'success');
      } else {
        const user = await login(cleanUser, password);
        showToast(`Welcome back, ${user.username}.`, 'success');
      }
    } catch (err) {
      setError(err.message || (isRegister ? 'Could not create account.' : 'Invalid username or password.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-cream text-botanical-body flex flex-col overflow-hidden">
      <SnowfallBackground />

      <div className="relative z-10 flex items-center justify-end p-4 sm:p-6">
        <button
          type="button"
          onClick={toggleTheme}
          className="lt-btn-secondary py-1.5 px-3 text-xs sm:text-sm"
          aria-label={`Switch to ${isDark ? 'light' : 'dark'} theme`}
          title={`Switch to ${isDark ? 'light' : 'dark'} theme`}
        >
          {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </div>

      <main className="relative z-10 flex-1 flex items-center justify-center px-4 pb-16 pt-2">
        <div className="w-full flex flex-col items-center gap-7 sm:gap-8">
          <div className="text-center flex flex-col items-center gap-3 w-full max-w-2xl">
            <AnimatedLogo className="w-full" />
            <p className="lt-login-subtitle-enter text-sm sm:text-base text-botanical-soft max-w-md leading-relaxed">
              {hasUsers
                ? 'Sign in to open your personal study room.'
                : 'Create your local account to begin your study archive.'}
            </p>
          </div>

          <section
            onMouseMove={handleCardMouseMove}
            className="lt-card lt-login-card-enter w-full max-w-md p-6 sm:p-7 space-y-5 bg-cream-soft/95 backdrop-blur-sm"
          >
            <div aria-hidden="true" className="lt-login-card-spotlight pointer-events-none absolute inset-0" />
            <div className="relative z-10 space-y-5">
            <div className="grid grid-cols-2 rounded-control border border-sage-border bg-cream p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded py-1.5 text-sm font-medium transition-colors ${
                  !isRegister
                    ? 'bg-primary text-primary-fg'
                    : 'text-botanical-body hover:text-botanical-deep'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded py-1.5 text-sm font-medium transition-colors ${
                  isRegister
                    ? 'bg-primary text-primary-fg'
                    : 'text-botanical-body hover:text-botanical-deep'
                }`}
              >
                Create Account
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="auth-username" className="block text-sm font-medium text-botanical-heading mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-username"
                    type="text"
                    autoComplete="username"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="Enter username"
                    className="lt-input pl-9"
                    autoFocus
                    disabled={submitting}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-sm font-medium text-botanical-heading mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder={isRegister ? 'At least 6 characters' : 'Enter password'}
                    className="lt-input pl-9 pr-10"
                    disabled={submitting}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-botanical-soft hover:text-botanical-heading"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {isRegister && (
                <div>
                  <label htmlFor="auth-confirm-password" className="block text-sm font-medium text-botanical-heading mb-1.5">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-botanical-soft absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="auth-confirm-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Re-enter password"
                      className="lt-input pl-9"
                      disabled={submitting}
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="rounded-control border border-rust-border bg-rust-soft px-3.5 py-2.5 text-sm text-rust flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              <button type="submit" className="lt-btn-primary w-full py-2.5" disabled={submitting}>
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    {isRegister ? 'Creating Account...' : 'Signing In...'}
                  </>
                ) : isRegister ? (
                  'Create Account & Enter'
                ) : (
                  'Sign In'
                )}
              </button>
            </form>

            {isRegister && !hasUsers && (
              <p className="text-xs text-botanical-soft text-center leading-relaxed pt-1 border-t border-sage-border/60">
                Any existing playlists stored locally in SQLite will be assigned automatically to this first account.
              </p>
            )}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
