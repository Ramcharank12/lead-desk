-- Keep the oldest lead for each submission ID.
-- Preserve duplicate lead records, but clear their duplicate IDs.
UPDATE leads
SET submission_id = NULL
WHERE submission_id IS NOT NULL
  AND id NOT IN (
    SELECT MIN(id)
    FROM leads
    WHERE submission_id IS NOT NULL
    GROUP BY submission_id
  );

-- Prevent future duplicate submissions.
CREATE UNIQUE INDEX idx_leads_submission_id
ON leads(submission_id)
WHERE submission_id IS NOT NULL;