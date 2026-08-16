import { useState, useEffect, useCallback } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { DailyCheckin, CheckinInput } from '../types';

interface UseDailyCheckinReturn {
  /** Today's check-in record (null if not yet submitted) */
  checkin: DailyCheckin | null;
  /** Whether the user has checked in today */
  hasCheckedInToday: boolean;
  /** True while fetching today's checkin */
  isLoading: boolean;
  /** True while saving */
  isSaving: boolean;
  /** Error message if any */
  error: string | null;
  /** Submit or update today's check-in */
  submitCheckin: (input: CheckinInput) => Promise<DailyCheckin>;
  /** Refetch today's check-in status */
  refetch: () => Promise<void>;
}

// Get current date string in YYYY-MM-DD local format
export function getTodayDateString(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function useDailyCheckin(): UseDailyCheckinReturn {
  const { user, session } = useAuth();
  const [checkin, setCheckin] = useState<DailyCheckin | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTodayCheckin = useCallback(async () => {
    if (!user || !session || !isSupabaseConfigured) {
      setCheckin(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const today = getTodayDateString();

      const { data, error: fetchError } = await supabase
        .from('daily_checkins')
        .select('*')
        .eq('user_id', user.id)
        .eq('checkin_date', today)
        .maybeSingle();

      if (fetchError) {
        throw fetchError;
      }

      if (data) {
        setCheckin(mapDbToCheckin(data));
      } else {
        setCheckin(null);
      }
    } catch (err) {
      console.error('[useDailyCheckin] Error fetching today checkin:', err);
      const message = err instanceof Error ? err.message : 'Không thể tải thông tin check-in hôm nay.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  }, [user, session]);

  const submitCheckin = useCallback(
    async (input: CheckinInput): Promise<DailyCheckin> => {
      if (!user) {
        throw new Error('Bạn cần đăng nhập để thực hiện check-in.');
      }

      try {
        setIsSaving(true);
        setError(null);
        const today = getTodayDateString();

        const payload = {
          user_id: user.id,
          checkin_date: today,
          mood_score: input.moodScore,
          energy_score: input.energyScore,
          stress_level: input.stressLevel,
          note: input.note?.trim() || null,
          updated_at: new Date().toISOString(),
        };

        const { data, error: upsertError } = await supabase
          .from('daily_checkins')
          .upsert(payload, {
            onConflict: 'user_id,checkin_date',
          })
          .select()
          .single();

        if (upsertError) {
          throw upsertError;
        }

        const savedCheckin = mapDbToCheckin(data);
        setCheckin(savedCheckin);
        return savedCheckin;
      } catch (err) {
        console.error('[useDailyCheckin] Error saving checkin:', err);
        const message = err instanceof Error ? err.message : 'Không thể lưu check-in hôm nay.';
        setError(message);
        throw err;
      } finally {
        setIsSaving(false);
      }
    },
    [user]
  );

  useEffect(() => {
    fetchTodayCheckin();
  }, [fetchTodayCheckin]);

  return {
    checkin,
    hasCheckedInToday: !!checkin,
    isLoading,
    isSaving,
    error,
    submitCheckin,
    refetch: fetchTodayCheckin,
  };
}

function mapDbToCheckin(row: Record<string, unknown>): DailyCheckin {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    checkinDate: row.checkin_date as string,
    moodScore: row.mood_score as number,
    energyScore: row.energy_score as number,
    stressLevel: row.stress_level as number,
    note: (row.note as string) || undefined,
    createdAt: (row.created_at as string) || undefined,
    updatedAt: (row.updated_at as string) || undefined,
  };
}
