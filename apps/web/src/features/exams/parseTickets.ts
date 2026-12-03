const LEADING_NUMBERING_RE = /^(?:\d+[.)]|\d+\s+-|[-*])\s*/;

export interface ParsedTicketPreview {
  orderIndex: number;
  title: string;
}

export function parseTicketsText(rawText: string): ParsedTicketPreview[] {
  const lines = rawText.split(/\r?\n/);
  const result: ParsedTicketPreview[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    const cleaned = trimmed.replace(LEADING_NUMBERING_RE, '').trim();
    if (!cleaned) {
      continue;
    }

    result.push({
      orderIndex: result.length + 1,
      title: cleaned,
    });
  }

  return result;
}
