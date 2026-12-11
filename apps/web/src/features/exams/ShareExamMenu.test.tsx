// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ShareExamMenu, sharePagePath, sharePageUrl } from './ShareExamMenu.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ShareExamMenu', () => {
  it('opens popover, toggles share access, copies link, and closes on Escape or outside click', async () => {
    const onEnable = vi.fn();
    const onDisable = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const { rerender } = render(
      <ShareExamMenu
        shareToken={null}
        pending={false}
        error={null}
        onEnable={onEnable}
        onDisable={onDisable}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Поделиться' }));
    expect(screen.getByRole('dialog', { name: 'Публичная ссылка' })).toBeTruthy();

    fireEvent.click(screen.getByRole('switch', { name: 'Доступ по ссылке' }));
    expect(onEnable).toHaveBeenCalledOnce();

    const token = 'public-token-1234567890123456';
    rerender(
      <ShareExamMenu
        shareToken={token}
        pending={false}
        error="Ошибка доступа"
        onEnable={onEnable}
        onDisable={onDisable}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('Ошибка доступа');
    expect(sharePagePath(token)).toBe(`/share/${token}`);
    expect(sharePageUrl(token)).toContain(`/share/${token}`);

    fireEvent.click(screen.getByRole('button', { name: 'Скопировать ссылку' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ссылка скопирована' })).toBeTruthy());
    expect(writeText).toHaveBeenCalledWith(sharePageUrl(token));

    fireEvent.click(screen.getByRole('switch', { name: 'Доступ по ссылке' }));
    expect(onDisable).toHaveBeenCalledOnce();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Поделиться' }));
    expect(screen.getByRole('button', { name: 'Скопировать ссылку' })).toBeTruthy();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
