const name = "auto-rename-session";
const inject = ["sessionTitle", "systemPrompt", "commands", "llm"];

/** 标题长度上限，作为提示词约束告知模型，不在代码中硬性截断。 */
const DEFAULT_MAX_TITLE_CHARS = 20;
/** 生成标题时的输出上限，留足余量，避免模型输出超限报错。 */
const MAX_OUTPUT_TOKENS = 256;

function normalizeMessageCount(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count <= 0 || count > 50) {
    return 5;
  }
  return count;
}

function normalizeMaxTitleChars(value) {
  const count = Number(value);
  if (!Number.isInteger(count) || count <= 0 || count > 100) {
    return DEFAULT_MAX_TITLE_CHARS;
  }
  return count;
}

function promptText(messageCount, maxTitleChars) {
  return [
    `【会话自动重命名】在每次回复前，请先整理用户最近至多 ${messageCount} 条发送的信息（若当前会话的用户消息不足 ${messageCount} 条，则整理全部已有的用户消息），总结当前会话的主题与任务。`,
    `据此为当前会话生成一个简洁、准确、通顺自然的重命名名称（不超过 ${maxTitleChars} 个字，使用与用户相同的语言，不要使用引号、Markdown 或任何前缀）。`,
    `在回复的最开头，以“当前会话名称：xxx”的格式单独一行输出该名称，随后再正常回答用户的问题。`
  ].join("\n");
}

/** 从模型配置里挑选第一个可用的推理强度，与官方 provider 保持一致。 */
function selectReasoningEffort(model) {
  return model?.reasoning?.efforts?.[0]?.id;
}

/**
 * 清洗标题文本：取首个非空行、去除整行 ** 强调与首尾空白。
 * 不做硬性长度截断——标题长度由提示词约束，模型自行生成通顺自然的
 * 名称，避免生硬截断破坏语义或切断词语。
 */
function cleanTitle(rawText) {
  const lines = String(rawText ?? "").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim().replace(/\*\*/g, "").trim();
    if (trimmed.length > 0) {
      return trimmed;
    }
  }
  return "";
}

/** 把最近用户消息拼成供模型阅读的输入文本。 */
function frameMessages(messages) {
  return messages.map((m, i) => `${i + 1}. ${m.text}`).join("\n");
}

/** 标题生成的 system prompt：要求模型自行控制在长度内并保证通顺自然。 */
function systemPrompt(maxTitleChars, hasCurrentTitle) {
  return [
    "你是会话标题生成器。请根据用户最近的消息，为当前会话生成一个简洁、准确、通顺自然的标题。",
    "要求：",
    "1. 只输出一行纯文本标题，不要任何解释、前缀、引号或 Markdown。",
    "2. 使用与用户相同的语言，符合该语言正常的表达习惯，读起来自然通顺。",
    `3. 长度不超过 ${maxTitleChars} 个字符（中文按字计，英文按字母计），不要为了凑字数而硬凑，也不要在词语中间硬切。`,
    hasCurrentTitle
      ? "4. 若原有标题仍然准确且通顺，可原样返回原标题。"
      : "4. 准确概括当前会话的主题与任务。"
  ].join("\n");
}

/**
 * 调用 ctx.llm 生成标题。
 * 不 import 任何官方包：直接构造用户消息、累积 text-delta 文本。
 * 标题长度通过提示词约束，代码仅清洗、不截断。
 */
async function generateTitle(ctx, request, config, messageCount, maxTitleChars) {
  const messages = request.messages;
  if (!messages || messages.length === 0) {
    throw new Error("没有可用的用户消息用于生成标题");
  }
  const recent = messages.slice(-messageCount);
  const input = frameMessages(recent);
  const system = systemPrompt(maxTitleChars, request.currentTitle !== undefined);

  const route = request.route;
  if (!route) {
    throw new Error("未找到会话的模型路由，无法生成标题");
  }

  const messageRecords = [
    {
      content: [{ type: "text", text: input }],
      source: { kind: "auto-rename-session" }
    }
  ];

  const call = await ctx.llm.prepareCall(
    { ...route, maxTokens: MAX_OUTPUT_TOKENS },
    request.signal,
    (controls, model) => {
      const effort = selectReasoningEffort(model);
      return {
        ...controls,
        ...(effort === undefined ? {} : { reasoningEffort: effort })
      };
    }
  );

  const options = {
    ...call.config,
    messages: messageRecords,
    system,
    sessionId: request.session.id,
    purpose: "session-title",
    signal: request.signal
  };

  let text = "";
  for await (const chunk of call.stream(options)) {
    if (chunk && chunk.type === "text-delta" && typeof chunk.text === "string") {
      text += chunk.text;
    }
  }

  const title = cleanTitle(text);
  if (!title) {
    throw new Error("模型未生成有效标题");
  }

  return {
    title,
    messageSeqs: recent.map((m) => m.seq),
    model: route
  };
}

function apply(ctx, config = {}) {
  const messageCount = normalizeMessageCount(config.messageCount);
  const maxTitleChars = normalizeMaxTitleChars(config.maxTitleChars);

  if (config.injectPrompt !== false) {
    ctx.systemPrompt.section({
      name: "auto-rename-session",
      order: 500,
      text: promptText(messageCount, maxTitleChars)
    });
  }

  ctx.sessionTitle.register({
    id: "auto-rename-session",
    automatic: "all-prompts",
    async generate(request) {
      return generateTitle(ctx, request, config, messageCount, maxTitleChars);
    }
  });

  ctx.commands.register({
    name: "rename-session",
    description: "根据最近用户消息重新命名当前会话",
    handler: async (invocation) => {
      const session = invocation.agent?.session;
      if (!session) {
        return { kind: "error", text: "未找到当前会话，无法重命名" };
      }
      try {
        await ctx.sessionTitle.refresh(session, invocation.signal);
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        return { kind: "error", text: `重命名失败：${reason}` };
      }
      const title = ctx.sessionTitle.get(session)?.title;
      if (!title) {
        return { kind: "error", text: "未能生成新的会话名称" };
      }
      return { kind: "success", text: `会话已重命名为：${title}` };
    }
  });
}

export { apply, inject, name };
