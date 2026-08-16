import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { Session, User, AuthError } from '@supabase/supabase-js';
import { supabase, isSupabaseConfigured } from '../lib/supabase';

interface AuthContextValue {
  /** Supabase Auth user object (null if not logged in) */
  user: User | null;
  /** Current active session (null if not logged in) */
  session: Session | null;
  /** True while checking initial session or during sign-in/sign-out */
  isLoading: boolean;
  /** Convenience flag derived from session */
  isAuthenticated: boolean;
  /** Last auth error message */
  authError: string | null;
  /** Whether Supabase is properly configured */
  isConfigured: boolean;
  /** Initiate Google OAuth sign-in via redirect */
  signInWithGoogle: () => Promise<void>;
  /** Sign out and clear session */
  signOut: () => Promise<void>;
  /** Clear the current auth error */
  clearError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  // Listen for auth state changes (login, logout, token refresh, etc.)
  useEffect(() => {
    // If Supabase is not configured, stop loading immediately
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    // 1. Get the initial session (restores from Supabase's internal storage)
    const initSession = async () => {
      try {
        const { data: { session: currentSession }, error } = await supabase.auth.getSession();
        if (error) {
          console.error('[Auth] Error getting session:', error.message);
          // Don't set error for initial session check — just means not logged in
        }
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
      } catch (err) {
        console.error('[Auth] Unexpected error:', err);
      } finally {
        setIsLoading(false);
      }
    };

    initSession();

    // 2. Subscribe to auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
        setUser(newSession?.user ?? null);
        setIsLoading(false);

        // Clear errors on successful sign-in
        if (newSession) {
          setAuthError(null);
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setAuthError(
        'Supabase chưa được cấu hình. Vui lòng thiết lập VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY trong file .env'
      );
      return;
    }

    try {
      setIsLoading(true);
      setAuthError(null);

      const redirectTo = `${window.location.origin}/auth/callback`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            access_type: 'offline',
            prompt: 'consent',
          },
        },
      });

      if (error) {
        throw error;
      }
      // Browser will redirect to Google — no further action needed here
    } catch (err) {
      const message =
        err instanceof AuthError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Đăng nhập thất bại. Vui lòng thử lại.';
      setAuthError(message);
      setIsLoading(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      setIsLoading(true);
      if (isSupabaseConfigured) {
        const { error } = await supabase.auth.signOut();
        if (error) {
          throw error;
        }
      }
      setUser(null);
      setSession(null);
    } catch (err) {
      const message =
        err instanceof AuthError ? err.message : 'Đăng xuất thất bại.';
      setAuthError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const clearError = useCallback(() => {
    setAuthError(null);
  }, []);

  const value: AuthContextValue = {
    user,
    session,
    isLoading,
    isAuthenticated: !!session && !!user,
    authError,
    isConfigured: isSupabaseConfigured,
    signInWithGoogle,
    signOut,
    clearError,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

/**
 * Hook to access the auth context.
 * Must be used within an <AuthProvider>.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
