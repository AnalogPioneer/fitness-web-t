-- Migration: Fix RLS circular dependency using SECURITY DEFINER function
-- Purpose: Remove self-referencing policy that blocks all queries
-- Root Cause: Policy checks team_members table to validate access to team_members table (infinite recursion)
-- Solution: Use SECURITY DEFINER function to check membership without triggering RLS
-- Phase: 03-团队协作, Critical Bugfix

-- ============================================================================
-- DROP PROBLEMATIC POLICIES
-- ============================================================================

-- Drop the circular team_members SELECT policy (from 20260420130000_fix_rls_policies.sql)
DROP POLICY IF EXISTS "Users can view team members" ON team_members;

-- ============================================================================
-- CREATE HELPER FUNCTION (SECURITY DEFINER bypasses RLS)
-- ============================================================================

-- Function to check if user is member of a specific team
-- SECURITY DEFINER means it runs with creator's privileges (bypasses RLS)
CREATE OR REPLACE FUNCTION is_team_member(check_team_id UUID, check_user_id UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM team_members
    WHERE team_id = check_team_id
    AND user_id = check_user_id
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ============================================================================
-- CREATE CORRECTED POLICY USING HELPER FUNCTION
-- ============================================================================

-- Team members: Users can view members of teams they belong to
-- Uses SECURITY DEFINER function to avoid circular dependency
CREATE POLICY "Users can view team members"
  ON team_members FOR SELECT
  USING (
    -- Can view own membership
    user_id = auth.uid()
    OR
    -- Can view other members if in same team (using helper function)
    is_team_member(team_id, auth.uid())
  );

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Test 1: User should be able to query their own membership
-- Expected: Returns 1 row with user's team_id
-- SELECT team_id FROM team_members WHERE user_id = auth.uid();

-- Test 2: User should be able to query all members of their team
-- Expected: Returns all team members
-- SELECT * FROM team_members
-- WHERE team_id = (SELECT team_id FROM team_members WHERE user_id = auth.uid() LIMIT 1);

-- Test 3: getMyTeam should work
-- Expected: Returns team info without error
-- SELECT tm.team_id, t.*
-- FROM team_members tm
-- JOIN teams t ON t.id = tm.team_id
-- WHERE tm.user_id = auth.uid();
