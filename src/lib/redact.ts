// For server logs: no key may reach a log line (CLAUDE.md hard rule).
const KEY_ENV_VARS = ['FMP_API_KEY', 'GOOGLE_GENERATIVE_AI_API_KEY', 'SESSION_SECRET'] as const;

export function redactSecrets(value: unknown, max = 200): string {
  let msg = (value instanceof Error ? value.message : String(value)).replace(/\s+/g, ' ').trim();
  for (const name of KEY_ENV_VARS) {
    const secret = process.env[name];
    if (secret && secret.length >= 8) msg = msg.split(secret).join('[redacted]');
  }
  msg = msg
    .replace(/\b(api[_-]?key|access[_-]?token|token|key)=[^&\s]+/gi, '$1=[redacted]')
    .replace(/\b(x-api-key|x-goog-api-key|authorization)\s*:\s*\S+/gi, '$1: [redacted]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, '[redacted]');
  return msg.slice(0, max);
}
