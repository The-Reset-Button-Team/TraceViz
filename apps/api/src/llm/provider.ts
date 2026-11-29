/**
 * TutorProvider interface and implementations.
 *
 * C1: provider + prompts + filter (M5)
 */

export type TutorInput = {
  predicate: string;
  level: "question" | "pointer" | "answer";
  attemptCount: number;
  algorithm: string;
};

export interface TutorProvider {
  rephrase(input: TutorInput): Promise<string>;
}

// ---------------------------------------------------------------------------
// Circuit breaker
// ---------------------------------------------------------------------------

export interface CircuitBreakerOptions {
  failureThreshold?: number;
  cooldownMs?: number;
}

export class CircuitBreakerProvider implements TutorProvider {
  private failures = 0;
  private openUntil = 0;
  private readonly failureThreshold: number;
  private readonly cooldownMs: number;

  constructor(
    private readonly inner: TutorProvider,
    options: CircuitBreakerOptions = {},
  ) {
    this.failureThreshold = options.failureThreshold ?? 5;
    this.cooldownMs = options.cooldownMs ?? 30_000;
  }

  get state(): "closed" | "open" {
    if (this.failures >= this.failureThreshold && Date.now() < this.openUntil) {
      return "open";
    }
    return "closed";
  }

  async rephrase(input: TutorInput): Promise<string> {
    if (this.state === "open") {
      throw new Error("LLM circuit breaker is open");
    }
    try {
      const reply = await this.inner.rephrase(input);
      this.failures = 0;
      return reply;
    } catch (err) {
      this.failures += 1;
      if (this.failures >= this.failureThreshold) {
        this.openUntil = Date.now() + this.cooldownMs;
      }
      throw err;
    }
  }
}

// ---------------------------------------------------------------------------
// Mock provider — deterministic, used in tests
// ---------------------------------------------------------------------------

export class MockTutorProvider implements TutorProvider {
  /**
   * Optional override to inject adversarial replies in tests.
   * When set, the mock returns this string instead of the default paraphrase.
   */
  public nextReply: string | null = null;

  async rephrase(input: TutorInput): Promise<string> {
    if (this.nextReply !== null) {
      const reply = this.nextReply;
      this.nextReply = null;
      return reply;
    }
    // Safe deterministic paraphrase that never leaks specifics
    return `Think about what the algorithm does at this step. (${input.level})`;
  }
}

// ---------------------------------------------------------------------------
// OpenAI-compatible provider (works with OpenAI, Azure, Ollama, etc.)
// ---------------------------------------------------------------------------

export interface OpenAIProviderConfig {
  apiKey: string;
  model: string;
  baseUrl?: string | undefined;
  timeoutMs: number;
  maxRetries: number;
}

export class OpenAITutorProvider implements TutorProvider {
  constructor(private readonly config: OpenAIProviderConfig) {}

  async rephrase(input: TutorInput): Promise<string> {
    const { buildSystemPrompt, buildUserPrompt } = await import(
      "./prompts/v1.js"
    );

    const body = {
      model: this.config.model,
      messages: [
        { role: "system" as const, content: buildSystemPrompt(input) },
        { role: "user" as const, content: buildUserPrompt(input) },
      ],
      temperature: 0.4,
      max_tokens: 200,
    };

    const baseUrl = (
      this.config.baseUrl ?? "https://api.openai.com/v1"
    ).replace(/\/+$/, "");

    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= this.config.maxRetries; attempt++) {
      if (attempt > 0) {
        // Exponential backoff with jitter: base 500ms
        const jitter = Math.random() * 200;
        const delay = 500 * 2 ** (attempt - 1) + jitter;
        await new Promise((r) => setTimeout(r, delay));
      }

      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        this.config.timeoutMs,
      );

      try {
        const res = await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${this.config.apiKey}`,
          },
          body: JSON.stringify(body),
          signal: controller.signal,
        });

        clearTimeout(timer);

        if (!res.ok) {
          const text = await res.text().catch(() => "");
          lastError = new Error(
            `LLM API ${String(res.status)}: ${text.slice(0, 200)}`,
          );
          // Retry on 429 or 5xx
          if (res.status === 429 || res.status >= 500) {
            continue;
          }
          throw lastError;
        }

        const json = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = json.choices?.[0]?.message?.content ?? "";
        return content.trim();
      } catch (err) {
        clearTimeout(timer);
        lastError =
          err instanceof Error ? err : new Error(String(err));
        if (
          lastError.name === "AbortError" ||
          lastError.message.includes("aborted")
        ) {
          lastError = new Error("LLM request timed out");
        }
        // Retry on timeout/network errors
        continue;
      }
    }

    throw lastError ?? new Error("LLM request failed");
  }
}

// ---------------------------------------------------------------------------
// Factory
// ---------------------------------------------------------------------------

export type ProviderName = "mock" | "openai";

export interface CreateProviderOptions {
  provider: string;
  apiKey?: string | undefined;
  model?: string | undefined;
  baseUrl?: string | undefined;
  timeoutMs: number;
  maxRetries: number;
}

export function createTutorProvider(
  options: CreateProviderOptions,
): TutorProvider {
  switch (options.provider) {
    case "mock":
      return new MockTutorProvider();
    case "openai":
      if (!options.apiKey) {
        throw new Error("LLM_API_KEY is required for openai provider");
      }
      return new OpenAITutorProvider({
        apiKey: options.apiKey,
        model: options.model ?? "gpt-4o-mini",
        baseUrl: options.baseUrl,
        timeoutMs: options.timeoutMs,
        maxRetries: options.maxRetries,
      });
    default:
      throw new Error(
        `Unknown LLM_PROVIDER: ${JSON.stringify(options.provider)}`,
      );
  }
}
