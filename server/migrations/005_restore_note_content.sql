-- Restore existing note content that was missed by migration 003.
UPDATE notes
SET content = body
WHERE content IS NULL;