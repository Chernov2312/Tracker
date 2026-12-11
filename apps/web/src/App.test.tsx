import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { App } from './App.js';

function renderApp(props: Parameters<typeof App>[0] = {}) {
  return renderToStaticMarkup(
    <QueryClientProvider client={new QueryClient()}>
      <App {...props} />
    </QueryClientProvider>,
  );
}

describe('App', () => {
  it('renders the layout and announces the connection and session state while loading', () => {
    const html = renderApp();

    expect(html).toContain('href="#main-content"');
    expect(html).toContain('id="main-content"');
    expect(html).toContain('role="status"');
    expect(html).toContain('Проверяем подключение');
    expect(html).toContain('Проверяем сессию');
    expect(html).toContain('Переключить на тёмную тему');
  });

  it('redirects unauthenticated users on private routes to the login form', () => {
    const html = renderApp({ initialPath: '/', initialAuthStatus: 'unauthenticated' });

    expect(html).toContain('<h1');
    expect(html).toContain('Трекер подготовки к сессии');
    expect(html).toContain('Вход');
    expect(html).toContain('id="login-email"');
    expect(html).toContain('id="login-password"');
    expect(html).toContain('Зарегистрироваться');
    expect(html).not.toContain('У вас пока нет экзаменов');
  });

  it('renders the registration form on /register for unauthenticated users', () => {
    const html = renderApp({ initialPath: '/register', initialAuthStatus: 'unauthenticated' });

    expect(html).toContain('Регистрация');
    expect(html).toContain('id="register-email"');
    expect(html).toContain('id="register-password"');
    expect(html).toContain('id="register-confirm-password"');
    expect(html).toContain('Создать аккаунт');
  });

  it('keeps a public share link open without a session', () => {
    const html = renderApp({
      initialPath: '/share/public-token-public-token',
      initialAuthStatus: 'unauthenticated',
    });

    expect(html).toContain('Открываем экзамен');
    expect(html).not.toContain('id="login-email"');
  });

  it('renders the protected workspace, create exam button, and logout button for authenticated users', () => {
    const html = renderApp({
      initialPath: '/',
      initialAuthStatus: 'authenticated',
      initialUser: {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'student@nsu.ru',
        createdAt: '2026-12-02T12:00:00.000Z',
      },
    });

    expect(html).toContain('Добро пожаловать, student@nsu.ru');
    expect(html).toContain('Новый экзамен');
    expect(html).toContain('Выйти');
    expect(html).not.toContain('id="login-email"');
  });
});
