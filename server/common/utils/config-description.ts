import { REDACTED_VALUE, redactSensitive } from './redact';

function parseJsonObject(description?: string): Record<string, unknown> | null {
  if (!description) return null;
  try {
    const parsed = JSON.parse(description) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function mergeRedactedValues(nextValue: unknown, currentValue: unknown): unknown {
  if (nextValue === REDACTED_VALUE) {
    return currentValue ?? nextValue;
  }

  if (Array.isArray(nextValue)) {
    const currentItems = Array.isArray(currentValue) ? currentValue : [];
    return nextValue.map((item, index) => mergeRedactedValues(item, currentItems[index]));
  }

  if (nextValue && typeof nextValue === 'object') {
    const currentObject = currentValue && typeof currentValue === 'object'
      ? currentValue as Record<string, unknown>
      : {};

    return Object.fromEntries(
      Object.entries(nextValue as Record<string, unknown>).map(([key, item]) => [
        key,
        mergeRedactedValues(item, currentObject[key]),
      ]),
    );
  }

  return nextValue;
}

export function redactConfigDescription(description?: string): string {
  const parsed = parseJsonObject(description);
  if (!parsed) return description ?? '';
  return JSON.stringify(redactSensitive(parsed));
}

export function mergeRedactedConfigDescription(nextDescription: string, currentDescription?: string): string {
  const next = parseJsonObject(nextDescription);
  const current = parseJsonObject(currentDescription);
  if (!next || !current) return nextDescription;
  return JSON.stringify(mergeRedactedValues(next, current));
}
