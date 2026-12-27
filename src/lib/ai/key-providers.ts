// The companies a user can bring a key for, and what each thing is called when
// talking about it. Client-safe.

export type KeyProvider = "anthropic" | "google" | "openai";

export const KEY_PROVIDERS: Record<KeyProvider, { company: string; account: string; key: string; model: string }> = {
  anthropic: { company: "Anthropic", account: "Claude account", key: "Claude key", model: "Claude" },
  google: { company: "Google", account: "Google AI account", key: "Google key", model: "Google's image model" },
  openai: { company: "OpenAI", account: "OpenAI account", key: "OpenAI key", model: "OpenAI's image model" },
};
