-- Speed up filtering and sorting leads by team and creation date.
CREATE INDEX idx_leads_team_created_at
ON leads(team, created_at DESC);

-- Speed up counting and retrieving notes for each lead.
CREATE INDEX idx_notes_lead_id
ON notes(lead_id);