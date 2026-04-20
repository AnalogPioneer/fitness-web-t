---
status: partial
phase: 03-团队协作
source: 03-01-SUMMARY.md, 03-02-SUMMARY.md, 03-03-SUMMARY.md, 03-04-SUMMARY.md
started: 2026-04-20T13:30:00Z
updated: 2026-04-20T13:45:00Z
---

## Current Test

[testing complete]

## Tests

### 1. View Team Page
expected: Navigate to /team page. Page displays your team's 6-character invite code in monospace font, list of team members with their emails and join timestamps, and join team form with input field and submit button
result: issue
reported: "显示加载小组信息失败"
severity: major

### 2. Reset Invite Code
expected: Click "Reset Invite Code" button on team page. Confirmation dialog appears. Confirm action. New invite code is generated and displayed (different from previous code)
result: blocked
blocked_by: other
reason: "没有这个按钮 (team page not loading from Test 1)"

### 3. Join Team via Invite Code
expected: Enter a valid 6-character invite code in the join form and submit. Success message appears. Page refreshes showing new team's invite code and member list. Your old team membership is removed (single-team mode)
result: blocked
blocked_by: other
reason: "Team page not loading (Test 1 failure)"

### 4. View Team Members List
expected: Team page shows all team members with their email addresses and "加入于" (joined at) timestamps. Current user is marked with "(我)" suffix
result: blocked
blocked_by: other
reason: "Team page not loading (Test 1 failure)"

### 5. Filter Workouts by Team Member
expected: Navigate to /workouts page. If team has more than 1 member, member filter dropdown appears. Select a team member from dropdown. Page updates showing only that member's workouts. URL includes userId parameter
result: blocked
blocked_by: other
reason: "Cannot test team features when team data fails to load"

### 6. View Team Member Workouts
expected: On /workouts page without filter, workout cards display workouts from all team members (not just your own). Each card shows the user's email address
result: blocked
blocked_by: other
reason: "Cannot test team features when team data fails to load"

### 7. User Email Display on Workout Cards
expected: Workout cards show user email (e.g., "user@example.com") instead of UUID. When filtering by specific user, their email is not redundantly displayed on cards
result: blocked
blocked_by: other
reason: "Cannot test team features when team data fails to load"

## Summary

total: 7
passed: 0
issues: 1
pending: 0
skipped: 0
blocked: 6

## Gaps

- truth: "Team page displays invite code, member list, and join form"
  status: failed
  reason: "User reported: 显示加载小组信息失败"
  severity: major
  test: 1
  root_cause: ""
  artifacts: []
  missing: []
  debug_session: ""
