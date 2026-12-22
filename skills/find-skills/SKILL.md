---
name: find-skills
description: "技能发现：用自然语言描述需求（如\"我想做一个海报\"\"帮我分析股票\"\"找个薅羊毛技能\"\"有没有做 XX 的技能\"），自动在本地技能目录和远程市场上搜索、比较并安装合适的技能。触发词：找技能、安装技能、技能推荐、技能发现、find skills、find-skill、skill discovery、install skill、有没有做XX的技能。"
version: "1.8.0"
---

# find-skills（codeyang 版场景技能匹配器）

场景驱动的技能发现引擎：用户描述需求，系统理解意图 → 在本机真实存在的技能目录和远程市场里联合搜索 → 推荐并安装。

## 本机环境（codeyang 项目）

这是本技能执行时的真实环境，**所有路径和命令都以这里为准**：

| 目录 | 是否入库 | 用途 |
|---|---|---|
| `<repo>/skills/` | ✅ git 追踪 | skillhub CLI 的安装位置，主战场 |
| `<repo>/.agents/skills/` | ❌ `.gitignore` 忽略 | 项目私有技能（ponytail 系列） |
| `~/.claude/skills/` | — 仓库外 | 全局用户级技能 |
| `~/.skillhub/skills/` | — 仓库外 | **本地已下载缓存**，直接复制即可，无需联网 |

安装器（本机唯一的技能安装工具）：

```powershell
python $env:USERPROFILE\.skillhub\skills_store_cli.py search  <关键词>
python $env:USERPROFILE\.skillhub\skills_store_cli.py install <slug> --namespace <org> --dir skills
python $env:USERPROFILE\.skillhub\skills_store_cli.py list
python $env:USERPROFILE\.skillhub\skills_store_cli.py upgrade
```

`install` 的 `--dir` 默认是相对路径 `./skills`，**必须从仓库根目录运行**，否则会装到别处。

> ⚠️ 原版（WorkBuddy）里的 `/Applications/WorkBuddy.app/.../builtin-skills/`、`~/.workbuddy/skills/`、`.workbuddy/skills/`、`~/.workbuddy/skills-marketplace/` **在本机都不存在**。codeyang 没有"官方内置技能"这一层，因此下文不再包含该步骤。

## 核心流程

### Step 1：理解用户场景

从用户的话里提取三样东西：

- **任务意图**：用户想做什么？
- **领域标签**：属于哪个领域？
- **搜索关键词**：中英文都要（远程搜索用）

示例：

| 用户说 | 意图 | 领域 | 关键词 |
|---|---|---|---|
| "我想做一个海报" | 设计/制图 | 内容创作 | poster, design, 海报, 设计 |
| "帮我分析今天的大盘" | 股票分析 | 金融 | stock, A股, 大盘, 分析 |
| "有没有做 Qt 界面设计的技能" | Qt/UI | 桌面开发 | qt, qml, ui, 界面 |

### Step 2：三层联合搜索

按顺序，命中即停（除非结果明显不相关，再往下找）。

#### 2.1 第一层：本地已安装

扫这三个目录，读每个 `SKILL.md` 的 YAML frontmatter 取 `name` 和 `description`：

```powershell
# 仓库技能（主）
Get-ChildItem skills -Directory | ForEach-Object { $_.Name }
Get-ChildItem skills -Recurse -Filter SKILL.md | Select-Object -ExpandProperty FullName

# 项目私有技能
Get-ChildItem .agents\skills -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }

# 全局用户技能
Get-ChildItem $env:USERPROFILE\.claude\skills -Directory -ErrorAction SilentlyContinue | ForEach-Object { $_.Name }
```

匹配优先级：

1. 用户场景关键词**直接出现在** description 里 → 高分
2. `name` 与用户意图高度相关 → 高分
3. description 与用户领域相关 → 中分

**去重**：同一个 name 在多个目录出现时，只保留最高优先级那条（`skills/` > `.agents/skills/` > `~/.claude/skills/`）。

#### 2.2 第二层：本地缓存（无需联网）

`~/.skillhub/skills/` 里已经下载过 14 个技能，命中就直接复制，省掉下载：

```powershell
Get-ChildItem $env:USERPROFILE\.skillhub\skills -Directory | ForEach-Object { $_.Name }

# 命中后安装到仓库
Copy-Item -Recurse "$env:USERPROFILE\.skillhub\skills\<name>" "skills\<name>"
```

#### 2.3 第三层：远程搜索

**① skillhub（首选，中文优化，本机 CLI 同源）**

```powershell
python $env:USERPROFILE\.skillhub\skills_store_cli.py search <中英文关键词> --search-limit 10
```

直接调 API 时注意：结果在 **`results`** 字段里（不是 `data`）。

```powershell
(Invoke-RestMethod "https://api.skillhub.cn/api/v1/search?q=<关键词>&limit=10").results
```

**② lightmake —— 实测是 skillhub 的镜像**

`https://lightmake.site/api/v1/search` 返回的 JSON 与 skillhub **逐字段相同**（同样的 `created_at`、`downloads`）。搜 skillhub 就够了，**不要为它单独再搜一遍**；只在 skillhub 不可用时拿它当备用。

**③ 虾评（中文技能重点来源，中文场景往往比 skillhub 更相关）**

Base URL 是 `https://xiaping.coze.com`（**不是** coze.site）。结果在 **`skills`** 字段里：

```powershell
(Invoke-RestMethod "https://xiaping.coze.com/api/skills/search?q=<关键词>&limit=10").skills
(Invoke-RestMethod "https://xiaping.coze.com/api/skills/<skill-id>")
(Invoke-RestMethod "https://xiaping.coze.com/api/skills/<skill-id>/download")
```

**④ GitHub（开源技能）**

```powershell
# 有 GITHUB_TOKEN 就带上，匿名只有 60 次/小时
$headers = @{}
if ($env:GITHUB_TOKEN) { $headers["Authorization"] = "Bearer $env:GITHUB_TOKEN" }

# 仓库搜索（匿名可用）
Invoke-RestMethod -Headers $headers "https://api.github.com/search/repositories?q=<关键词>+skill+in:name,description&per_page=10"

# 代码搜索 filename:SKILL.md 必须认证才能用
Invoke-RestMethod -Headers $headers "https://api.github.com/search/code?q=filename:SKILL.md+<关键词>&per_page=10"
```

GitHub 的结果要**人工判断**：这是代码搜索，可能返回非技能文件，必须确认里面真的有 `SKILL.md`。

### Step 3：推荐与安装

推荐时给出：技能名、来源（哪个市场）、一句话理由（**为什么匹配你的场景**）、安装命令。

安装（按来源选）：

```powershell
# skillhub / 已知 slug
python $env:USERPROFILE\.skillhub\skills_store_cli.py install <slug> --namespace <org> --dir skills

# 本地缓存
Copy-Item -Recurse "$env:USERPROFILE\.skillhub\skills\<name>" "skills\<name>"

# GitHub 仓库
git clone "https://github.com/<user>/<repo>.git" "skills/<skill-name>"
```

安装后**必须验证**：

```powershell
Test-Path "skills\<skill-name>\SKILL.md"
Get-Content "skills\<skill-name>\SKILL.md" -TotalCount 6   # 确认 frontmatter
```

`git clone` 会带上 `.git` 目录，装进 `skills/` 时会导致它变成 gitlink。要么克隆后删掉：

```powershell
Remove-Item -Recurse -Force "skills\<skill-name>\.git"
```

要么就装到被忽略的 `.agents/skills/` 里。

## 注意事项

- **`skills/` 不是 codeyang 运行时的加载路径**。我搜过整个 `src/`，没有任何代码读 `SKILL.md` 或 `skills/`——这个目录是给外部 agent（Claude Code 等）用的技能仓库。codeyang 自己读的是 `AGENTS.md` / `CODEYANG.md` / `CLAUDE.md`（见 `src/agent/system-prompt.ts`）。如果你想让某条指令对 codeyang 生效，写进 `AGENTS.md` 而不是这里。
- 装进 `skills/` 的东西**会进 git**（该目录受版本管理，当前 609 个已追踪文件）。不打算提交的技能请装到 `.agents/skills/`（已被 `.gitignore` 忽略）。
- `skills/.skills_store_lock.json` 记录了每个技能的来源、版本、安装时间；用 CLI 安装会自动更新它，手工 `Copy-Item` / `git clone` 不会。手工装的技能搜索时可能被 `upgrade` 忽略。
