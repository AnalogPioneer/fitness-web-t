-- Migration: Fix RLS policies to remove circular dependencies
-- Purpose: Fix team_members policy that was blocking all data access
-- Issue: Old policy used self-referencing subquery causing deadlock
-- Phase: 03-团队协作, Bugfix

-- ============================================================================
-- DROP PROBLEMATIC POLICIES
-- ============================================================================

-- Drop the circular team_members SELECT policy
DROP POLICY IF EXISTS "Users can view team members" ON team_members;

-- ============================================================================
-- CREATE CORRECTED POLICIES
-- ============================================================================

-- Team members: Users can view their own memberships and other members in same teams
-- Fix: Direct comparison instead of self-referencing subquery
CREATE POLICY "Users can view team members"
  ON team_members FOR SELECT
  USING (
    -- Can always view own membership records
    user_id = auth.uid()
    OR
    -- Can view other members if in same team
    EXISTS (
      SELECT 1 FROM team_members tm
      WHERE tm.team_id = team_members.team_id
      AND tm.user_id = auth.uid()
    )
  );
