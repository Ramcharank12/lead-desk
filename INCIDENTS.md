# Incident Report: Lead Access Control

## 1. How I Found the Issue

While working on the Lead Desk application, I was checking whether users could access only the leads they were supposed to see.

During testing, I noticed that the lead listing API had access restrictions, but the same checks were not properly applied to all the other lead-related APIs.

To confirm this, I added a few test cases. These tests showed that a manager could open a lead from another team and could also add a note to that lead.

## 2. What Caused the Issue

The issue happened because access checks were missing in two API endpoints.

- The lead details API allowed users to fetch a lead using its ID without checking their team permissions.
- The add-note API checked whether the lead existed but did not check whether the user had permission to access it.

The lead listing API was already using the `leadScope()` helper, but these two endpoints were not using it. Because of this, users could access leads directly through their IDs even when those leads were outside their allowed scope.

## 3. How I Fixed It

I updated the two affected API routes in `server/app.js` and used the existing `leadScope()` helper to check access before returning lead details or adding a note.

I made the following changes:

- Updated `GET /api/leads/:id` to check whether the user has permission to view the requested lead.
- Updated `POST /api/leads/:id/notes` to check access before allowing a user to add a note.
- Kept the existing access rules for admins, managers and members.

After the changes, users who try to access leads outside their permissions receive a `404 Lead not found` response.

## 4. Testing the Fix

I added additional test cases in `test/leads.test.js` to make sure the issue was fixed and would not happen again.

I verified that:

- Admins can access all leads.
- Managers can access only leads from their own team.
- Managers cannot view or add notes to leads from another team.
- Members cannot view leads assigned to another member.
- Members can view leads assigned to themselves.
- Members can view unassigned leads within their team.

After making these changes, I ran the test suite:

`npm test -- --test-force-exit`

**Result: 11 tests passed and 0 failed.**

## 5. Current Status

The changes and new test cases have been committed and pushed to my GitHub repository under the `fix/lead-access-control` branch.

I also verified that my local working tree is clean.