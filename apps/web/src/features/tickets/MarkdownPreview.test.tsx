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
});
