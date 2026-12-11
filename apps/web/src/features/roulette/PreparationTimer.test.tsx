// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PreparationTimer } from './PreparationTimer.js';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.useRealTimers(); });
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const time = () => screen.getByLabelText('Время подготовки').textContent;

describe('PreparationTimer', () => {
  it('starts, pauses, and resumes actual elapsed time', () => {
    render(<PreparationTimer />);
    expect(time()).toBe('00:00');
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }));
    advance(2250);
    expect(time()).toBe('00:02');
    fireEvent.click(screen.getByRole('button', { name: 'Пауза' }));
    advance(3000);
    expect(time()).toBe('00:02');
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }));
    advance(1000);
    expect(time()).toBe('00:03');
  });

  it('resets and stops rather than restarting itself', () => {
    render(<PreparationTimer />);
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }));
    advance(61_000);
    expect(time()).toBe('01:01');
    fireEvent.click(screen.getByRole('button', { name: 'Сброс' }));
    advance(2000);
    expect(time()).toBe('00:00');
  });

  it('clears its interval when unmounted', () => {
    const { unmount } = render(<PreparationTimer />);
    fireEvent.click(screen.getByRole('button', { name: 'Старт' }));
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
