const { spawnSync } = require('node:child_process');

const commands = [
  ['npm', ['run', 'type:check']],
  ['npm', ['run', 'eslint']],
  ['npm', ['run', 'stylelint']],
];

for (const [command, args] of commands) {
  const result = spawnSync(command, args, { stdio: 'inherit', shell: process.platform === 'win32' });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}
