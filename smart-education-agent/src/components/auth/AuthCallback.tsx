import React, { useEffect, useState } from 'react';
import { LoadingScreen } from '../common/LoadingScreen';
import { supabase } from '../../lib/supabase';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { motion } from 'motion/react';

interface AuthCallbackProps {
  onSuccess?: () => void;
}

/**
 * AuthCallback handles the OAuth redirect from Google.
 *
 * Supports both:
 * 1. PKCE flow (?code=xxx in search params)
 * 2. Implicit flow (#access_token=xxx in hash fragment)
 * 3. Error handling (#error=xxx or ?error=xxx when user cancels)
 */
export const AuthCallback: React.FC<AuthCallbackProps> = ({ onSuccess }) => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    const handleCallback = async () => {
      try {
        const url = new URL(window.location.href);

        // 1. Check for errors in query params or hash fragment (e.g. user cancelled)
        const queryError = url.searchParams.get('error_description') || url.searchParams.get('error');
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
        const hashError = hashParams.get('error_description') || hashParams.get('error');

        if (queryError || hashError) {
          const rawError = queryError || hashError || 'Đăng nhập bị từ chối';
          const friendlyMessage =
            rawError.includes('cancelled') || rawError.includes('access_denied')
              ? 'Bạn đã hủy quá trình đăng nhập Google.'
              : decodeURIComponent(rawError.replace(/\+/g, ' '));

          if (isMounted) setError(friendlyMessage);
          return;
        }

        // 2. Check for PKCE authorization code in query params
        const code = url.searchParams.get('code');
        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (exchangeError) {
            throw exchangeError;
          }
        } else {
          // 3. Implicit flow: let Supabase parse hash and restore session
          const { data: { session }, error: sessionError } = await supabase.auth.getSession();
          if (sessionError) {
            throw sessionError;
          }
          if (!session) {
            // Wait briefly for onAuthStateChange to process the hash
            const { data: { subscription } } = supabase.auth.onAuthStateChange(
              (event, newSession) => {
                if (newSession && isMounted) {
                  subscription.unsubscribe();
                  finishAuth();
                }
              }
            );

            // Timeout after 5s if still no session
            setTimeout(() => {
              if (isMounted && !error) {
                subscription.unsubscribe();
                setError('Hết thời gian xác thực. Vui lòng thử đăng nhập lại.');
              }
            }, 5000);
            return;
          }
        }

        finishAuth();
      } catch (err) {
        if (isMounted) {
          const message = err instanceof Error ? err.message : 'Đã xảy ra lỗi khi xác thực.';
          setError(message);
        }
      }
    };

    const finishAuth = () => {
      // Clean up URL to root '/' without refreshing
      window.history.replaceState(null, '', '/');

      // Trigger App callback to update routing state
      if (onSuccess) {
        onSuccess();
      }
    };

    handleCallback();

    return () => {
      isMounted = false;
    };
  }, [onSuccess]);

  const handleReturnToLogin = () => {
    window.history.replaceState(null, '', '/');
    if (onSuccess) {
      onSuccess();
    } else {
      window.location.href = '/';
    }
  };

  if (error) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center p-4 bg-gradient-to-br from-[#f1f5f9] via-[#f8fafc] to-[#e6f4f1]">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm bg-white rounded-2xl border border-red-100 shadow-lg p-8 text-center"
        >
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-2">Xác thực không thành công</h2>
          <p className="text-sm text-slate-500 mb-6 leading-relaxed">{error}</p>
          <button
            onClick={handleReturnToLogin}
            className="w-full py-2.5 px-4 rounded-xl bg-[#004d40] hover:bg-[#00382e] text-white text-sm font-semibold transition flex items-center justify-center gap-2 cursor-pointer shadow-xs"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Quay lại đăng nhập</span>
          </button>
        </motion.div>
      </div>
    );
  }

  return <LoadingScreen message="Đang xác thực tài khoản Google..." />;
};
