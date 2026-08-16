import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { UserProfile } from '../types';

interface UseProfileReturn {
  /** The user's profile from the `profiles` table */
  profile: UserProfile | null;
  /** True while fetching profile */
  isLoading: boolean;
  /** Error message if fetch failed */
  error: string | null;
  /** Re-fetch the profile */
  refetch: () => Promise<void>;
  /** Update profile in the database */
  updateProfile: (data: Partial<UserProfile>) => Promise<void>;
  /** Save onboarding data and mark as onboarded */
  saveOnboarding: (data: Partial<UserProfile>) => Promise<void>;
}

/**
 * Hook to fetch and manage the current user's profile from Supabase.
 *
 * On first login, the profile may not exist yet — the hook will create it
 * automatically using data from the Supabase Auth user object.
 */
export function useProfile(): UseProfileReturn {
  const { user, session } = useAuth();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchProfile = useCallback(async () => {
    if (!user || !session) {
      setProfile(null);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Try fetching existing profile
      const { data, error: fetchError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (fetchError && fetchError.code === 'PGRST116') {
        // Row not found → first-time login, create profile
        const newProfile = {
          id: user.id,
          email: user.email || '',
          full_name:
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            user.email?.split('@')[0] ||
            '',
          avatar_url: user.user_metadata?.avatar_url || null,
          grade_level: 'lop_12',
          primary_goal: 'university_exam',
          target_exam_group: null,
          selected_subjects: [],
          daily_focus_target_minutes: 90,
          study_time_preference: 'morning',
          is_onboarded: false,
        };

        const { data: created, error: insertError } = await supabase
          .from('profiles')
          .upsert(newProfile, { onConflict: 'id' })
          .select()
          .single();

        if (insertError) {
          throw insertError;
        }

        setProfile(mapDbToProfile(created));
      } else if (fetchError) {
        throw fetchError;
      } else {
        setProfile(mapDbToProfile(data));
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải hồ sơ.';
      setError(message);
      console.error('[useProfile] Error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [user, session]);

  const updateProfile = useCallback(async (updates: Partial<UserProfile>) => {
    if (!user) return;

    try {
      setError(null);
      const dbData = mapProfileToDb(updates);

      const { data, error: updateError } = await supabase
        .from('profiles')
        .update({ ...dbData, updated_at: new Date().toISOString() })
        .eq('id', user.id)
        .select()
        .single();

      if (updateError) throw updateError;
      setProfile(mapDbToProfile(data));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể cập nhật hồ sơ.';
      setError(message);
      throw err;
    }
  }, [user]);

  const saveOnboarding = useCallback(async (data: Partial<UserProfile>) => {
    if (!user) return;

    try {
      setError(null);
      const dbData = mapProfileToDb({ ...data, isOnboarded: true });

      const { data: updated, error: upsertError } = await supabase
        .from('profiles')
        .update({
          ...dbData,
          is_onboarded: true,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .select()
        .single();

      if (upsertError) throw upsertError;
      setProfile(mapDbToProfile(updated));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể lưu onboarding.';
      setError(message);
      throw err;
    }
  }, [user]);

  useEffect(() => {
    fetchProfile();
  }, [fetchProfile]);

  return {
    profile,
    isLoading,
    error,
    refetch: fetchProfile,
    updateProfile,
    saveOnboarding,
  };
}

// ── DB ↔ Frontend mapping helpers ──────────────────────────────────

/** Map snake_case DB row to camelCase UserProfile */
function mapDbToProfile(row: Record<string, unknown>): UserProfile {
  return {
    id: row.id as string,
    email: row.email as string,
    fullName: (row.full_name as string) || '',
    avatarUrl: (row.avatar_url as string) || undefined,
    gradeLevel: (row.grade_level as UserProfile['gradeLevel']) || 'lop_12',
    primaryGoal: (row.primary_goal as UserProfile['primaryGoal']) || 'university_exam',
    targetExamGroup: (row.target_exam_group as string) || undefined,
    selectedSubjects: (row.selected_subjects as string[]) || [],
    dailyFocusTargetMinutes: (row.daily_focus_target_minutes as number) || 90,
    studyTimePreference: (row.study_time_preference as UserProfile['studyTimePreference']) || 'morning',
    isOnboarded: (row.is_onboarded as boolean) || false,
  };
}

/** Map camelCase UserProfile fields to snake_case DB columns */
function mapProfileToDb(profile: Partial<UserProfile>): Record<string, unknown> {
  const mapped: Record<string, unknown> = {};

  if (profile.fullName !== undefined) mapped.full_name = profile.fullName;
  if (profile.avatarUrl !== undefined) mapped.avatar_url = profile.avatarUrl;
  if (profile.gradeLevel !== undefined) mapped.grade_level = profile.gradeLevel;
  if (profile.primaryGoal !== undefined) mapped.primary_goal = profile.primaryGoal;
  if (profile.targetExamGroup !== undefined) mapped.target_exam_group = profile.targetExamGroup;
  if (profile.selectedSubjects !== undefined) mapped.selected_subjects = profile.selectedSubjects;
  if (profile.dailyFocusTargetMinutes !== undefined) mapped.daily_focus_target_minutes = profile.dailyFocusTargetMinutes;
  if (profile.studyTimePreference !== undefined) mapped.study_time_preference = profile.studyTimePreference;
  if (profile.isOnboarded !== undefined) mapped.is_onboarded = profile.isOnboarded;

  return mapped;
}
