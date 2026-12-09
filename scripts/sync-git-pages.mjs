import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const msg = process.argv.slice(2).join(' ').trim() || `Update STARLIGHT LIVE (${new Date().toISOString().slice(0, 16)})`;

function run(cmd, cwd = ROOT) {
  console.log(`> ${cmd}`);
  execSync(cmd, { cwd, stdio: 'inherit' });
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}

console.log('[1/4] 执行生产构建 (npm run build)...');
run('npm run build');

console.log('[2/4] 提交 main 分支变更...');
const status = execSync('git status --porcelain', { cwd: ROOT, encoding: 'utf8' }).trim();
if (status) {
  run('git add .');
  run(`git commit -m ${JSON.stringify(msg)}`);
} else {
  console.log('main 分支无新改动，跳过 commit。');
}

console.log('[3/4] 同步最新 dist 到 gh-pages 分支...');
const wt = path.join(os.tmpdir(), `starlight-gh-pages-${Date.now()}`);
try {
  run(`git worktree add "${wt}" gh-pages`);
  for (const entry of fs.readdirSync(wt)) {
    if (entry === '.git') continue;
    fs.rmSync(path.join(wt, entry), { recursive: true, force: true });
  }
  copyDir(DIST, wt);
  fs.writeFileSync(path.join(wt, '.nojekyll'), '');
  const wtStatus = execSync('git status --porcelain', { cwd: wt, encoding: 'utf8' }).trim();
  if (wtStatus) {
    run('git add -A', wt);
    run(`git commit -m ${JSON.stringify(`Deploy: ${msg}`)}`, wt);
  }
} finally {
  try {
    run(`git worktree remove "${wt}" --force`);
  } catch {
    fs.rmSync(wt, { recursive: true, force: true });
  }
}

console.log('[4/4] 推送 main 与 gh-pages 到 GitHub...');
run('git push origin main gh-pages');
console.log('✅ 已同步到 GitHub 与在线网页 https://yukinocarol.github.io/starlight-live/');
