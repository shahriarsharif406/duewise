export type Delimiter = ',' | ';' | '\t';

export function detectDelimiter(firstLine: string): Delimiter {
  const counts: Record<Delimiter, number> = { ',': 0, ';': 0, '\t': 0 };
  let inQ = false;
  for (const ch of firstLine) {
    if (ch === '"') inQ = !inQ;
    else if (!inQ && ch in counts) counts[ch as Delimiter]++;
  }
  let best: Delimiter = ',';
  for (const d of [';', '\t'] as Delimiter[]) if (counts[d] > counts[best]) best = d;
  return best;
}

function firstLineOf(text: string): string {
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') inQ = !inQ;
    else if (c === '\n' && !inQ) return text.slice(0, i);
  }
  return text;
}

export function parseCsv(input: string): { rows: string[][]; delimiter: Delimiter; lines: number[] } {
  let text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const delimiter = detectDelimiter(firstLineOf(text));
  const rows: string[][] = [];
  const lines: number[] = [];
  let curLine = 1;
  let rowLine = 1;
  let row: string[] = [];
  let field = '';
  let inQ = false;
  const pushField = () => {
    row.push(field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    if (row.some((c) => c.trim() !== '')) {
      rows.push(row);
      lines.push(rowLine);
    }
    row = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') curLine++;
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQ = false;
      } else field += c;
    } else if (c === '"') {
      inQ = true;
    } else if (c === delimiter) {
      pushField();
    } else if (c === '\n') {
      pushRow();
      rowLine = curLine;
    } else field += c;
  }
  if (field !== '' || row.length > 0) pushRow();
  return { rows, delimiter, lines };
}
