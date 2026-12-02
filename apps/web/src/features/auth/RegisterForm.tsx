import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import {
  type RegisterFieldErrors,
  type RegisterFormValues,
  validateRegisterForm,
} from './registerValidation.js';

export interface RegisteredUser {
  id: string;
  email: string;
  createdAt: string;
}

export interface RegisterSuccessPayload {
  user: RegisteredUser;
  accessToken?: string;
}

interface RegisterFormProps {
  onSuccess?: (payload: RegisterSuccessPayload) => void;
  onNavigateLogin?: () => void;
}

const API_ERROR_MESSAGES: Record<string, string> = {
  EMAIL_ALREADY_EXISTS: 'Пользователь с такой электронной почтой уже зарегистрирован',
  INVALID_INPUT: 'Проверьте корректность электронной почты и пароля',
};

async function submitRegistration(input: {
  email: string;
  password: string;
}): Promise<RegisterSuccessPayload> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

  const body = (await response.json().catch(() => null)) as
    | { code?: string; user?: RegisteredUser; accessToken?: string }
    | null;

  if (!response.ok) {
    const mapped = body?.code ? API_ERROR_MESSAGES[body.code] : undefined;
    if (mapped) {
      throw new Error(mapped);
    }
    if (response.status === 409) {
      throw new Error(API_ERROR_MESSAGES.EMAIL_ALREADY_EXISTS);
    }
    throw new Error('Не удалось завершить регистрацию. Попробуйте ещё раз.');
  }

  if (!body?.user) {
    throw new Error('Некорректный ответ сервера');
  }

  return {
    user: body.user,
    accessToken: body.accessToken,
  };
}

export function RegisterForm({ onSuccess, onNavigateLogin }: RegisterFormProps) {
  const [values, setValues] = useState<RegisterFormValues>({
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [touched, setTouched] = useState<Record<keyof RegisterFormValues, boolean>>({
    email: false,
    password: false,
    confirmPassword: false,
  });
  const [errors, setErrors] = useState<RegisterFieldErrors>({});
  const [showPassword, setShowPassword] = useState(false);
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: submitRegistration,
    onSuccess: (payload) => {
      setRegisteredEmail(payload.user.email);
      onSuccess?.(payload);
    },
  });

  function updateField(field: keyof RegisterFormValues, nextValue: string) {
    const nextValues = { ...values, [field]: nextValue };
    setValues(nextValues);

    if (mutation.isError) {
      mutation.reset();
    }

    if (touched[field]) {
      const validation = validateRegisterForm(nextValues);
      setErrors((prev) => ({
        ...prev,
        [field]: validation.errors[field],
        ...(field === 'password' && touched.confirmPassword
          ? { confirmPassword: validation.errors.confirmPassword }
          : {}),
      }));
    }
  }

  function handleBlur(field: keyof RegisterFormValues) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const validation = validateRegisterForm(values);
    setErrors((prev) => ({ ...prev, [field]: validation.errors[field] }));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTouched({ email: true, password: true, confirmPassword: true });

    const validation = validateRegisterForm(values);
    setErrors(validation.errors);

    if (!validation.success) {
      return;
    }

    mutation.mutate(validation.data);
  }

  if (registeredEmail) {
    return (
      <section
        aria-live="polite"
        className="animate-enter mx-auto w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6"
      >
        <div className="flex items-start gap-3">
          <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div>
            <h2 className="text-base font-semibold text-zinc-950">Аккаунт создан</h2>
            <p className="mt-1 text-sm text-zinc-600">
              Вы зарегистрированы как <span className="font-medium text-zinc-950">{registeredEmail}</span>.
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="animate-enter mx-auto w-full max-w-sm rounded-xl border border-zinc-200 bg-white p-6">
      <div className="mb-6">
        <h2 className="text-xl font-semibold tracking-tight text-zinc-950">Регистрация</h2>
        <p className="mt-1 text-sm text-zinc-500">
          Создайте аккаунт, чтобы сохранять экзамены и прогресс по билетам.
        </p>
      </div>

      <form noValidate onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="register-email" className="block text-sm font-medium text-zinc-950">
            Электронная почта
          </label>
          <div className="relative mt-1.5">
            <Mail
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              id="register-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="student@nsu.ru"
              value={values.email}
              onChange={(event) => updateField('email', event.target.value)}
              onBlur={() => handleBlur('email')}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'register-email-error' : undefined}
              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                errors.email ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
              }`}
            />
          </div>
          {errors.email && (
            <p id="register-email-error" role="alert" className="mt-1.5 text-xs text-red-600">
              {errors.email}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="register-password" className="block text-sm font-medium text-zinc-950">
            Пароль
          </label>
          <div className="relative mt-1.5">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              id="register-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Минимум 6 символов"
              value={values.password}
              onChange={(event) => updateField('password', event.target.value)}
              onBlur={() => handleBlur('password')}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'register-password-error' : undefined}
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
            <p id="register-password-error" role="alert" className="mt-1.5 text-xs text-red-600">
              {errors.password}
            </p>
          )}
        </div>

        <div>
          <label htmlFor="register-confirm-password" className="block text-sm font-medium text-zinc-950">
            Повторите пароль
          </label>
          <div className="relative mt-1.5">
            <Lock
              aria-hidden="true"
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-zinc-400"
            />
            <input
              id="register-confirm-password"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Повторите пароль"
              value={values.confirmPassword}
              onChange={(event) => updateField('confirmPassword', event.target.value)}
              onBlur={() => handleBlur('confirmPassword')}
              aria-invalid={Boolean(errors.confirmPassword)}
              aria-describedby={
                errors.confirmPassword ? 'register-confirm-password-error' : undefined
              }
              className={`w-full rounded-lg border bg-white py-2 pl-9 pr-3 text-sm text-zinc-950 placeholder:text-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950 ${
                errors.confirmPassword ? 'border-red-500' : 'border-zinc-200 hover:border-zinc-300'
              }`}
            />
          </div>
          {errors.confirmPassword && (
            <p
              id="register-confirm-password-error"
              role="alert"
              className="mt-1.5 text-xs text-red-600"
            >
              {errors.confirmPassword}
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
          {mutation.isPending ? 'Создание аккаунта…' : 'Создать аккаунт'}
        </button>
      </form>

      {onNavigateLogin && (
        <p className="mt-5 text-center text-xs text-zinc-500">
          Уже есть аккаунт?{' '}
          <a
            href="/login"
            onClick={(event) => {
              event.preventDefault();
              onNavigateLogin();
            }}
            className="font-medium text-zinc-950 underline underline-offset-4 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-950"
          >
            Войти
          </a>
        </p>
      )}
    </section>
  );
}
