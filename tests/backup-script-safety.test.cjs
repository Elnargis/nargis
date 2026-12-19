'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const backup = fs.readFileSync('scripts/backup/backup.sh', 'utf8');
const restore = fs.readFileSync('scripts/backup/restore-test.sh', 'utf8');
const readme = fs.readFileSync('scripts/backup/README.md', 'utf8');

test('backup source is pinned to the approved staging project and never overwrites a prior backup', () => {
  assert.match(backup, /tvjghotcgsdzafnkeudn/);
  assert.match(backup, /db\.\{project_ref\}\.supabase\.co/);
  assert.match(backup, /pooler\.supabase\.com/);
  assert.match(backup, /query\.intersection\(\("host", "hostaddr", "service", "password"\)\)/);
  assert.match(backup, /sslmode = \(query_values\.get\("sslmode"\)/);
  assert.match(backup, /sslmode=require/);
  assert.match(backup, /PGHOSTADDR/);
  assert.match(backup, /database\.lower\(\) != "postgres"/);
  assert.match(backup, /bgvexegmjzzwjnovikqx/);
  assert.match(backup, /Refusing to overwrite an existing backup directory/);
  assert.match(backup, /command -v pg_restore/);
  assert.match(backup, /mkdir -m 700/);
});

test('checksum manifest uses real line breaks so restore can verify each file', () => {\n  assert.ok(backup.includes('write_text("\\n".join(lines) + "\\n", encoding="utf-8")'));\n});\n\ntest('restore target rejects remote connection overrides and inherited host routing', () => {
  assert.match(restore, /hostaddr/);
  assert.match(restore, /service/);
  assert.match(restore, /PGHOSTADDR/);
  assert.match(restore, /PGSERVICEFILE/);
  assert.match(restore, /query\.intersection\(\("host", "hostaddr", "service", "password"\)\)/);
  assert.match(restore, /database\.lower\(\) in \("postgres", "template0", "template1"\)/);
  assert.match(restore, /localhost.*127\.0\.0\.1.*::1/);
});

test('restore refuses databases with pre-existing user schemas and objects', () => {
  assert.match(restore, /pg_namespace/);
  assert.match(restore, /pg_class/);
  assert.match(restore, /pg_proc/);
  assert.match(restore, /pg_type/);
  assert.match(restore, /pg_restore --single-transaction --exit-on-error/);
  assert.doesNotMatch(restore, /pg_restore[^\n]*--clean/);
  assert.doesNotMatch(restore, /DROP DATABASE|DROP SCHEMA|TRUNCATE/i);
});

test('backup shell scripts pass Bash syntax validation without executing database commands', () => {
  for (const file of ['scripts/backup/backup.sh', 'scripts/backup/restore-test.sh']) {
    const result = spawnSync('bash', ['-n', file], { encoding: 'utf8' });
    assert.equal(result.status, 0, file + ': ' + (result.stderr || result.stdout));
  }
});

test('local restore rejects case-insensitive libpq host override parameters', () => {
  assert.match(restore, /key\.lower\(\)/);
});

test('backup instructions distinguish database dumps from Storage object bytes', () => {
  assert.match(readme, /ليست داخل pg_dump/);
  assert.match(readme, /tvjghotcgsdzafnkeudn/);
  assert.match(readme, /قاعدة Supabase CLI المحلية/);
  assert.match(readme, /مجلد الوجهة جديد/);
});
