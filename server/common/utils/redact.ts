export const REDACTED_VALUE = '[REDACTED]';

const SENSITIVE_KEY_PATTERN = /(secret|token|password|credential|accesskey|authorization|apikey|api_key|(^|_)(ak|sk)($|_))/i;

export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).map(([key, item]) => {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        return [key, REDACTED_VALUE];
      }
      return [key, redactSensitive(item)];
    }),
  );
}

export function safeStringify(value: unknown): string {
  return JSON.stringify(redactSensitive(value));
}
