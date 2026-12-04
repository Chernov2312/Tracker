import { describe, expect, it } from 'vitest';
import { parseTicketsText } from './parseTickets.js';

describe('parseTicketsText', () => {
  it('splits lines, trims whitespace, drops empty lines, and strips numbering', () => {
    const input = [
      '  1. Предел последовательности  ',
      '',
      '2) Непрерывность функции',
      '3 - Теорема Ролля',
      '- Формула Тейлора',
      '* Интеграл Римана',
      '   4.   ',
      'Обычный вопрос без номера',
    ].join('\n');

    expect(parseTicketsText(input)).toEqual([
      { orderIndex: 1, title: 'Предел последовательности' },
      { orderIndex: 2, title: 'Непрерывность функции' },
      { orderIndex: 3, title: 'Теорема Ролля' },
      { orderIndex: 4, title: 'Формула Тейлора' },
      { orderIndex: 5, title: 'Интеграл Римана' },
      { orderIndex: 6, title: 'Обычный вопрос без номера' },
    ]);
  });

  it('handles CRLF line endings and returns empty array for blank input', () => {
    expect(parseTicketsText('1. Первый\r\n\r\n2. Второй\r\n')).toEqual([
      { orderIndex: 1, title: 'Первый' },
      { orderIndex: 2, title: 'Второй' },
    ]);
    expect(parseTicketsText('   \n\t\n  ')).toEqual([]);
  });

  it('preserves literal prefixes and duplicate questions', () => {
    const input = '3.14 в вычислениях\n-производная\n*\n10 -\n1) Повтор\n2. Повтор';

    expect(parseTicketsText(input)).toEqual([
      { orderIndex: 1, title: '3.14 в вычислениях' },
      { orderIndex: 2, title: '-производная' },
      { orderIndex: 3, title: 'Повтор' },
      { orderIndex: 4, title: 'Повтор' },
    ]);
  });
});
