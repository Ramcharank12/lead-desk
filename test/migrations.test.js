import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtempSync,
  readdirSync,
  rmSync,
  copyFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDb, migrate } from '../server/db.js';

test('migration restores existing note content from body', () => {
  const db = openDb(':memory:');
  const migrationDir = mkdtempSync(join(tmpdir(), 'lead-desk-migrations-'));

  try {
    const sourceDir = new URL('../server/migrations/', import.meta.url);

    const migrations = readdirSync(sourceDir)
      .filter((file) => file.endsWith('.sql') && file < '005_restore_note_content.sql')
      .sort();

    for (const file of migrations) {
      copyFileSync(
        new URL(file, sourceDir),
        join(migrationDir, file),
      );
    }

    migrate(db, migrationDir);

    db.prepare(
      'INSERT INTO users (name, email, role, team) VALUES (?, ?, ?, ?)'
    ).run('Test User', 'test@example.com', 'admin', 'sales');

    db.prepare(
      'INSERT INTO leads (name, email, message, team) VALUES (?, ?, ?, ?)'
    ).run('Test Lead', 'lead@example.com', 'Test message', 'sales');

    db.prepare(
      'INSERT INTO notes (lead_id, author_id, body) VALUES (?, ?, ?)'
    ).run(1, 1, 'Original note');

    copyFileSync(
      new URL('../server/migrations/005_restore_note_content.sql', import.meta.url),
      join(migrationDir, '005_restore_note_content.sql'),
    );

    migrate(db, migrationDir);

    const note = db.prepare(
      'SELECT body, content FROM notes WHERE lead_id = 1'
    ).get();

    assert.equal(note.body, 'Original note');
    assert.equal(note.content, 'Original note');
  } finally {
    db.close();
    rmSync(migrationDir, { recursive: true, force: true });
  }
});