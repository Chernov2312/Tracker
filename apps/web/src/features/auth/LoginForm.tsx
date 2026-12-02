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
    <section className="animate-enter mx-auto w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950">Вход</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Войдите в аккаунт, чтобы открыть свои экзамены и прогресс подготовки.
        </p>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="login-email" className="block text-sm font-medium text-zinc-950">
            Электронная почта
          </label>
          <div className="relative mt-1.5">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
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
              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                errors.email ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
              }`}
            />
          </div>
          {errors.email && (
            <p id="login-email-error" role="alert" className="mt-1.5 text-xs text-red-600">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="login-password" className="block text-sm font-medium text-zinc-950">
            Пароль
          </label>
          <div className="relative mt-1.5">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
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
              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-10 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                errors.password ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Скрыть пароль' : 'Показать пароль'}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1 text-zinc-400 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
            >
              {showPassword ? (
                <EyeOff aria-hidden="true" className="size-4" />
              ) : (
                <Eye aria-hidden="true" className="size-4" />
              )}
            </button>
          </div>
          {errors.password && (
            <p id="login-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
              {errors.password}
            </p>
          )}
        </div>

        {mutation.isError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{mutation.error.message}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={mutation.isPending}
          className="spring-btn flex w-full items-center justify-center gap-2 rounded-lg bg-zinc-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
        >
          {mutation.isPending && <Loader2 aria-hidden="true" className="size-4 animate-spin" />}
          {mutation.isPending ? 'Входим…' : 'Войти'}
        </button>
      </form>

      {onNavigateRegister && (
        <p className="mt-5 text-center text-xs text-zinc-500">
          Нет аккаунта?{' '}
          <a
            href="/register"
            onClick={(event) => {
              event.preventDefault();
              onNavigateRegister();
            }}
            className="font-medium text-zinc-950 underline underline-offset-4 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            Зарегистрироваться
          </a>
        </p>
      )}
    </section>
  );
}
