#!/usr/bin/env node

const { spawnSync } = require('node:child_process');

const probe = spawnSync('fullstack-cli', ['--help'], {
  stdio: 'ignore',
  shell: true,
});

if (probe.error || probe.status === 127) {
  console.warn('[postinstall] fullstack-cli not found; skipping action plugin initialization.');
  process.exit(0);
}

const result = spawnSync('fullstack-cli', ['action-plugin', 'init'], {
  stdio: 'inherit',
  shell: true,
});

process.exit(result.status ?? 0);
