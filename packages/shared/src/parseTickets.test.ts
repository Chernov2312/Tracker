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

  it.each([
    'Билет 1. Предел функции',
    'Билет №12: Предел функции',
    'Вопрос 3) Предел функции',
    'Вопрос 4 - Предел функции',
    'бИлЕт 005. Предел функции',
    'ВОПРОС № 12: Предел функции',
    '\tБилет\t№\t12\t:\tПредел функции\t',
    '\u00a0Вопрос\u00a04\u00a0-\u00a0Предел функции\u00a0',
    'Билет\u00a0№12)\tПредел функции',
  ])('strips a named ticket marker from %j', (input) => {
    expect(parseTicketsText(input)).toEqual([{ orderIndex: 1, title: 'Предел функции' }]);
  });

  it('handles mixed formats, CRLF, empty markers, and duplicates in source order', () => {
    const input = [
      'Билет 1.', 'Билет №12:', 'Вопрос 3)', 'Вопрос 4 -', '\u00a0',
      'Билет 9. Первый', '2) Второй', '* Третий', 'ВОПРОС 10: Первый',
    ].join('\r\n');

    expect(parseTicketsText(input)).toEqual([
      { orderIndex: 1, title: 'Первый' },
      { orderIndex: 2, title: 'Второй' },
      { orderIndex: 3, title: 'Третий' },
      { orderIndex: 4, title: 'Первый' },
    ]);
  });

  it.each([
    'Билет в будущее', 'Вопрос о пределах', 'Билет 12', 'Вопрос №:',
    'Билетница 1. Текст', 'Билет1. Текст', 'Билет 3.14 в вычислениях',
    'Вопрос 4 -производная', 'Билет 1.Текст', '12: Текст', '3 . Текст',
  ])('preserves text resembling a marker: %j', (input) => {
    expect(parseTicketsText(input)).toEqual([{ orderIndex: 1, title: input }]);
  });

  it('removes only one leading marker and handles whitespace in legacy markers', () => {
    expect(parseTicketsText('Билет 1. - Тема\n1. Билет 2. Тема\n3\t-\tТема\n*\u00a0Тема')).toEqual([
      { orderIndex: 1, title: '- Тема' },
      { orderIndex: 2, title: 'Билет 2. Тема' },
      { orderIndex: 3, title: 'Тема' },
      { orderIndex: 4, title: 'Тема' },
    ]);
  });
});
