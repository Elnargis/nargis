'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

test('local environment and secret files are excluded from Git', () => {
  const ignore = fs.readFileSync('.gitignore', 'utf8');
  assert.match(ignore, /^\.env$/m);
  assert.match(ignore, /^\.env\.\*$/m);
  assert.match(ignore, /^!\.env\.example$/m);
  assert.match(ignore, /^\.dev\.vars$/m);
  assert.match(ignore, /^\.dev\.vars\.\*$/m);
});

test('Cloudflare Pages security headers include HSTS and restrictive browser protections', () => {
  const headers = fs.readFileSync('_headers', 'utf8');
  assert.match(headers, /^  Strict-Transport-Security: max-age=31536000$/m);
  assert.match(headers, /^  X-Content-Type-Options: nosniff$/m);
  assert.match(headers, /^  X-Frame-Options: DENY$/m);
  assert.match(headers, /^  Content-Security-Policy:/m);
});

test('Vite production build copies the Pages headers file into the deploy artifact', () => {
  const vite = fs.readFileSync('vite.config.js', 'utf8');
  assert.match(vite, /staticShellFiles[\s\S]*'_headers'/);
  assert.match(vite, /if\(file==='_headers'\)writeFileSync/);
});
