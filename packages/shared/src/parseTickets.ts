const LEADING_NUMBERING_RE = /^(?:\d+[.)]|\d+\s+-|[-*])(?=\s|$)/;

export interface ParsedTicket {
  orderIndex: number;
  title: string;
}

export function parseTicketsText(rawTicketsText: string): ParsedTicket[] {
  const lines = rawTicketsText.split(/\r?\n/);
  const result: ParsedTicket[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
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
