# Project Context

## Project

**Name:** Smart Education Agent  
**Release:** MVP  
**Primary user:** An individual learner who wants to plan study activity, maintain habits, reflect daily, and receive understandable progress insights.

---

## MVP Objective

Give a learner one simple loop:
1. Sign in with Google (Google OAuth / Supabase Auth);
2. Complete a short profile and onboarding;
3. Create study habits and schedule items;
4. Submit one daily check-in;
5. View today's dashboard and basic weekly analytics;
6. Explicitly request a personalized AI insight based on their own data.

---

## Feature Work Areas

Frontend modules under `apps/web/src/features`:
- `auth`: Google OAuth authentication
- `onboarding`: Profile setup, exam goals, study preferences
- `dashboard`: Daily timeline, streak, focus targets, quick check-in
- `checkin`: Health & Mood 3-step quick survey
- `schedule`: Weekly time-grid schedule & AI rhythm suggestions
- `habits`: Daily habit checklist and consistency tracking
- `analytics`: Performance metrics, score progress vs. habits
- `profile`: Student details, badges, target score progress
