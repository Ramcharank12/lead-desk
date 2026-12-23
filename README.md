# Lead Desk

Lead Desk collects enquiries from contact forms on client websites, lists them for the sales and accounts teams, and emails the sales head a summary of the previous day's leads every morning.

## Requirements

- Node.js 22.13 or later (the app uses the built-in `node:sqlite` module)
- npm

No accounts, API keys or paid services are needed.

## Setup

Install dependencies and create the sample database:

```bash
npm install
npm run seed
```

Run the API and web app in two separate terminals:

```bash
npm run server
```

The API runs at `http://localhost:4000`.

```bash
npm run web
```

The web app runs at `http://localhost:5173`.

Run the automated tests:

```bash
npm test
```

## Using the App

There is no login screen. Select a user from the **Signed in as** menu at the top. The web app sends that user's ID in the `x-user-id` request header.

| User | Role | Team |
|---|---|---|
| Asha Rao | admin | sales |
| Ravi Menon | manager | sales |
| Meera Shah | manager | accounts |
| Kabir Singh | member | sales |
| Neha Iyer | member | accounts |

The **Enquiry form** page represents the same form embedded on client websites.

Emails are not actually sent to recipients in the local application. Instead, they are recorded in the `outbox` table. You can inspect them using an SQLite viewer or this command:

```bash
node -e "const {DatabaseSync}=require('node:sqlite');console.table(new DatabaseSync('data/lead-desk.db').prepare('select * from outbox order by id desc limit 10').all())"
```

## Project Layout

```text
server/
  app.js              API routes
  db.js               Database connection and migration runner
  migrate.js          Applies pending migrations
  seed.js             Creates sample data
  lib/access.js       Lead access permissions
  lib/digest.js       Daily lead summary
  lib/mailer.js       Email sending
  migrations/         Numbered SQL migrations

web/src/              React application
test/                 Automated tests using node:test
```

## Database Changes

Add a new numbered SQL file to `server/migrations/` whenever a database change is required.

The migration runner records each applied migration in the `schema_migrations` table and does not run it again. Therefore, migrations that have already been applied in production should not be edited. Create a new migration to make further database changes.

## Production Environment

The application has the following production characteristics:

- The API runs on AWS Lambda in the Mumbai region (`ap-south-1`).
- Multiple Lambda instances can handle requests concurrently. Instances that remain idle may be frozen and later shut down.
- The database is a hosted SQLite service. Each database query takes approximately 10 ms for a network round trip.
- A scheduler calls `POST /api/internal/digest` every day at 9:00 AM IST.
- The enquiry form is embedded on several client websites. Mobile users on slow connections may tap the Send button more than once.
- Migrations `001` to `003` have already been applied in production. Migrations `004` to `006` contain the fixes implemented for this assignment and must be applied during deployment.

## Fixes Implemented

### 1. Daily Digest Timezone

Corrected the date boundaries to use IST explicitly. This ensures leads submitted late at night are included in the correct daily summary, even when the server runs in a UTC environment.

### 2. Dashboard Counter

Replaced the in-memory counter with a database query that counts leads created during the current IST day. This makes the counter reliable across multiple server instances and restarts.

### 3. Lead List Performance

Replaced repeated database queries for lead owners and note counts with a single joined query. Added database indexes to improve filtering, sorting, and note lookups.

### 4. Lead Access Control

Applied team-based and ownership-based access checks to individual lead details and note creation endpoints. Managers can access leads belonging to their own team, while members can access their assigned leads and unassigned leads in their team.

### 5. Missing Notes After Migration

Added migration `005_restore_note_content.sql` to restore existing note content from the old `body` column into the new `content` column. The previously applied migration was left unchanged.

### 6. Duplicate Leads and Thank-You Emails

Added a unique partial database index on `submission_id` and backend duplicate request handling. Repeated or concurrent submissions with the same ID now return the existing lead instead of creating another lead or sending another thank-you email.

## Testing

Run the complete automated test suite:

```bash
npm test
```

**Latest test results:**

- Total tests: 16
- Passed: 16
- Failed: 0

The tests cover lead access permissions, daily digest date boundaries, dashboard statistics, lead list data, migration recovery, and duplicate enquiry submissions.