# Рулетка билетов — Implementation Plan

> Выполнять последовательно через executing-plans, без сабагентов по AGENTS.md.

**Goal:** Подготовка по случайному билету/паре с анимацией, секундомером,
скрытыми материалами, сохранением оценок и серией успешных ответов.

**Architecture:** App открывает отдельный RoulettePage с состоянием сессии,
переиспользует API и общие функции задачи 44. RouletteReel отвечает за
декоративную анимацию, PreparationTimer — за время, RouletteTicketCard — за
материалы и действия карточки. Новые API/зависимости не требуются.

**Tech Stack:** TypeScript, React, TanStack Query, Tailwind v4, Vitest/Testing Library.

**Spec:** [Подтверждённое решение](../specs/hack_tm3-45-ticket-roulette.md),
[Спринт 2, раздел 6](../specs/003-sprint2.md), [DESIGN.md](../DESIGN.md).

## Global Constraints

- Сохранить контракты задачи 44: all/unfinished/repeat, count 1/2, явный RNG.
- Последний одиночный билет выдаётся отдельно, повторов до исчерпания цикла нет.
- Серия меняется только после успешного PATCH; одна оценка на карточку за раунд.
- Один секундомер на раунд, материалы скрыты до явного запроса.
- Не добавлять AI-генерацию, зависимости, API, БД или постоянное хранение сессии.
- Ветка от main; зависимость PR #233 подключается в ветке, не сливается агентом в main.
- Коммиты строго `hack_tm3-45: <type>: <description>` на английском.
- Использовать существующие токены/компоненты; анимация учитывает reduced motion.

## Review Focus

- В смене пула и раунда нет пропусков/дублей, пустой пул остаётся управляемым.
- Двойной клик/ошибка сохранения не увеличивают серию и не дублируют PATCH.
- Старый запрос после смены экзамена/аккаунта не меняет чужую сессию/кеш.
- Таймер/анимация очищаются при выходе, фоновые задержки не теряют секунды.
- Материалы не показываются раньше запроса и не переносятся между раундами.

### Task 1: Компоненты времени и ленты

**Files:** PreparationTimer.tsx/test и RouletteReel.tsx в
`apps/web/src/features/roulette/`; стили использовать из текущей системы.

**Interfaces:** PreparationTimer без внешнего состояния, сбрасывается новым key;
RouletteReel({ pool, winner, animate }) с экспортом SPIN_DURATION_MS = 1600.

- [x] Написать RED-тест таймера: старт, пауза, продолжение, сброс, очистка.
- [x] Реализовать фактически прошедшее время и плавную ленту из 24 карточек,
  фиксирующую winner под центральным указателем; CSS без измерений layout.
- [x] GREEN: `npm test -w @tracker/web -- src/features/roulette/PreparationTimer.test.tsx`.

### Task 2: Сессия рулетки

**Files:** RoulettePage.tsx/test, RouletteTicketCard.tsx в той же папке.

**Interfaces:** RoulettePage({ exam, tickets, accessToken, onBack,
onRate: (id, 'done' | 'repeat') => Promise<void> }); общий RNG — Math.random.
RouletteTicketCard получает TicketDto, сохранённую оценку, loading/error,
accessToken и callback оценки; GET через fetchTicketDetails и общий query key.

- [x] RED: тесты пула/количества, циклов 1/2/остатка, reduced motion,
  анимации/блокировок, смены настроек, серии, ошибок/retry, материалов и Escape.
- [x] Реализовать usedIds для текущего пула, новый цикл после исчерпания,
  две ленты для пары, секундомер и чтение заметок/самопроверки без редактирования.
- [x] GREEN: `npm test -w @tracker/web -- src/features/roulette/RoulettePage.test.tsx`.

### Task 3: App и сохранение

**Files:** App.tsx, ExamTrackerPage.tsx, `apps/web/src/App.roulette.test.tsx`.

**Interfaces:** новый callback onOpenRoulette у страницы экзамена; переменные
существующей status mutation явно фиксируют examId/accessToken на момент вызова.

- [x] RED: вход по Dices, возврат, PATCH/серия/прогресс, ошибки, смена экзамена
  и аккаунта во время старого запроса, чистая сессия при повторном входе.
- [x] Подключить экран и breadcrumbs, сброс на навигации/выходе; инвалидировать
  исходный query key мутации. Готовность экзамена обновляется существующим кешем.
- [x] GREEN: `npm test -w @tracker/web -- src/App.roulette.test.tsx`.

### Task 4: Проверка и PR

- [x] Авторское ревью diff и web-design-guidelines по DESIGN.md.
- [x] Браузер: 1/2 билета, обе темы/mobile, центрирование ленты и reduced motion,
  секундомер, материалы, PATCH и обновление готовности/серии.
- [x] typecheck/build/test/lint/diff-check, coverage web/shared по актуальному CI.
  Expected: exit 0; настроенный порог покрытия — 80% строк.
- Закоммитить и запушить ветку, создать PR в main с #hack_tm3-45 и
  зависимостью #233 (если она ещё не принята); добавить комментарий и done в Сфере.
- Вернуть ссылку пользователю для независимого ревью, не сливать PR.
