import type { BuiltinCommand, CommandCategory } from '../types/command';

export const COMMAND_CATEGORIES: readonly CommandCategory[] = [
  'Git',
  'npm',
  'Node.js',
  'Python',
  'PowerShell',
  'Linux',
  'Docker',
  'Other',
];

export const BUILTIN_COMMANDS: readonly BuiltinCommand[] = [
  {
    id: 'builtin-git-status',
    name: 'Compact Git Status',
    command: 'git status -sb',
    description:
      'Shows the current branch and a short summary of modified or untracked files.',
    category: 'Git',
    tags: ['git', 'status', 'branch'],
    example: 'git status -sb',
    argumentsNote:
      '-s: short output format; -b: include current branch and tracking info.',
    source: 'builtin',
  },
  {
    id: 'builtin-git-switch-branch',
    name: 'Create & Switch Branch',
    command: 'git switch -c <branch-name>',
    description: 'Creates a new branch from HEAD and switches to it immediately.',
    category: 'Git',
    tags: ['git', 'branch', 'switch'],
    example: 'git switch -c feat/command-center',
    argumentsNote:
      '-c: create a new branch; <branch-name>: name of the new branch.',
    source: 'builtin',
  },
  {
    id: 'builtin-git-log-graph',
    name: 'Oneline Commit Graph',
    command: 'git log --oneline --graph --decorate -n <count>',
    description: 'Displays recent commit history as a compact ASCII branch graph.',
    category: 'Git',
    tags: ['git', 'log', 'history'],
    example: 'git log --oneline --graph --decorate -n 15',
    argumentsNote:
      '--oneline: one commit per line; --graph: branch lines; -n <count>: limit commits.',
    source: 'builtin',
  },
  {
    id: 'builtin-npm-ci',
    name: 'Clean Dependency Install',
    command: 'npm ci',
    description:
      'Installs exact dependency versions from package-lock.json after clearing node_modules.',
    category: 'npm',
    tags: ['npm', 'install', 'ci'],
    example: 'npm ci',
    argumentsNote:
      'Requires package-lock.json and fails if package.json and lockfile are out of sync.',
    source: 'builtin',
  },
  {
    id: 'builtin-npm-outdated',
    name: 'Check Outdated Packages',
    command: 'npm outdated',
    description:
      'Lists installed packages that have newer current, wanted, or latest versions.',
    category: 'npm',
    tags: ['npm', 'dependencies', 'audit'],
    example: 'npm outdated --depth=0',
    argumentsNote: '--depth=0: inspect only top-level dependencies.',
    source: 'builtin',
  },
  {
    id: 'builtin-node-test',
    name: 'Run Node Native Test Runner',
    command: 'node --test <test-files>',
    description:
      'Runs tests using Node.js built-in test runner without external test frameworks.',
    category: 'Node.js',
    tags: ['node', 'test', 'runner'],
    example: 'node --test tests/*.test.ts',
    argumentsNote:
      '--test: enables native test runner; <test-files>: glob or file paths.',
    source: 'builtin',
  },
  {
    id: 'builtin-node-watch',
    name: 'Watch Mode Execution',
    command: 'node --watch <entry-file>',
    description:
      'Automatically restarts the Node.js process when imported files change.',
    category: 'Node.js',
    tags: ['node', 'watch', 'dev'],
    example: 'node --watch src/server.js',
    argumentsNote: '--watch: monitors imported modules for changes.',
    source: 'builtin',
  },
  {
    id: 'builtin-python-venv',
    name: 'Create Virtual Environment',
    command: 'python -m venv <env-dir>',
    description:
      'Creates an isolated Python virtual environment for project dependencies.',
    category: 'Python',
    tags: ['python', 'venv', 'environment'],
    example: 'python -m venv .venv',
    argumentsNote:
      '-m venv: invokes standard library venv module; <env-dir>: target folder.',
    source: 'builtin',
  },
  {
    id: 'builtin-python-http',
    name: 'Serve Static Directory',
    command: 'python -m http.server <port> --directory <path>',
    description:
      'Starts a simple local HTTP server to preview static files in a folder.',
    category: 'Python',
    tags: ['python', 'http', 'server'],
    example: 'python -m http.server 8000 --directory dist',
    argumentsNote: '<port>: TCP port to bind; --directory: root folder to serve.',
    source: 'builtin',
  },
  {
    id: 'builtin-ps-find-files',
    name: 'Recursive File Search',
    command: 'Get-ChildItem -Recurse -Filter "<pattern>"',
    description:
      'Lists files matching a wildcard pattern across all subdirectories in PowerShell.',
    category: 'PowerShell',
    tags: ['powershell', 'files', 'search'],
    example: 'Get-ChildItem -Recurse -Filter "*.ts"',
    argumentsNote:
      '-Recurse: traverse subdirectories; -Filter: provider-level filename pattern.',
    source: 'builtin',
  },
  {
    id: 'builtin-ps-select-string',
    name: 'Search Text in Files',
    command: 'Select-String -Path "<glob>" -Pattern "<regex>"',
    description:
      'Searches file contents for a text or regex pattern in PowerShell.',
    category: 'PowerShell',
    tags: ['powershell', 'grep', 'regex'],
    example: 'Select-String -Path "src/**/*.ts" -Pattern "IndexedDb"',
    argumentsNote:
      '-Path: file glob to scan; -Pattern: regular expression or literal string.',
    source: 'builtin',
  },
  {
    id: 'builtin-linux-rg',
    name: 'Fast Recursive Text Search',
    command: 'rg -n "<pattern>" <path>',
    description:
      'Searches files recursively using ripgrep while respecting .gitignore rules.',
    category: 'Linux',
    tags: ['linux', 'search', 'ripgrep'],
    example: 'rg -n "TODO" src/',
    argumentsNote: '-n: print line numbers; <pattern>: regex; <path>: target directory.',
    source: 'builtin',
  },
  {
    id: 'builtin-linux-tar',
    name: 'Create Compressed Tarball',
    command: 'tar -czvf <archive>.tar.gz <directory>',
    description: 'Archives and gzip-compresses a directory into a .tar.gz file.',
    category: 'Linux',
    tags: ['linux', 'archive', 'tar'],
    example: 'tar -czvf backup.tar.gz ./dist',
    argumentsNote:
      '-c: create; -z: gzip compress; -v: verbose; -f: output filename.',
    source: 'builtin',
  },
  {
    id: 'builtin-docker-compose-up',
    name: 'Rebuild & Start Compose Stack',
    command: 'docker compose up -d --build',
    description:
      'Builds images if needed and starts all services in detached mode.',
    category: 'Docker',
    tags: ['docker', 'compose', 'containers'],
    example: 'docker compose up -d --build',
    argumentsNote:
      '-d: run in background (detached); --build: rebuild images before starting.',
    source: 'builtin',
  },
  {
    id: 'builtin-docker-logs',
    name: 'Follow Container Logs',
    command: 'docker logs -f --tail <lines> <container>',
    description:
      'Streams live stdout/stderr logs from a running Docker container.',
    category: 'Docker',
    tags: ['docker', 'logs', 'debug'],
    example: 'docker logs -f --tail 100 api-server',
    argumentsNote:
      '-f: follow live output; --tail <lines>: show only the last N lines.',
    source: 'builtin',
  },
];

export const BUILTIN_COMMAND_IDS: ReadonlySet<string> = new Set(
  BUILTIN_COMMANDS.map((cmd) => cmd.id),
);
