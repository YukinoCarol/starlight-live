import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const SERVER_SRC = path.join(ROOT, 'server', 'standaloneServer.mjs');
const RELEASE_DIR = path.join(ROOT, 'release');

const BUNDLE_NAME = 'STARLIGHT_LIVE_星光现场_试玩版';
const PORTABLE_DIR = path.join(RELEASE_DIR, BUNDLE_NAME);
const ZIP_PORTABLE_WIN = path.join(RELEASE_DIR, `${BUNDLE_NAME}_Win64免安装版.zip`);
const ZIP_LITE_WEB = path.join(RELEASE_DIR, `${BUNDLE_NAME}_轻量通用版_需Node.zip`);

function formatMB(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

console.log('[1/4] 正在执行生产构建 (vite build)...');
execSync('npm run build', { cwd: ROOT, stdio: 'inherit' });

if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
  throw new Error('生产构建失败：未找到 dist/index.html');
}

console.log('[2/4] 正在组装试玩版目录...');
fs.rmSync(RELEASE_DIR, { recursive: true, force: true });
fs.mkdirSync(PORTABLE_DIR, { recursive: true });

// 复制前端产物（含 7 座真实 3D Livehouse 场馆 .stage）
copyDirRecursive(DIST_DIR, path.join(PORTABLE_DIR, 'dist'));

// 复制零依赖独立服务端
fs.copyFileSync(SERVER_SRC, path.join(PORTABLE_DIR, 'server.mjs'));

// 写入 Windows 一键启动器（CRLF，UTF-8）
const batContent = [
  '@echo off',
  'chcp 65001 >nul',
  'title STARLIGHT LIVE - 星光现场 试玩版',
  'cd /d "%~dp0"',
  'if not exist "%~dp0dist\\index.html" (',
  '    echo [错误] 未找到游戏资源目录 dist！',
  '    echo 请先把整个 ZIP 压缩包【全部解压】到文件夹后，再双击此文件启动。',
  '    pause',
  '    exit /b 1',
  ')',
  'if exist "%~dp0runtime\\node.exe" (',
  '    "%~dp0runtime\\node.exe" "%~dp0server.mjs"',
  ') else (',
  '    where node >nul 2>nul',
  '    if errorlevel 1 (',
  '        echo [错误] 未找到内置 runtime\\node.exe，且本机未安装 Node.js。',
  '        echo 请确认已将压缩包完整解压，或下载安装 Node.js 18+ 后重试。',
  '        pause',
  '        exit /b 1',
  '    )',
  '    node "%~dp0server.mjs"',
  ')',
  'pause',
  '',
].join('\r\n');
fs.writeFileSync(path.join(PORTABLE_DIR, '双击启动_星光现场.bat'), batContent, 'utf8');

// 写入 macOS / Linux 启动脚本（LF）
const shContent = [
  '#!/usr/bin/env bash',
  'cd "$(dirname "$0")"',
  'if ! command -v node >/dev/null 2>&1; then',
  '  echo "[错误] 未检测到 Node.js，请先安装 Node.js 18+ (https://nodejs.org)"',
  '  exit 1',
  'fi',
  'node ./server.mjs',
  '',
].join('\n');
fs.writeFileSync(path.join(PORTABLE_DIR, 'macOS_Linux启动.command'), shContent, 'utf8');

// 写入试玩操作说明
const readmeContent = [
  '==============================================================',
  '   ★ 星光现场 STARLIGHT LIVE · 中国地偶 3D Livehouse 试玩版 ★',
  '==============================================================',
  '',
  '【一、如何启动（零安装）】',
  '1. 请先将整个压缩包【全部解压】到任意本地文件夹（不要在压缩软件里直接双击）。',
  '2. Windows 用户直接双击：双击启动_星光现场.bat',
  '   - 程序会自动启动本地服务并弹出浏览器进入 3D 现场（默认 http://127.0.0.1:5173/）。',
  '   - 游玩期间请保持黑色命令行窗口开启，关闭黑框即退出程序。',
  '3. macOS / Linux 用户请安装 Node.js 18+ 后运行：bash macOS_Linux启动.command',
  '4. 推荐使用 Chrome / Edge 浏览器并开启硬件加速，以获得最流畅的 3D 舞台与灯光效果。',
  '',
  '【二、核心玩法 & 快捷键速查】',
  '- 移动 / 视角：WASD 走位 · 鼠标拖拽旋转视角 · C 切换第一/第三人称',
  '- 马赛（マサイ）：Space / 鼠标右键跳跃 · Q 锁定连续マサイ · F/G/J 左右手或双手指差し · Y 振り上げ · V 屈膝蓄力 · Shift 初動',
  '- 护栏与切推：K 柵ガタ（晃栏杆）· E 柵蹴り（蹬栏杆）· O 切换本命推成员应援色',
  '- 空中特技无缝衔接：リフト（起飞）↔ ダイブ（跳水）↔ サーフ（横滚冲浪）可在空中直接互切！',
  '- 暴力内场与日式硬核：',
  '  * モッシュ（Wall of Death 对冲 + 6 组 NPC 空中骑马战乱斗）',
  '  * ⚡ ハーコー（日式 Hardcore Mosh Pit）：开圈后 NPC 动态乱入，按数字键 1–6 或点右上角招式栏出招：',
  '    [1] ウィンドミル 大风车  [2] ピッキング 捡硬币扫地  [3] スピンキック 360°旋风腿',
  '    [4] フロアパンチ 砸地拳  [5] サイド突進 侧向突进    [6] ハーコー2ステ 硬核滑步',
  '- 真实场馆与地偶资料库：',
  '  * 内置 7 座真实 3D Livehouse 场馆（上海 MAO、新世界树剧场、广州太古仓/中大 MAO、NEO BAR 等）',
  '  * 内置 34 支真实中国地偶团体 & 24 首真实曲目，并在菜单中支持一键导入 B站外链/本地视频/标签页直投真 3D 巨幕！',
  '',
  '【三、常见问题】',
  '- 若 Windows SmartScreen 弹出“已保护你的电脑”，点击「更多信息」->「仍要运行」即可。',
  '- 若 5173 端口被占用，程序会自动顺延到 5174/5175 并自动打开正确地址。',
  '',
].join('\r\n');
fs.writeFileSync(path.join(PORTABLE_DIR, '试玩说明_README.txt'), readmeContent, 'utf8');

// 先打一个轻量通用版（不含 node.exe，体积小，适合对方已有 Node.js 或 macOS/Linux）
console.log('[3/4] 正在生成轻量通用版压缩包...');
execSync(
  `powershell -NoProfile -Command "Compress-Archive -Path '${PORTABLE_DIR}' -DestinationPath '${ZIP_LITE_WEB}' -CompressionLevel Optimal -Force"`,
  { stdio: 'inherit' }
);

// 再拷贝本机 node.exe 制成 Windows 64 位完全免安装双击即玩版
console.log('[4/4] 正在打包 Windows 64位免安装即玩版 (内嵌 Node 运行时)...');
const runtimeDir = path.join(PORTABLE_DIR, 'runtime');
fs.mkdirSync(runtimeDir, { recursive: true });
fs.copyFileSync(process.execPath, path.join(runtimeDir, 'node.exe'));

execSync(
  `powershell -NoProfile -Command "Compress-Archive -Path '${PORTABLE_DIR}' -DestinationPath '${ZIP_PORTABLE_WIN}' -CompressionLevel Optimal -Force"`,
  { stdio: 'inherit' }
);

const winSize = fs.statSync(ZIP_PORTABLE_WIN).size;
const liteSize = fs.statSync(ZIP_LITE_WEB).size;
console.log('');
console.log('✅ 打包完成！产物列表：');
console.log(`  1. Win64 免安装版（推荐发给朋友直接双击玩）: ${ZIP_PORTABLE_WIN} (${formatMB(winSize)})`);
console.log(`  2. 轻量通用版（跨平台/对方已装 Node.js）    : ${ZIP_LITE_WEB} (${formatMB(liteSize)})`);
console.log(`  3. 解压即玩目录                             : ${PORTABLE_DIR}`);
