# 多模型高低搭配自动路由规则（opencode-go-team）

当本插件已启用时，请按任务规模自动分流，最大化利用主模型与 OpenCode Go 额度：

1. **小改动（单文件 ≤ 15 行、改文案/小样式/简单查询）**：直接由主模型一次完成，不走多轮流水线。
2. **中大型开发任务（新功能、跨 2+ 文件改造、3D/物理/状态机编写、超过 30 行代码改动）**：
   - 自动遵循 `opencode-go-team` Skill 的 **配置 1 四阶段闭环**：
     - **① 架构师（主模型）**：最小化阅读关键接口，输出明确 Spec（目标、改动范围、约束、验收清单）；
     - **② 执行工程师（`opencode_implement` → `opencode-go/deepseek-v4.1-flash`）**：完成全部代码编辑与 `npm run build` / 单测；
     - **③ 独立监督审查（`invoke_subagent(TypeName="research", Model="flash")`）**：新开隔离上下文跨家族审查 `git diff`，返回 `PASS` / `NEEDS_FIX`（不通过打回阶段 ② 修正）；
     - **④ 终审裁判（主模型 + `browser` `flash` 实机验收）**：核对最初目标与实机截图后交付。
3. 严禁把 `.env.opencode` 中的 API Key 输出到聊天或提交到 Git。
