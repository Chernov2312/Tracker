import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarkdownPreview, parseMarkdownBlocks } from './MarkdownPreview.js';

describe('MarkdownPreview', () => {
  it('parses headings, lists, code fences, and paragraphs', () => {
    const blocks = parseMarkdownBlocks(
      [
        '## План ответа',
        '',
        '1. Определение предела',
        '2. Критерий Коши',
        '',
        '- Важное замечание',
        '',
        '```ts',
        'const eps = 0.01;',
        '```',
      ].join('\n'),
    );

    expect(blocks.map((block) => block.type)).toEqual(['heading', 'ol', 'ul', 'code']);
  });

  it('escapes raw HTML instead of rendering dangerous tags', () => {
    const html = renderToStaticMarkup(
      <MarkdownPreview content={'Обычный **текст** и <script>alert(1)</script>'} />,
    );

    expect(html).toContain('<strong');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>');
  });

  it('handles special code fence info strings, empty heading prefixes, and h4-h6 without hanging', () => {
    const blocks = parseMarkdownBlocks(
      [
        '## ',
        '#### Четвёртый уровень',
        '```c++',
        'int main() { return 0; }',
        '```',
        '```ts title="demo"',
        'const x = 1;',
        '```',
      ].join('\n'),
    );

    expect(blocks).toEqual([
      { type: 'paragraph', lines: ['## '] },
      { type: 'heading', level: 4, text: 'Четвёртый уровень' },
      { type: 'code', language: 'c++', code: 'int main() { return 0; }' },
      { type: 'code', language: 'ts title="demo"', code: 'const x = 1;' },
    ]);
  });
});
