-- Migration: Fix profiles RLS circular dependency using SECURITY DEFINER function
-- Purpose: Remove self-referencing policy that blocks profile queries when joined with team_members
-- Root Cause: Policy checks team_members table to validate access to profiles, but profiles is joined FROM team_members (infinite recursion)
-- Solution: Use SECURITY DEFINER function to check if two users share a team without triggering RLS
-- Phase: 03-团队协作, Critical Bugfix

-- ============================================================================
-- DROP PROBLEMATIC POLICIES
-- ============================================================================

-- Drop the circular profiles SELECT policy (from 20260420100000_create_teams.sql)
DROP POLICY IF EXISTS "Users can view team member profiles" ON profiles;

-- ============================================================================
-- CREATE HELPER FUNCTION (SECURITY DEFINER bypasses RLS)
-- ============================================================================

-- Function to check if two users are in the same team
-- SECURITY DEFINER means it runs with creator's privileges (bypasses RLS)
CREATE OR REPLACE FUNCTION are_teammates(user_a UUID, user_b UUID)
RETURNS BOOLEAN AS $$
BEGIN
  RETURN EXISTS (
    SELECT 1 FROM team_members tm1
    JOIN team_members tm2 ON tm1.team_id = tm2.team_id
    WHERE tm1.user_id = user_a
    AND tm2.user_id = user_b
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER STABLE;

-- ============================================================================
-- CREATE CORRECTED POLICY USING HELPER FUNCTION
-- ============================================================================

-- Profiles: Users can view their own profile and team members' profiles
-- Uses SECURITY DEFINER function to avoid circular dependency
CREATE POLICY "Users can view team member profiles"
  ON profiles FOR SELECT
  USING (
    -- Can view own profile
    user_id = auth.uid()
    OR
    -- Can view profiles of users in same team (using helper function)
    are_teammates(auth.uid(), user_id)
  );

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Test 1: User should be able to query their own profile
-- Expected: Returns 1 row with user's email
-- SELECT * FROM profiles WHERE user_id = auth.uid();

-- Test 2: User should be able to query profiles of team members
-- Expected: Returns all profiles of users in the same team
-- SELECT p.*
-- FROM team_members tm
-- JOIN profiles p ON p.user_id = tm.user_id
-- WHERE tm.team_id = (SELECT team_id FROM team_members WHERE user_id = auth.uid() LIMIT 1);

-- Test 3: getTeamMembers should work without circular dependency error
-- Expected: Returns team members with their profiles (no empty {} error)
-- SELECT tm.*, p.email
-- FROM team_members tm
-- LEFT JOIN profiles p ON p.user_id = tm.user_id
-- WHERE tm.team_id = (SELECT team_id FROM team_members WHERE user_id = auth.uid() LIMIT 1);
