# @local/auto-rename-session

一个 **DeepSeek Harness（DSH）** 插件，专注于**会话命名**，提供两项核心能力：

## 做什么

让会话始终拥有一个简洁、准确、能反映当前主题的名称，并把名称同步到对话中，方便识别、回顾与第三方收录。

## 功能特性

### 1. 每次发送前自动重命名会话
- **注入提示词**：在每次发送前，向模型注入一段指令，要求其整理用户最近 **至多 N 条** 发送的信息，总结当前会话的主题与任务。
- **自动生成名称**：本插件**注册自己的标题 provider**（id `auto-rename-session`，`automatic: 'all-prompts'`），在每次用户发送时用最近的用户消息调用模型生成简洁、准确的名称。为避免与官方会话标题 provider 冲突（`sessionTitle` 只允许一个 provider），插件在 `cordis.patch.yml` 中禁用官方的 `optional-session-title-all-prompts`。
- **长度约束**：标题长度通过**提示词约束**，要求模型自行生成不超过 `maxTitleChars` 个字符（默认 20，中文按字计、英文按字母计）的**通顺自然**的名称。代码只做文本清洗、**不做硬性截断**，避免生硬切断词语破坏语义，保证标题读起来自然合理。
- **名称回显**：会话名称同步显示在会话头部，并在模型回复开头以“当前会话名称：xxx”的格式输出，便于确认。
- **新会话友好**：当会话消息不足 N 条时，整理全部已有用户消息，不会出现空名称或错误。

### 2. 会话右键菜单“执行重命名”
- 在会话的**右键弹出菜单**中新增 **“执行重命名”** 按钮。
- 点击后通过远程命令调用宿主 `rename-session`，由宿主重新整理最近用户消息并刷新会话名称，适用于想手动触发、立即刷新名称的场景。

## 工作原理

- **宿主侧**（`index.js`）：
  - 通过 `ctx.systemPrompt.section()` 注入整理消息的提示词。
  - 通过 `ctx.sessionTitle.register()` 注册自定义标题 provider，在 `generate` 中调用 `ctx.llm.prepareCall()` 生成标题。标题长度通过提示词约束模型自行控制，代码仅清洗文本、不做硬性截断，保证标题通顺自然。
  - 通过 `ctx.commands.register()` 注册 `rename-session` 命令，内部调用 `ctx.sessionTitle.refresh()` 重新生成名称。
  - 不直接 import 任何官方包，仅通过 `ctx.systemPrompt`、`ctx.commands`、`ctx.sessionTitle`、`ctx.llm` 四个服务工作。
- **客户端侧**（`client.js`）：
  - 通过 `ctx.contextMenus.register()` 注册会话右键菜单项。
  - 点击时通过 `ctx.remote.commands.execute()` 调用宿主命令。

## 文件结构

```
auto-rename-session/
├── package.json        # 插件清单（bundle patch + client 声明）
├── cordis.patch.yml    # 宿主侧 bundle 插入补丁（含配置、禁用官方 provider）
├── index.js            # 宿主侧：提示词注入、标题 provider、rename-session 命令
├── client.js           # 客户端：会话右键菜单注册
└── README.md
```

## 配置

插件配置写在 `cordis.patch.yml` 中，可调字段如下：

| 字段 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `messageCount` | number | `5` | 提示词中要求整理的用户消息条数（1–50） |
| `injectPrompt` | boolean | `true` | 是否注入整理消息的提示词 |
| `maxTitleChars` | number | `20` | 标题长度上限，通过提示词约束模型；中文按字计、英文按字母计（1–100），不做硬性截断 |

标题模型的 `provider`、`model` 沿用当前会话的请求路由，不在本插件内配置。

## 依赖

- 宿主侧：不直接 import 任何 `@deepseek-ai/*` 包，通过 `ctx.systemPrompt`、`ctx.commands`、`ctx.sessionTitle`、`ctx.llm` 四个服务工作。
- 客户端：`@deepseek-ai/dsh-client-ui-context-menu`（右键菜单）、`@deepseek-ai/dsh-api-remotes`（远程命令调用，需注入 `remote.commands` 路径）。
- 自动重命名依赖宿主启用 `ctx.llm` 服务与 `ctx.sessionTitle` 服务（默认由 DSH base bundle 提供）。

## 安装

将本目录作为本地包加入 profile，并在 profile 的 `cordis.patch.yml` 中插入 bundle。

```yaml
# cordis.patch.yml
- insert:
    - id: auto-rename-session
      name: '@local/auto-rename-session'
      config:
        messageCount: 5
        injectPrompt: true
        maxTitleChars: 20
```

## 发布与获取

本插件在 GitHub 上维护远端仓库，并通过 **Release** 发布版本。

- **最新版本（推荐）**：第三方可直接使用 `releases/latest` 持续获取最新版本，无需合并，始终拿到最新代码。
- 发布的源码包**不带版本号**，解压即用，天然适配 `latest`。
