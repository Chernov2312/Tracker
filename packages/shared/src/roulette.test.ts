import { describe, expect, expectTypeOf, it, vi } from 'vitest';
import { buildRoulettePool, drawRouletteTickets, type RoulettePoolMode } from './index.js';

const fixtures = [
  { id: 'a', status: 'not_started', title: 'Пределы', notes: '' },
  { id: 'b', status: 'in_progress', title: 'Производные', notes: 'Правило цепочки' },
  { id: 'c', status: 'repeat', title: 'Интегралы', notes: 'Повторить замену' },
  { id: 'd', status: 'done', title: 'Ряды', notes: 'Признак Даламбера' },
  { id: 'e', status: 'done', title: 'Матрицы', notes: '' },
] as const;
const tickets = Object.freeze(fixtures.map(ticket => Object.freeze(ticket)));

describe('buildRoulettePool', () => {
  it.each<{ mode: RoulettePoolMode; ids: string[] }>([
    { mode: 'all', ids: ['a', 'b', 'c', 'd', 'e'] },
    { mode: 'unfinished', ids: ['a', 'b'] },
    { mode: 'repeat', ids: ['c'] },
  ])('builds the $mode pool preserving order, fields, and source objects', ({ mode, ids }) => {
    const pool = buildRoulettePool(tickets, mode);
    expect(pool.map(ticket => ticket.id)).toEqual(ids);
    expect(pool).not.toBe(tickets);
    for (const ticket of pool) expect(ticket).toBe(tickets.find(source => source.id === ticket.id));
    expectTypeOf(pool).toEqualTypeOf<(typeof tickets)[number][]>();
  });

  it.each<RoulettePoolMode>(['all', 'unfinished', 'repeat'])('handles an empty %s pool', mode => {
    expect(buildRoulettePool(Object.freeze([]), mode)).toEqual([]);
  });

  it('returns an empty result if no tickets match and does not change the source', () => {
    expect(buildRoulettePool(tickets.slice(3), 'unfinished')).toEqual([]);
    expect(buildRoulettePool(tickets.slice(3), 'repeat')).toEqual([]);
    expect(tickets).toEqual(fixtures);
  });
});

describe('drawRouletteTickets', () => {
  it.each([1, 2] as const)('returns empty arrays without calling RNG for an empty pool (count %i)', count => {
    const random = vi.fn(() => 0);
    const result = drawRouletteTickets(Object.freeze([]), count, random);
    expect(result).toEqual({ selected: [], remaining: [] });
    expect(result.selected).not.toBe(result.remaining);
    expect(random).not.toHaveBeenCalled();
  });

  it('selects the first ticket when RNG returns zero and preserves the other tickets', () => {
    const result = drawRouletteTickets(tickets, 1, () => 0);
    expect(result.selected).toEqual([tickets[0]]);
    expect(result.remaining).toEqual(tickets.slice(1));
    expect(result.selected[0]).toBe(tickets[0]);
    expectTypeOf(result.selected).toEqualTypeOf<(typeof tickets)[number][]>();
  });

  it('selects the last ticket when RNG is just below one', () => {
    expect(drawRouletteTickets(tickets, 1, () => 1 - Number.EPSILON)).toEqual({
      selected: [tickets[4]], remaining: tickets.slice(0, 4),
    });
  });

  it('selects two distinct tickets even if RNG repeats the same value', () => {
    const random = vi.fn(() => 0.5);
    const result = drawRouletteTickets(tickets, 2, random);
    expect(result.selected).toEqual([tickets[2], tickets[3]]);
    expect(result.remaining).toEqual([tickets[0], tickets[1], tickets[4]]);
    expect(random).toHaveBeenCalledTimes(2);
    expect(tickets).toEqual(fixtures);
  });

  it.each([1, 2] as const)('returns the last single ticket once (requested count %i)', count => {
    const random = vi.fn(() => 0.9);
    expect(drawRouletteTickets(Object.freeze([tickets[0]!]), count, random)).toEqual({
      selected: [tickets[0]], remaining: [],
    });
    expect(random).toHaveBeenCalledTimes(1);
  });

  it.each([1, 2] as const)('exhausts the pool without repeats or omissions (count %i)', count => {
    let remaining = buildRoulettePool(tickets, 'all');
    const selectedIds: string[] = [];
    const drawSizes: number[] = [];
    while (remaining.length > 0) {
      const result = drawRouletteTickets(remaining, count, () => 0.75);
      selectedIds.push(...result.selected.map(ticket => ticket.id));
      drawSizes.push(result.selected.length);
      remaining = result.remaining;
    }
    expect(selectedIds).toHaveLength(tickets.length);
    expect(new Set(selectedIds).size).toBe(tickets.length);
    expect([...selectedIds].sort()).toEqual(tickets.map(ticket => ticket.id));
    expect(drawSizes).toEqual(count === 1 ? [1, 1, 1, 1, 1] : [2, 2, 1]);
  });

  it('returns independent arrays without mutating the frozen source', () => {
    const result = drawRouletteTickets(tickets, 2, () => 0);
    result.selected.pop();
    result.remaining.pop();
    expect(tickets).toHaveLength(5);
    expect(tickets).toEqual(fixtures);
    expect(result.selected).not.toBe(result.remaining);
  });

  it('can start a new cycle using the latest statuses without retaining hidden history', () => {
    const oldPool = buildRoulettePool(tickets, 'unfinished');
    const result = drawRouletteTickets(oldPool, 2, () => 0);
    expect(result.remaining).toEqual([]);
    const updatedTickets = tickets.map(ticket => ticket.id === 'a' ? { ...ticket, status: 'done' as const } : ticket);
    const nextPool = buildRoulettePool(updatedTickets, 'unfinished');
    expect(nextPool.map(ticket => ticket.id)).toEqual(['b']);
    expect(drawRouletteTickets(nextPool, 2, () => 0).selected.map(ticket => ticket.id)).toEqual(['b']);
    expect(oldPool.map(ticket => ticket.id)).toEqual(['a', 'b']);
  });

  it('allows each remaining index to be selected by the corresponding RNG interval', () => {
    const possibleFirst = tickets.map((_, index) =>
      drawRouletteTickets(tickets, 1, () => (index + 0.5) / tickets.length).selected[0]?.id);
    expect(possibleFirst).toEqual(tickets.map(ticket => ticket.id));
  });
});
