export const PROVIDER_TYPES = [
  {
    "value": "openrouter",
    "label": "OpenRouter",
    "hint": "Choose a model your account can access at openrouter.ai.",
    "base_url": "https://openrouter.ai/api/v1",
    "model": "openrouter/auto"
  },
  {
    "value": "ollama",
    "label": "Local Ollama",
    "hint": "Fetch lists models already installed on your PC.",
    "base_url": "http://127.0.0.1:11434/v1",
    "model": "llama3.2:3b"
  },
  {
    "value": "gemini",
    "label": "Google Gemini",
    "hint": "Get your own API key from Google AI Studio.",
    "base_url": "https://generativelanguage.googleapis.com/v1beta",
    "model": "gemini-2.5-flash"
  },
  {
    "value": "groq",
    "label": "Groq",
    "hint": "Get a key at console.groq.com.",
    "base_url": "https://api.groq.com/openai/v1",
    "model": "llama-3.3-70b-versatile"
  },
  {
    "value": "mistral",
    "label": "Mistral AI",
    "hint": "Get a key at console.mistral.ai.",
    "base_url": "https://api.mistral.ai/v1",
    "model": "mistral-small-latest"
  },
  {
    "value": "cerebras",
    "label": "Cerebras",
    "hint": "Fetch models available to your Cerebras account.",
    "base_url": "https://api.cerebras.ai/v1",
    "model": ""
  },
  {
    "value": "cloudflare",
    "label": "Cloudflare Workers AI",
    "hint": "Enter your Cloudflare Account ID and a token with Workers AI permission.",
    "base_url": "",
    "model": "@cf/meta/llama-3.1-8b-instruct"
  },
  {
    "value": "nvidia",
    "label": "NVIDIA NIM",
    "hint": "Fetch a model available to your NVIDIA account.",
    "base_url": "https://integrate.api.nvidia.com/v1",
    "model": ""
  },
  {
    "value": "sambanova",
    "label": "SambaNova",
    "hint": "Fetch models available to your SambaNova account.",
    "base_url": "https://api.sambanova.ai/v1",
    "model": ""
  },
  {
    "value": "together",
    "label": "Together AI",
    "hint": "Fetch models available to your Together account.",
    "base_url": "https://api.together.xyz/v1",
    "model": ""
  },
  {
    "value": "fireworks",
    "label": "Fireworks AI",
    "hint": "Enter a serverless model ID from your Fireworks account.",
    "base_url": "https://api.fireworks.ai/inference/v1",
    "model": ""
  },
  {
    "value": "deepinfra",
    "label": "DeepInfra",
    "hint": "Fetch models available to your DeepInfra account.",
    "base_url": "https://api.deepinfra.com/v1/openai",
    "model": ""
  },
  {
    "value": "deepseek",
    "label": "DeepSeek",
    "hint": "Use an API key with available DeepSeek balance.",
    "base_url": "https://api.deepseek.com/v1",
    "model": "deepseek-chat"
  },
  {
    "value": "anthropic",
    "label": "Anthropic Claude",
    "hint": "Fetch a Claude model available to your account.",
    "base_url": "https://api.anthropic.com/v1",
    "model": ""
  },
  {
    "value": "openai",
    "label": "OpenAI",
    "hint": "Get a key at platform.openai.com.",
    "base_url": "https://api.openai.com/v1",
    "model": "gpt-4o-mini"
  },
  {
    "value": "custom",
    "label": "Custom OpenAI-compatible",
    "hint": "Enter an OpenAI-compatible base URL and model ID.",
    "base_url": "",
    "model": ""
  }
];
