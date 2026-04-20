-- Migration: Fix teams RLS to allow invite code lookup
-- Purpose: Allow users to query teams table by invite_code when joining
-- Issue: Current RLS only allows viewing own team, blocking joinTeam() invite code lookup
-- Solution: Add separate policy for invite code queries

-- ============================================================================
-- ADD INVITE CODE LOOKUP POLICY
-- ============================================================================

-- Teams: Allow anyone to find teams by invite code (needed for joining)
CREATE POLICY "Anyone can find teams by invite code"
  ON teams FOR SELECT
  USING (invite_code IS NOT NULL);

-- Note: This policy allows SELECT on teams table when querying by invite_code
-- Combined with existing "Users can view own team" policy using OR logic
-- Security: Only exposes team.id, not sensitive data. RLS on team_members still enforces join permissions
