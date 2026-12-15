---
name: opencode-go-team
description: >-
  使用「Antigravity 强模型定框架与终审 + OpenCode Go DeepSeek V4.1 Flash 写代码干活 + Antigravity Flash 轻模型跨家族异构审查」的四阶段高低搭配流水线。
  当用户要求省主模型额度、启用高低搭配、走高低搭配流水线、或用 DeepSeek V4.1 Flash + Gemini Flash 协同开发时使用此技能。
---

# 多模型四阶段高低搭配开发流水线（配置 1 · 跨家族异构最优版）

本技能最大化利用各档模型优势：
- **Antigravity 主模型（Neon / Pro）**：只做最高价值的「① 定架构 Spec」和「④ 目标终审」，省下 70%+ 高额度。
- **OpenCode Go `deepseek-v4.1-flash`**：扛下最耗 Token 的「② 写代码、改文件、修编译」，完全消耗 OpenCode Go 定额。
- **Antigravity 轻模型（`flash` / Carbon / Hydrogen 档）**：承担「③ 独立跨家族代码审查」和浏览器实机巡检，速度快、能直接核对上下文，与 DeepSeek 形成跨模型双保险（彻底不用偏慢的 GLM）。

## 适用门槛（自动分流）

- **极小改动（单文件 < 15 行、改文案/小样式）**：直接本地一次改完，不走 4 阶段，避免多轮传递反而变慢。
- **中等及以上任务（新功能、跨 2+ 文件修改、物理/动画/逻辑重构）**：严格执行下方四阶段闭环。

---

## 四阶段标准执行流程

### 阶段 ①：架构师定框架（Antigravity 主模型）
1. 仅读取最核心的接口/数据片段，不要把整个仓库全读进上下文。
2. 产出一份精炼、无歧义的 **Spec（蓝图）**：
   - **目标**：一句话说清最终要达到什么效果；
   - **改动范围**：明确允许修改的文件列表与每个文件的职责；
   - **技术约束**：不能破坏哪些现有机制、必须复用哪些函数/常量；
   - **验收清单**：3~5 条可客观验证的达标条件（构建通过、关键交互与边界行为）。

### 阶段 ②：执行工程师干活（MCP `opencode_implement` → `opencode-go/deepseek-v4.1-flash`）
- 调用 MCP 工具 `opencode_implement`，传入：
  - `spec`：阶段 ① 产出的完整蓝图；
  - `files`：相关文件列表；
  - `model`：`"opencode-go/deepseek-v4.1-flash"`；
  - `verifyCommand`：如 `"npm run build"`。
- 若构建失败，将报错信息作为补充约束再派发一次 `opencode_implement` 修复，不消耗主模型重写代码。

### 阶段 ③：跨家族独立监督审查（Antigravity `research` 子代理 `Model: "flash"`）
- **优先方式（默认）**：调用 `invoke_subagent(TypeName="research", Model="flash", Role="Independent Diff Reviewer", Prompt=...)`，在**全新隔离上下文**中审查 `git diff` 并可按需只读核对相关上下文，严格对照阶段 ① 验收清单给出 **`PASS`** 或 **`NEEDS_FIX`** + 具体文件名/行号修复指令。
- **备用方式**：若需完全不消耗 Antigravity 额度，可调用 MCP `opencode_review_diff(model="opencode-go/deepseek-v4.1-flash")`。
- 若审查返回 **`NEEDS_FIX`**：把问题清单直接打回阶段 ② `opencode_implement` 修复（最多 2 轮），修完再复审至 `PASS`。

### 阶段 ④：终审裁判验收（Antigravity 主模型）
- 主模型做最终目标把关：
  1. 核对阶段 ② 变更摘要与阶段 ③ `PASS` 审查报告，抽查关键逻辑；
  2. 涉及前端/3D 画面改动时，调用 `browser` 子代理（`Model: "flash"`）实机截屏，主模型用 `read_file` 亲自肉眼验收；
  3. 确认 100% 达到最初目标后交付并按项目规范同步 Git。

---

## 环境体检
首次使用或遇到异常时，调用 `opencode_health_check` 检查 CLI、`.env.opencode` Key 与模型可用性。
