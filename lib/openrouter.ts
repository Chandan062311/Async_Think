interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface ChatCompletionOptions {
  model?: string;
  maxTokens?: number;
  temperature?: number;
  topP?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
}

type OpenRouterResponse = {
  choices?: Array<{
    message?: { content?: string };
  }>;
  error?: { message?: string } | string;
  message?: string;
};

const DEFAULT_MODEL =   "deepseek/deepseek-chat";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

export async function callOpenRouter(
  messages: ChatMessage[],
  options: ChatCompletionOptions = {}
): Promise<string> {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error(
      "Missing OPENROUTER_API_KEY environment variable. Set it in your environment before invoking this API."
    );
  }

  const referer =
    process.env.OPENROUTER_REFERRER ??
    process.env.OPENROUTER_APP_URL ??
    "http://localhost:3000";
  const appTitle = process.env.OPENROUTER_APP_TITLE ?? "AI Team-Lead Race";
  const model = options.model ?? process.env.OPENROUTER_MODEL ?? DEFAULT_MODEL;
  const timeoutMs = options.timeoutMs ?? 25_000;

  let controller: AbortController | undefined;
  let timeout: ReturnType<typeof setTimeout> | undefined;

  if (!options.signal) {
    controller = new AbortController();
    timeout = setTimeout(() => controller?.abort(), timeoutMs);
  }

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "HTTP-Referer": referer,
        "X-Title": appTitle,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: options.maxTokens ?? 1000,
        temperature: options.temperature ?? 0.7,
        top_p: options.topP ?? 0.9,
      }),
      signal: options.signal ?? controller?.signal,
    });

    const rawBody = await response.text();
    let parsed: OpenRouterResponse | null = null;

    if (rawBody) {
      try {
        parsed = JSON.parse(rawBody) as OpenRouterResponse;
      } catch (parseError) {
        if (response.ok) {
          throw new Error(
            `OpenRouter returned a non-JSON payload: ${
              parseError instanceof Error ? parseError.message : String(parseError)
            }`
          );
        }
      }
    }

    if (!response.ok) {
      const status = response.status === 0 ? 502 : response.status;
      const fallbackMessage = rawBody || `OpenRouter request failed (${status})`;
      const normalizedMessage =
        (typeof parsed?.error === "string" ? parsed?.error : parsed?.error?.message) ??
        parsed?.message ??
        fallbackMessage;

      if (status === 401) {
        throw new Error("OpenRouter rejected the request. Double-check your API key and allowed models.");
      }

      if (status === 429) {
        throw new Error("OpenRouter rate limit reached. Pause for a moment and try again.");
      }

      throw new Error(normalizedMessage);
    }

    if (!parsed) {
      throw new Error("OpenRouter returned an empty payload");
    }

    const content = parsed?.choices?.[0]?.message?.content?.trim();

    if (!content) {
      throw new Error("OpenRouter returned an empty response");
    }

    return content;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("OpenRouter timed out. Try again in a few seconds.");
    }

    if (error instanceof Error) {
      throw error;
    }

    throw new Error("Failed to contact OpenRouter");
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
  }
}
