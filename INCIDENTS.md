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

**Result: 13 tests passed and 0 failed.**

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

**Result: 13 tests passed and 0 failed.**

## 6. Leads Today Counter Resetting

### How I Found the Issue

While checking the dashboard statistics, I noticed that the "Leads Today" counter was maintained in application memory.

This could cause the counter to reset when an application instance restarts or show inconsistent values when requests are handled by different instances.

I added a regression test to check whether leads created during the current day in IST were counted correctly. The test initially failed because the API returned zero instead of the expected count.

### What Caused the Issue

The `/api/stats` endpoint used an in-memory variable to track the number of leads created during the day.

In the production environment, multiple application instances can handle requests independently. Each instance has its own memory, so the counter could become inaccurate or reset after an instance restarts.

The counter also depended on the server's local date instead of explicitly using IST.

### How I Fixed It

I removed the in-memory counter and updated the `/api/stats` endpoint in `server/app.js` to calculate the number of leads directly from the database.

The database query counts leads whose `created_at` timestamps fall within the current calendar day in IST.

This makes the counter consistent across application instances and avoids losing the count when an instance restarts.

### Testing the Fix

I added a regression test in `test/leads.test.js` to verify the IST date boundaries.

The test checks that a lead created exactly at the beginning of the current IST day is counted, while a lead created just before that day is not counted.

The test initially failed before the fix and passed after the implementation.

**Result: 13 tests passed and 0 failed.**

## 7. Current Status

The fixes and their regression tests for the three issues documented above have been committed and pushed to my GitHub repository under the `fix/lead-access-control` branch.

I have also verified that the test suite passes after these changes.

## 8. Leads List Taking Too Long to Load

### How I Found the Issue

While reviewing the leads listing API, I noticed that loading leads involved multiple database queries for each lead.

The application was tested with a few hundred leads, and this approach could make the API slower as the number of leads increased.

### What Caused the Issue

The `/api/leads` endpoint in `server/app.js` was using additional database queries inside a loop.

For every lead, it separately queried the database to retrieve the owner's name and count the associated notes.

This resulted in many unnecessary database queries when loading the complete leads list.

### How I Fixed It

I optimized the `/api/leads` endpoint by replacing the repeated database queries with a single SQL query using `LEFT JOIN` and `COUNT()`.

The updated query retrieves:
- Lead details.
- Owner names.
- Notes count for each lead.

I also created a new database migration, `004_lead_list_indexes.sql`, to add indexes on `leads(team, created_at)` and `notes(lead_id)` to improve filtering, sorting and notes lookup performance.

### Testing the Fix

I added a regression test in `test/leads.test.js` to verify that the leads listing API correctly returns the owner's name and the number of notes associated with each lead.

I ran the complete test suite after making these changes.

**Result: 14 tests passed and 0 failed.**

## 9. Notes Disappearing After Database Migration

### How I Found the Issue

While investigating the notes functionality, I reviewed the database migrations and noticed that existing notes were not being copied into the new `content` column.

### What Caused the Issue

In migration `003_notes_content.sql`, the following SQL statement was used:

UPDATE notes SET content = body WHERE content IS NOT NULL;

Since the newly added `content` column was NULL for existing records, the condition prevented the old note content from being copied.

As a result, existing notes appeared empty when the application read from the new `content` column.

### How I Fixed It

I created a new migration, `005_restore_note_content.sql`, instead of modifying the previous migration.

The new migration copies the existing note text from `body` into `content` wherever `content` is NULL.

This safely repairs existing records without changing an already-applied migration.

### Testing the Fix

I added a regression test in `test/migrations.test.js`.

The test applies the previous migrations, inserts an existing note, then applies migration 005 and verifies that the original note content is restored.

**Result: 15 tests passed and 0 failed.**

## 10. Duplicate Leads and Thank-You Emails

### How I Found the Issue

While reviewing the public enquiry form, I noticed that it already generated a unique submission ID and sent it to the backend.

However, the backend did not check whether that submission ID had already been processed.

When a user tapped the Send button more than once or the browser retried a request, the application could create multiple leads and send multiple thank-you emails.

### Root Cause

The backend inserted every request into the leads table without checking the submission ID.

There was also no database uniqueness constraint to prevent concurrent requests from creating duplicate records.

### Fix

- Added a unique partial index on `submission_id`.
- Added backend duplicate detection using SQLite conflict handling.
- Duplicate requests now return the existing lead ID.
- Thank-you emails are sent only when a new lead is created.
- Added migration 006 to preserve existing lead records while clearing duplicate submission IDs.

### Testing

Added a test that sends two concurrent requests with the same submission ID.

Verified that only one lead is created and only one thank-you email is recorded.

The complete test suite passes: 16 tests, 0 failures.