type ConfigRow = {
  targetValue?: string | null;
  description?: string | null;
};

function parseJsonObject(raw?: string | null): Record<string, unknown> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : null;
  } catch {
    return null;
  }
}

function objectMatchesProject(value: Record<string, unknown>, projectId: string): boolean {
  if (value.projectId === projectId) return true;

  const mappings = value.projectMappings;
  if (Array.isArray(mappings)) {
    return mappings.some((item) =>
      item && typeof item === 'object' && (item as Record<string, unknown>).projectId === projectId,
    );
  }

  return false;
}

export function configRowMatchesProject(row: ConfigRow, projectId?: string): boolean {
  if (!projectId) return true;

  const candidates = [
    parseJsonObject(row.targetValue),
    parseJsonObject(row.description),
  ].filter((item): item is Record<string, unknown> => Boolean(item));

  return candidates.some((item) => objectMatchesProject(item, projectId));
}

export function filterConfigRowsByProject<T extends ConfigRow>(rows: T[], projectId?: string): T[] {
  return rows.filter((row) => configRowMatchesProject(row, projectId));
}
