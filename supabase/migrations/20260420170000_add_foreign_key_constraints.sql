-- Migration: Add foreign key constraints for PostgREST relationship inference
-- Purpose: Fix PGRST200 error - PostgREST needs explicit foreign keys to understand table relationships
-- Issue: team_members and profiles both reference auth.users, but PostgREST can't infer the join path
-- Solution: Add explicit foreign key from team_members.user_id to profiles.user_id

-- ============================================================================
-- ADD FOREIGN KEY CONSTRAINTS
-- ============================================================================

-- Add foreign key constraint from team_members to profiles
-- This allows PostgREST to understand the relationship when using profiles(email) syntax
ALTER TABLE team_members
ADD CONSTRAINT fk_team_members_profiles
FOREIGN KEY (user_id) REFERENCES profiles(user_id)
ON DELETE CASCADE;

-- Add foreign key constraint from workouts to profiles
-- This allows PostgREST to understand the relationship when using profiles(email) syntax
ALTER TABLE workouts
ADD CONSTRAINT fk_workouts_profiles
FOREIGN KEY (user_id) REFERENCES profiles(user_id)
ON DELETE CASCADE;

-- Note: profiles.user_id already has UNIQUE constraint, so it can be referenced by foreign key
-- This creates direct relationship paths:
--   - team_members -> profiles (via user_id)
--   - workouts -> profiles (via user_id)
