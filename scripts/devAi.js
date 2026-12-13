const fs = require('fs');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const rootDir = path.resolve(__dirname, '..');
const aiDir = path.join(rootDir, 'ai-service');
const isWin = process.platform === 'win32';

const venvPython = isWin
  ? path.join(aiDir, '.venv', 'Scripts', 'python.exe')
  : path.join(aiDir, '.venv', 'bin', 'python');

function findPython() {
  if (fs.existsSync(venvPython)) return { cmd: venvPython, prefixArgs: [] };

  for (const [cmd, prefixArgs] of [
    ['python', []],
    ['python3', []],
    ...(isWin ? [['py', ['-3']]] : []),
  ]) {
    const res = spawnSync(cmd, [...prefixArgs, '--version'], { stdio: 'ignore' });
    if (res.status === 0) return { cmd, prefixArgs };
  }
  return null;
}

const py = findPython();
if (!py) {
  console.error('\n[AI Service] Python 3.10+ is not installed or not in PATH.');
  console.error('1. Download & install Python from https://www.python.org/downloads/ (check "Add python.exe to PATH").');
  console.error('2. Open a NEW terminal and run:');
  console.error('   cd ai-service');
  console.error('   python -m venv .venv');
  console.error(isWin ? '   .\\.venv\\Scripts\\pip install -r requirements.txt' : '   ./.venv/bin/pip install -r requirements.txt');
  console.error('3. Then run: npm run dev:ai\n');
  process.exit(1);
}

const hasUvicorn = spawnSync(py.cmd, [...py.prefixArgs, '-c', 'import uvicorn, fastapi, sklearn, pandas, numpy'], {
  cwd: aiDir,
  stdio: 'ignore',
});

if (hasUvicorn.status !== 0) {
  console.error(`\n[AI Service] Python found (${py.cmd}), but ML dependencies are not installed yet.`);
  console.error('Run inside MarketSuite_Store\\ai-service:');
  console.error(
    fs.existsSync(venvPython)
      ? (isWin ? '  .\\.venv\\Scripts\\pip install -r requirements.txt' : '  ./.venv/bin/pip install -r requirements.txt')
      : '  python -m venv .venv && .\\.venv\\Scripts\\pip install -r requirements.txt'
  );
  process.exit(1);
}

const envFile = path.join(aiDir, '.env');
const args = [
  ...py.prefixArgs,
  '-m',
  'uvicorn',
  'app.main:app',
  '--host',
  process.env.AI_SERVICE_HOST || '127.0.0.1',
  '--port',
  process.env.AI_SERVICE_PORT || '8001',
  ...(fs.existsSync(envFile) ? ['--env-file', envFile] : []),
];

console.log(`[AI Service] Starting FastAPI ML service via ${py.cmd}...`);
const child = spawn(py.cmd, args, { cwd: aiDir, stdio: 'inherit' });
child.on('exit', (code) => process.exit(code ?? 0));
