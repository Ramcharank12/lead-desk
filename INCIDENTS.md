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

**Result: 12 tests passed and 0 failed.**

## 5. Daily Summary Missing Late-Night Leads

### How I Found the Issue

While reviewing the daily digest functionality, I noticed that the date boundaries were calculated using the server's local timezone. This could cause leads created late at night in India to be excluded from the previous day's summary when the application runs in a different timezone.

I reproduced the issue by running a test with the server timezone set to UTC.

### What Caused the Issue

The start of the daily summary was created using a date and time without an explicit timezone:

`new Date(`${ymd}T00:00:00`)`

JavaScript interpreted this value using the server's local timezone instead of Indian Standard Time (IST).

### How I Fixed It

I updated the start date calculation in `server/lib/digest.js` to explicitly use the IST offset (`+05:30`).

This ensures that the daily summary consistently covers the complete previous calendar day in India, regardless of the server's local timezone.

### Testing the Fix

I added a regression test in `test/digest.test.js` that sets the timezone to UTC and verifies the expected IST date boundaries.

The test checks that the summary covers the complete day of 22 December 2026 in IST.

The complete test suite passed after the fix.

**Result: 12 tests passed and 0 failed.**

## 6. Current Status

The fixes and their regression tests have been committed and pushed to my GitHub repository under the `fix/lead-access-control` branch.

I also verified that my local working tree is clean.
