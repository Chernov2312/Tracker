import { useMutation } from '@tanstack/react-query';
import type { UserDto } from '@tracker/shared';
import { AlertCircle, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { type LoginFieldErrors, type LoginFormValues, validateLoginForm } from './loginValidation.js';

export interface LoginSuccessPayload {
  user?: UserDto;
  accessToken: string;
}

interface LoginFormProps {
  onSuccess?: (payload: LoginSuccessPayload) => void;
  onNavigateRegister?: () => void;
}

const API_ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Неверная электронная почта или пароль',
  INVALID_INPUT: 'Проверьте корректность электронной почты и пароля',
};

async function submitLogin(input: {
  email: string;
  password: string;
}): Promise<LoginSuccessPayload> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const body = (await response.json().catch(() => null)) as
    | { code?: string; user?: UserDto; accessToken?: string }
    | null;

  if (!response.ok) {
    const mapped = body?.code ? API_ERROR_MESSAGES[body.code] : undefined;
    if (mapped) {
      throw new Error(mapped);
    }
    if (response.status === 401) {
      throw new Error(API_ERROR_MESSAGES.INVALID_CREDENTIALS);
    }
    throw new Error('Не удалось выполнить вход. Попробуйте ещё раз.');
  }

  if (!body?.accessToken) {
    throw new Error('Некорректный ответ сервера');
  }

  return {
    user: body.user,
    accessToken: body.accessToken,
  };
}

export function LoginForm({ onSuccess, onNavigateRegister }: LoginFormProps) {
  const [values, setValues] = useState<LoginFormValues>({
    email: '',
    password: '',
  });
  const [touched, setTouched] = useState<Record<keyof LoginFormValues, boolean>>({
    email: false,
    password: false,
  });
  const [errors, setErrors] = useState<LoginFieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);

  const mutation = useMutation({
    mutationFn: submitLogin,
    onSuccess: (payload) => {
      onSuccess?.(payload);
    },
  });

  function updateField(field: keyof LoginFormValues, nextValue: string) {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);

    if (mutation.isError) {
      mutation.reset();
    }

    if (touched[field]) {
      const validation = validateLoginForm(nextValues);
      setErrors((prev) => ({
        ...prev,
        [field]: validation.errors[field],
      }));
    }
  }

  function handleBlur(field: keyof LoginFormValues) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const validation = validateLoginForm(values);
    setErrors((prev) => ({ ...prev, [field]: validation.errors[field] }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched({ email: true, password: true });

    const validation = validateLoginForm(values);
    setErrors(validation.errors);

    if (!validation.success) {
      return;
    }

    mutation.mutate(validation.data);
  }

  return (
    <section className="animate-enter mx-auto w-full max-w-sm rounded-xl border border-border bg-surface p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold tracking-tight text-fg">Вход</h2>
        <p className="mt-1 text-sm text-fg-secondary">
          Войдите в аккаунт, чтобы открыть свои экзамены и прогресс подготовки.
        </p>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-sm font-medium text-fg">
            Электронная почта
          </label>
          <div className="relative mt-1.5">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            />
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="student@nsu.ru"
              value={values.email}
              onChange={(event) => updateField('email', event.target.value)}
              onBlur={() => handleBlur('email')}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-error' : undefined}
              className={`w-full rounded-lg border bg-surface-elevated py-2 pl-9 pr-3 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                errors.email ? 'border-danger-solid' : 'border-border hover:border-fg-muted'
              }`}
            />
          </div>
          {errors.email && (
            <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-danger-fg">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm font-medium text-fg">
            Пароль
          </label>
          <div className="relative mt-1.5">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-muted"
            />
            <input
              id="login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Ваш пароль"
              value={values.password}
              onChange={(event) => updateField('password', event.target.value)}
              onBlur={() => handleBlur('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-password-error' : undefined}
              className={`w-full rounded-lg border bg-surface-elevated py-2 pl-9 pr-10 text-sm text-fg placeholder:text-fg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg ${
                errors.password ? 'border-danger-solid' : 'border-border hover:border-fg-muted'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-fg-muted hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-danger-fg">
              {errors.password}
            </p>
          )}
        </div>

        {mutation.isError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-danger-bd bg-danger-bg px-3 py-2 text-xs text-danger-fg"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{mutation.error.message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="spring-btn flex w-full items-center justify-center gap-2 rounded-lg bg-cta px-4 py-2.5 text-sm font-medium text-cta-fg hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
        >
          {mutation.isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {mutation.isPending ? 'Входим…' : 'Войти'}
        </button>
      </form>

      {onNavigateRegister && (
        <p className="mt-5 text-center text-xs text-fg-secondary">
          Нет аккаунта?{' '}
          <a
            href="/register"
            onClick={(event) => {
              event.preventDefault();
              onNavigateRegister();
            }}
            className="font-medium text-fg underline underline-offset-4 hover:text-fg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-fg"
          >
            Зарегистрироваться
          </a>
        </p>
      )}
    </section>
  );
}
