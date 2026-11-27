import { describe, it, expect } from 'vitest';
import { parseCsv } from '../src/engine/csv';

describe('csv', () => {
  it('handles quotes', () => {
    const r = parseCsv('a,b\n"x, y","he said ""hi"""\n');
    expect(r.rows).toEqual([['a', 'b'], ['x, y', 'he said "hi"']]);
    expect(r.delimiter).toBe(',');
  });
  it('semicolon and CRLF', () => {
    const r = parseCsv('a;b\r\n1;2');
    expect(r.delimiter).toBe(';');
    expect(r.rows).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('BOM, blank lines, quoted newline', () => {
    const r = parseCsv('﻿a,b\n\n,\n"x\ny",2\n');
    expect(r.rows).toEqual([['a', 'b'], ['x\ny', '2']]);
  });
});
