#!/usr/bin/env node

const { existsSync } = require('node:fs');
const { spawnSync } = require('node:child_process');

if (process.platform !== 'darwin' || process.arch !== 'arm64') {
  process.exit(0);
}

const optionalPackages = [
  {
    name: '@rollup/rollup-darwin-arm64',
    version: '4.60.3',
    path: 'node_modules/@rollup/rollup-darwin-arm64',
  },
  {
    name: 'lightningcss-darwin-arm64',
    version: '1.32.0',
    path: 'node_modules/lightningcss-darwin-arm64',
  },
  {
    name: '@tailwindcss/oxide-darwin-arm64',
    version: '4.3.0',
    path: 'node_modules/@tailwindcss/oxide-darwin-arm64',
  },
];

for (const optionalPackage of optionalPackages) {
  if (existsSync(optionalPackage.path)) {
    continue;
  }

  console.log(`[install] ${optionalPackage.name} is missing; installing npm optional dependency workaround...`);

  const result = spawnSync(
    'npm',
    [
      'install',
      `${optionalPackage.name}@${optionalPackage.version}`,
      '--no-save',
      '--no-audit',
      '--no-fund',
      '--fetch-timeout=30000',
      '--fetch-retries=2',
    ],
    { stdio: 'inherit' },
  );

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
