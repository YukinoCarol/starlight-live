#!/usr/bin/env node
/**
 * opencode-go-team MCP Server (Zero-dependency Node 20+ Stdio JSON-RPC 2.0)
 *
 * Bridges Antigravity (Architect & Final Judge) with OpenCode CLI / OpenCode Go API
 * (Worker & Independent Diff Reviewer) for high/low model tiering.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const SERVER_INFO = {
  name: 'opencode-go-team',
  version: '0.1.0',
};

const DEFAULT_PROJECT_ROOT = process.env.OPENCODE_PROJECT_ROOT || process.cwd();
const DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';

// ---------------------------------------------------------------------------
// 1. .env.opencode loader (re-read per call so key edits apply immediately)
// ---------------------------------------------------------------------------
function loadProjectEnv(projectRoot) {
  const env = { ...process.env };
  const homeDir = os.homedir();
  const candidates = [
    path.join(homeDir, '.gemini', 'config', 'plugins', 'opencode-go-team', '.env.opencode'),
    path.join(homeDir, '.config', 'opencode', '.env.opencode'),
    path.join(projectRoot, '.env.opencode'),
    path.join(projectRoot, '.env.local'),
  ];
  for (const filePath of candidates) {
    if (!fs.existsSync(filePath)) continue;
    const raw = fs.readFileSync(filePath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx <= 0) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (val !== '') {
        env[key] = val;
      }
    }
  }
  return env;
}

// ---------------------------------------------------------------------------
// 2. Subprocess helper (safe on Windows without shell quote mangling)
// ---------------------------------------------------------------------------
function resolveCommand(cmd) {
  if (process.platform !== 'win32') return { bin: cmd, useShell: false };
  if (cmd === 'opencode') {
    const npmBin = process.env.APPDATA ? path.join(process.env.APPDATA, 'npm') : '';
    const exePath = npmBin ? path.join(npmBin, 'node_modules', 'opencode-ai', 'bin', 'opencode.exe') : '';
    if (exePath && fs.existsSync(exePath)) return { bin: exePath, useShell: false };
  }
  if (cmd === 'git') {
    for (const p of ['C:\\Program Files\\Git\\cmd\\git.exe', 'C:\\Program Files\\Git\\bin\\git.exe']) {
      if (fs.existsSync(p)) return { bin: p, useShell: false };
    }
  }
  return { bin: cmd, useShell: false };
}

function runProcess(cmd, args, { cwd, env, timeoutMs = 240_000 } = {}) {
  return new Promise((resolve) => {
    const { bin, useShell } = resolveCommand(cmd);
    const child = spawn(bin, args, {
      cwd,
      env,
      shell: useShell,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill('SIGTERM');
      } catch {}
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({ code: -1, stdout, stderr: `${stderr}\n${err.message}`.trim(), timedOut });
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code: code ?? -1, stdout, stderr, timedOut });
    });
  });
}

function runShellCommand(commandLine, { cwd, env, timeoutMs = 120_000 } = {}) {
  if (process.platform === 'win32') {
    return runProcess('powershell.exe', ['-NoProfile', '-Command', commandLine], { cwd, env, timeoutMs });
  }
  return runProcess('sh', ['-lc', commandLine], { cwd, env, timeoutMs });
}

function stripAnsi(text) {
  return String(text || '').replace(/\x1B\[[0-9;]*[A-Za-z]/g, '');
}

function truncateText(text, maxChars = 18_000) {
  const s = String(text || '');
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n\n...[truncated ${s.length - maxChars} chars]`;
}

// ---------------------------------------------------------------------------
// 3. Direct OpenCode Go HTTP helper (optional fast path for review/ask)
// ---------------------------------------------------------------------------
async function callOpenCodeGoHttp({ baseUrl, apiKey, model, systemPrompt, userPrompt, temperature = 0.2 }) {
  const cleanModel = model.includes('/') ? model.split('/').slice(1).join('/') : model;
  const endpoint = `${(baseUrl || DEFAULT_BASE_URL).replace(/\/+$/, '')}/chat/completions`;
  const sessionId = `ses_agy_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
      'x-opencode-session': sessionId,
    },
    body: JSON.stringify({
      model: cleanModel,
      temperature,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`OpenCode Go HTTP ${resp.status}: ${text.slice(0, 600)}`);
  }
  const data = JSON.parse(text);
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error(`OpenCode Go HTTP returned empty content: ${text.slice(0, 400)}`);
  }
  return { content, usage: data.usage || null, model: data.model || cleanModel };
}

// ---------------------------------------------------------------------------
// 4. OpenCode CLI runner using temp prompt file (avoids Windows quote limits)
// ---------------------------------------------------------------------------
async function runOpenCodeCli({ projectRoot, env, model, promptBody, shortInstruction, attachFiles = [], agent = null, timeoutMs = 240_000 }) {
  const tmpFile = path.join(os.tmpdir(), `opencode-brief-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.md`);
  fs.writeFileSync(tmpFile, promptBody, 'utf8');
  try {
    const args = ['run', '--pure', '--dir', projectRoot, '--model', model, '--auto'];
    if (env.OPENCODE_ATTACH_URL) args.push('--attach', env.OPENCODE_ATTACH_URL);
    if (env.OPENCODE_WORKER_VARIANT && !agent) args.push('--variant', env.OPENCODE_WORKER_VARIANT);
    if (agent) args.push('--agent', agent);
    args.push(`--file=${tmpFile}`);
    for (const f of attachFiles) {
      const abs = path.isAbsolute(f) ? f : path.join(projectRoot, f);
      // 跳过超大文件(>24KB)避免每轮重复塞爆上下文导致推理变慢；文件路径已写在任务单中供 Agent 按需分段读取
      if (fs.existsSync(abs) && fs.statSync(abs).size <= 24_576) {
        args.push(`--file=${abs}`);
      }
    }
    args.push('--', shortInstruction);
    const res = await runProcess('opencode', args, { cwd: projectRoot, env, timeoutMs });
    return {
      ...res,
      stdout: stripAnsi(res.stdout).trim(),
      stderr: stripAnsi(res.stderr).trim(),
    };
  } finally {
    try {
      fs.unlinkSync(tmpFile);
    } catch {}
  }
}

async function detectOpenCodeGoReady(projectRoot, env) {
  const hasEnvKey = Boolean(env.OPENCODE_API_KEY && env.OPENCODE_API_KEY.trim().length > 6);
  const authRes = await runProcess('opencode', ['auth', 'list'], { cwd: projectRoot, env, timeoutMs: 15_000 });
  const authText = stripAnsi(`${authRes.stdout}\n${authRes.stderr}`);
  const hasCliGoAuth = /opencode[- ]go/i.test(authText);
  return { hasEnvKey, hasCliGoAuth, authText: authText.trim() };
}

function resolveModelWithFallback(requestedModel, fallbackFreeModel, { hasEnvKey, hasCliGoAuth, allowFreeFallback }) {
  if (requestedModel.startsWith('opencode-go/') && !hasEnvKey && !hasCliGoAuth) {
    if (allowFreeFallback) {
      return {
        model: fallbackFreeModel,
        note: `未检测到 OpenCode Go 凭证，已自动回退至免费测试档 ${fallbackFreeModel}（填入 .env.opencode 的 OPENCODE_API_KEY 或运行 opencode auth login 后即自动切换为 ${requestedModel}）。`,
      };
    }
    return {
      model: null,
      error: `当前请求模型为 ${requestedModel}，但尚未检测到 OPENCODE_API_KEY 或 opencode auth login 凭证。请先在 .env.opencode 填入 OPENCODE_API_KEY，或运行 "opencode auth login" 选择 OpenCode Go，或传入 allowFreeFallback: true 先使用内置免费档试跑。`,
    };
  }
  return { model: requestedModel, note: null };
}

// ---------------------------------------------------------------------------
// 5. MCP Tool Definitions & Handlers
// ---------------------------------------------------------------------------
const TOOLS = [
  {
    name: 'opencode_health_check',
    description:
      '检查本机 opencode CLI 版本、OpenCode Go 认证状态、可用模型清单以及当前项目默认高低搭配模型配置。',
    inputSchema: {
      type: 'object',
      properties: {
        cwd: { type: 'string', description: '可选：目标项目根目录（默认当前试点项目）' },
      },
    },
  },
  {
    name: 'opencode_implement',
    description:
      '【阶段② 执行工程师】将架构师制定的清晰 Spec 派发给 OpenCode Go 高性价比模型（默认 DeepSeek V4.1 Flash）实际修改项目文件，并在完成后自动输出 git 变更摘要与可选构建/测试结果。',
    inputSchema: {
      type: 'object',
      required: ['spec'],
      properties: {
        spec: {
          type: 'string',
          description: '架构师给出的详细修改蓝图（目标、涉及文件、具体改动点、边界约束、验收标准）。',
        },
        files: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：重点参考的相对或绝对文件路径列表。',
        },
        model: {
          type: 'string',
          description: '可选：覆盖默认执行模型（如 opencode-go/deepseek-v4.1-flash 或 opencode/deepseek-v4.1-flash-free）。',
        },
        verifyCommand: {
          type: 'string',
          description: '可选：改完后自动运行的验证命令，例如 "npm run build"。',
        },
        allowFreeFallback: {
          type: 'boolean',
          description: '若尚未配置 OpenCode Go Key，是否允许自动回退到内置免费档试跑（默认 true）。',
        },
        cwd: { type: 'string', description: '可选：目标项目根目录。' },
      },
    },
  },
  {
    name: 'opencode_review_diff',
    description:
      '【阶段③ 独立监督审查员】新开完全独立的轻量模型上下文（默认 GLM-5.3 Flash / DeepSeek Flash），只对照原始目标审查当前 git diff 中的 Bug、逻辑遗漏、回归风险与越界改动，返回 PASS 或 NEEDS_FIX 审查报告。禁止修改任何文件。',
    inputSchema: {
      type: 'object',
      required: ['goal'],
      properties: {
        goal: {
          type: 'string',
          description: '原始用户目标与验收清单（由阶段①架构师制定）。',
        },
        model: {
          type: 'string',
          description: '可选：覆盖默认审查模型（默认读取 OPENCODE_REVIEWER_MODEL）。',
        },
        focusFiles: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：仅审查指定文件的 diff。',
        },
        preferHttp: {
          type: 'boolean',
          description: '若已配置 OPENCODE_API_KEY，是否优先走直连 OpenCode Go HTTP API 以获得极速审查（默认 true）。',
        },
        allowFreeFallback: {
          type: 'boolean',
          description: '未配置 Go Key 时是否自动回退到免费档审查（默认 true）。',
        },
        cwd: { type: 'string', description: '可选：目标项目根目录。' },
      },
    },
  },
  {
    name: 'opencode_ask',
    description:
      '【轻量问答/初诊】将代码阅读总结、报错初诊、样板草稿等低推理任务交给便宜模型，节省主模型高额度。禁止修改文件。',
    inputSchema: {
      type: 'object',
      required: ['prompt'],
      properties: {
        prompt: { type: 'string', description: '要咨询或总结的问题。' },
        files: {
          type: 'array',
          items: { type: 'string' },
          description: '可选：附带阅读的文件路径。',
        },
        model: { type: 'string', description: '可选：指定模型。' },
        preferHttp: { type: 'boolean', description: '无附件时优先直连 HTTP API（默认 true）。' },
        allowFreeFallback: { type: 'boolean', description: '未配置 Go Key 时是否回退免费档（默认 true）。' },
        cwd: { type: 'string', description: '可选：目标项目根目录。' },
      },
    },
  },
];

async function handleToolCall(name, args = {}) {
  const projectRoot = args.cwd ? path.resolve(args.cwd) : DEFAULT_PROJECT_ROOT;
  const env = loadProjectEnv(projectRoot);
  const workerDefault = env.OPENCODE_WORKER_MODEL || 'opencode-go/deepseek-v4.1-flash';
  const reviewerDefault = env.OPENCODE_REVIEWER_MODEL || 'opencode-go/deepseek-v4.1-flash';

  if (name === 'opencode_health_check') {
    const ver = await runProcess('opencode', ['--version'], { cwd: projectRoot, env, timeoutMs: 15_000 });
    const goReady = await detectOpenCodeGoReady(projectRoot, env);
    const modelsRes = await runProcess('opencode', ['models'], { cwd: projectRoot, env, timeoutMs: 20_000 });
    const allModels = stripAnsi(modelsRes.stdout)
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter((s) => /^(opencode|opencode-go)\//i.test(s));

    const summary = [
      `# OpenCode Go 协作通道体检报告`,
      `- 项目根目录: ${projectRoot}`,
      `- opencode CLI: ${ver.code === 0 ? stripAnsi(ver.stdout).trim() : `未检测到 (${ver.stderr})`}`,
      `- .env.opencode API Key: ${goReady.hasEnvKey ? '✅ 已填写' : '⚠ 未填写'}`,
      `- opencode auth 登录态 (OpenCode Go): ${goReady.hasCliGoAuth ? '✅ 已登录' : '⚠ 未登录（可运行 opencode auth login）'}`,
      `- 默认干活模型 (Worker): ${workerDefault}`,
      `- 默认审查模型 (Reviewer): ${reviewerDefault}`,
      `- 当前 CLI 直接可见模型 (${allModels.length} 个):`,
      ...allModels.slice(0, 20).map((m) => `  - ${m}`),
    ].join('\n');
    return summary;
  }

  if (name === 'opencode_implement') {
    const goReady = await detectOpenCodeGoReady(projectRoot, env);
    const resolved = resolveModelWithFallback(
      args.model || workerDefault,
      'opencode/deepseek-v4.1-flash-free',
      { ...goReady, allowFreeFallback: args.allowFreeFallback !== false }
    );
    if (resolved.error) return `ERROR: ${resolved.error}`;

    const filesList = Array.isArray(args.files) && args.files.length > 0
      ? `\n## 涉及文件路径（请按需分段读取相关行，勿整文件通读）\n${args.files.map((f) => `- ${f}`).join('\n')}\n`
      : '';
    const brief = [
      '# 执行工程师任务单（由架构师派发）',
      '',
      '你是一名严格遵循规范、行动迅捷的执行工程师。请直接修改工作区代码完成以下 Spec：',
      '- 严格遵守 Spec 限定的改动范围，不要顺手重构无关文件。',
      '- 遇到大文件时请直接搜索/分段读取需要改动的那几十行，避免耗时通读全文件。',
      '- 完成后用简洁的中文列表总结：修改了哪些文件、做了哪些核心改动、是否发现任何阻塞项。',
      filesList,
      '## Spec',
      args.spec,
    ].join('\n');

    const cliRes = await runOpenCodeCli({
      projectRoot,
      env,
      model: resolved.model,
      promptBody: brief,
      shortInstruction: '请阅读附带的任务单文件，直接在当前项目中完成全部代码修改并汇报修改摘要。',
      attachFiles: [],
      timeoutMs: 300_000,
    });

    const gitStatus = await runProcess('git', ['status', '--short'], { cwd: projectRoot, env, timeoutMs: 15_000 });
    const gitStat = await runProcess('git', ['diff', '--stat'], { cwd: projectRoot, env, timeoutMs: 15_000 });

    let verifySection = '';
    if (args.verifyCommand) {
      const vRes = await runShellCommand(args.verifyCommand, { cwd: projectRoot, env, timeoutMs: 120_000 });
      verifySection = [
        `## 自动验证命令: \`${args.verifyCommand}\``,
        `- 退出码: ${vRes.code} (${vRes.code === 0 ? '✅ PASS' : '❌ FAIL'})`,
        '```text',
        truncateText(stripAnsi(`${vRes.stdout}\n${vRes.stderr}`).trim(), 4000),
        '```',
      ].join('\n');
    }

    return [
      `# Stage ② 执行工程师汇报`,
      `- 使用模型: \`${resolved.model}\``,
      resolved.note ? `- 提示: ${resolved.note}` : null,
      `- CLI 退出码: ${cliRes.code}${cliRes.timedOut ? ' (TIMEOUT)' : ''}`,
      '',
      `## Worker 输出`,
      truncateText(cliRes.stdout || cliRes.stderr || '(无输出)', 6000),
      '',
      `## Git 变更文件`,
      '```text',
      stripAnsi(gitStatus.stdout).trim() || '(工作区无变更)',
      '```',
      gitStat.stdout.trim() ? '```text\n' + stripAnsi(gitStat.stdout).trim() + '\n```' : null,
      verifySection || null,
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (name === 'opencode_review_diff') {
    const goReady = await detectOpenCodeGoReady(projectRoot, env);
    const diffArgs = ['diff', '--unified=4'];
    if (Array.isArray(args.focusFiles) && args.focusFiles.length > 0) {
      diffArgs.push('--', ...args.focusFiles);
    }
    const diffRes = await runProcess('git', diffArgs, { cwd: projectRoot, env, timeoutMs: 15_000 });
    const statusRes = await runProcess('git', ['status', '--short'], { cwd: projectRoot, env, timeoutMs: 15_000 });
    const diffText = truncateText(diffRes.stdout.trim(), 36_000);
    const statusText = statusRes.stdout.trim();

    if (!diffText && !statusText) {
      return 'PASS\n\n当前 git 工作区没有任何未提交改动，无需审查。';
    }

    const systemPrompt = [
      '你是一名严格的独立代码审查员（Reviewer）。禁止修改任何文件。',
      '你的第一行输出必须是 `PASS` 或 `NEEDS_FIX` 之一。',
      '请对照【原始目标与验收清单】逐项核查以下 git diff：',
      '1. 是否完整实现了原始目标，有无遗漏需求或偷工减料？',
      '2. 是否存在语法错误、空引用、状态不同步、边界条件 Bug 或性能回归？',
      '3. 是否有越界修改无关代码？',
      '若为 NEEDS_FIX，请按严重程度列出具体文件名、问题说明和可直接执行的修复建议。输出简洁中文。',
    ].join('\n');

    const userPrompt = [
      '## 原始目标与验收清单',
      args.goal,
      '',
      '## Git Status',
      '```text',
      statusText || '(none)',
      '```',
      '',
      '## Git Diff',
      '```diff',
      diffText || '(仅有未跟踪新文件，无 tracked diff)',
      '```',
    ].join('\n');

    const requestedModel = args.model || reviewerDefault;
    const preferHttp = args.preferHttp !== false;

    // Fast path: direct OpenCode Go HTTP API when OPENCODE_API_KEY is configured
    if (preferHttp && goReady.hasEnvKey) {
      try {
        const res = await callOpenCodeGoHttp({
          baseUrl: env.OPENCODE_API_BASE_URL || DEFAULT_BASE_URL,
          apiKey: env.OPENCODE_API_KEY,
          model: requestedModel,
          systemPrompt,
          userPrompt,
        });
        return [
          `# Stage ③ 独立审查报告 (OpenCode Go HTTP 极速模式)`,
          `- 使用模型: \`${res.model}\``,
          res.usage ? `- Token 消耗: prompt=${res.usage.prompt_tokens ?? '?'} / completion=${res.usage.completion_tokens ?? '?'}` : null,
          '',
          res.content.trim(),
        ]
          .filter(Boolean)
          .join('\n');
      } catch (httpErr) {
        // Fall through to CLI if endpoint differs or subscription auth is CLI-only
        const fallbackNote = `HTTP 直连失败 (${httpErr.message})，自动切换 CLI 模式审查...`;
        const resolved = resolveModelWithFallback(requestedModel, 'opencode/deepseek-v4.1-flash-free', {
          ...goReady,
          allowFreeFallback: args.allowFreeFallback !== false,
        });
        if (resolved.error) return `${fallbackNote}\nERROR: ${resolved.error}`;
        const cliRes = await runOpenCodeCli({
          projectRoot,
          env,
          model: resolved.model,
          promptBody: `${systemPrompt}\n\n${userPrompt}`,
          shortInstruction: '请仅阅读附带的审查材料并输出 PASS 或 NEEDS_FIX 审查报告，绝对不要修改任何项目文件。',
          agent: 'plan',
          timeoutMs: 180_000,
        });
        return `# Stage ③ 独立审查报告 (CLI 模式)\n- ${fallbackNote}\n- 使用模型: \`${resolved.model}\`\n\n${truncateText(cliRes.stdout || cliRes.stderr, 8000)}`;
      }
    }

    const resolved = resolveModelWithFallback(requestedModel, 'opencode/glm-5.3-flash-free', {
      ...goReady,
      allowFreeFallback: args.allowFreeFallback !== false,
    });
    if (resolved.error) return `ERROR: ${resolved.error}`;

    const cliRes = await runOpenCodeCli({
      projectRoot,
      env,
      model: resolved.model,
      promptBody: `${systemPrompt}\n\n${userPrompt}`,
      shortInstruction: '请仅阅读附带的审查材料并输出 PASS 或 NEEDS_FIX 审查报告，绝对不要修改任何项目文件。',
      agent: 'plan',
      timeoutMs: 180_000,
    });

    return [
      `# Stage ③ 独立审查报告 (CLI 模式)`,
      `- 使用模型: \`${resolved.model}\``,
      resolved.note ? `- 提示: ${resolved.note}` : null,
      '',
      truncateText(cliRes.stdout || cliRes.stderr || '(无输出)', 8000),
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (name === 'opencode_ask') {
    const goReady = await detectOpenCodeGoReady(projectRoot, env);
    const requestedModel = args.model || reviewerDefault;
    const files = Array.isArray(args.files) ? args.files : [];

    if (args.preferHttp !== false && goReady.hasEnvKey && files.length === 0) {
      const res = await callOpenCodeGoHttp({
        baseUrl: env.OPENCODE_API_BASE_URL || DEFAULT_BASE_URL,
        apiKey: env.OPENCODE_API_KEY,
        model: requestedModel,
        systemPrompt: '你是一名高效的开发助手，请用简洁准确的中文直接回答，不废话。',
        userPrompt: args.prompt,
      });
      return `[${res.model}]\n\n${res.content.trim()}`;
    }

    const resolved = resolveModelWithFallback(requestedModel, 'opencode/glm-5.3-flash-free', {
      ...goReady,
      allowFreeFallback: args.allowFreeFallback !== false,
    });
    if (resolved.error) return `ERROR: ${resolved.error}`;

    const cliRes = await runOpenCodeCli({
      projectRoot,
      env,
      model: resolved.model,
      promptBody: args.prompt,
      shortInstruction: '请阅读附带问题与文件并用简洁中文直接回答，不要修改任何项目文件。',
      attachFiles: files,
      agent: 'plan',
      timeoutMs: 150_000,
    });
    return [
      `[${resolved.model}]`,
      resolved.note ? `(${resolved.note})` : null,
      '',
      truncateText(cliRes.stdout || cliRes.stderr || '(无输出)', 8000),
    ]
      .filter(Boolean)
      .join('\n');
  }

  throw new Error(`Unknown tool: ${name}`);
}

// ---------------------------------------------------------------------------
// 6. Minimal JSON-RPC 2.0 Stdio MCP Transport
// ---------------------------------------------------------------------------
function sendMessage(msg) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleJsonRpc(msg) {
  if (!msg || typeof msg !== 'object') return;
  const { id, method, params } = msg;

  // Notifications have no id and expect no response
  if (id === undefined || id === null) {
    return;
  }

  try {
    if (method === 'initialize') {
      sendMessage({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2024-11-05',
          capabilities: { tools: {} },
          serverInfo: SERVER_INFO,
        },
      });
      return;
    }

    if (method === 'ping') {
      sendMessage({ jsonrpc: '2.0', id, result: {} });
      return;
    }

    if (method === 'tools/list') {
      sendMessage({ jsonrpc: '2.0', id, result: { tools: TOOLS } });
      return;
    }

    if (method === 'tools/call') {
      const toolName = params?.name;
      const toolArgs = params?.arguments || {};
      const text = await handleToolCall(toolName, toolArgs);
      sendMessage({
        jsonrpc: '2.0',
        id,
        result: {
          content: [{ type: 'text', text: String(text) }],
        },
      });
      return;
    }

    sendMessage({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  } catch (err) {
    sendMessage({
      jsonrpc: '2.0',
      id,
      result: {
        isError: true,
        content: [{ type: 'text', text: `Tool execution error: ${err?.message || String(err)}` }],
      },
    });
  }
}

let buffer = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buffer += chunk;

  // Support both newline-delimited JSON-RPC (standard MCP stdio) and Content-Length framing
  while (true) {
    const trimmedStart = buffer.trimStart();
    if (!trimmedStart) {
      buffer = '';
      break;
    }

    if (trimmedStart.startsWith('Content-Length:')) {
      const headerEnd = buffer.indexOf('\r\n\r\n');
      if (headerEnd === -1) break;
      const header = buffer.slice(0, headerEnd);
      const match = /Content-Length:\s*(\d+)/i.exec(header);
      if (!match) {
        buffer = buffer.slice(headerEnd + 4);
        continue;
      }
      const len = Number(match[1]);
      const bodyStart = headerEnd + 4;
      if (Buffer.byteLength(buffer.slice(bodyStart), 'utf8') < len) break;
      const body = buffer.slice(bodyStart, bodyStart + len);
      buffer = buffer.slice(bodyStart + len);
      try {
        handleJsonRpc(JSON.parse(body));
      } catch (e) {
        process.stderr.write(`[opencode-go-team] JSON parse error: ${e.message}\n`);
      }
      continue;
    }

    const nlIdx = buffer.indexOf('\n');
    if (nlIdx === -1) break;
    const line = buffer.slice(0, nlIdx).trim();
    buffer = buffer.slice(nlIdx + 1);
    if (!line) continue;
    try {
      handleJsonRpc(JSON.parse(line));
    } catch (e) {
      process.stderr.write(`[opencode-go-team] JSON parse error: ${e.message}\n`);
    }
  }
});

process.stdin.on('end', () => {
  process.exit(0);
});
