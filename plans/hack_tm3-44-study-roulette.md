# Темп подготовки и логика рулетки — Implementation Plan

> Выполнять последовательно через `executing-plans`, без сабагентов по AGENTS.md.

**Goal:** Предоставить UI чистые функции темпа, вероятности, фильтрации и выбора билетов.

**Architecture:** `studyMetrics.ts` содержит два расчёта; `roulette.ts` формирует
пул и выбирает без замещения. История сессии и источник случайности передаются
явно, входные массивы не изменяются. Все функции экспортируются из shared.

**Tech Stack:** TypeScript, Vitest; без новых зависимостей.

**Spec:** [Подтверждённое решение](../specs/hack_tm3-44-study-roulette.md),
[Спринт 2, раздел 6](../specs/003-sprint2.md).

## Global Constraints

- Счётчики — целые неотрицательные, `doneTickets <= totalTickets`.
- `daysLeft` — целое число, включая ноль и отрицательные значения.
- RNG возвращает значение в `[0, 1)`; `count: 1 | 2`.
- Последний оставшийся билет выдаётся отдельно, новый цикл начинается позже.
- Не менять UI, API, БД или модули задач 43/45.
- Ветка `hack_tm3-44-study-roulette` от main; коммиты `hack_tm3-44: <type>: <description>`.

## Review Focus

- Завершённый или пустой экзамен получает completed даже после даты экзамена.
- Процент — доля done во всём экзамене, а не вероятность готовой пары.
- Фильтр unlearned включает только not_started/in_progress, исключая repeat.
- Замороженные массивы и объекты не изменяются; тип и поля билетов сохраняются.
- Последовательные вытягивания исчерпывают пул без пропусков и повторов.

### Task 1: Метрики подготовки

**Files:** создать `packages/shared/src/studyMetrics.ts` и `studyMetrics.test.ts`;
изменить `packages/shared/src/index.ts` для публичных экспортов.

**Interfaces:** `StudyPaceInput { totalTickets; doneTickets; daysLeft }` и
`StudyPace { remainingTickets; ticketsPerDay; status: 'completed' | 'urgent' | 'on_track' }`;
`calculateStudyPace(input: StudyPaceInput): StudyPace`;
`calculatePassChance(tickets: readonly Pick<TicketDto, 'status'>[]): number`.

- [x] Написать тесты completed/urgent/on_track, округления темпа вверх,
  пустого экзамена и процентов 0/100/33/67, неизменности входа.
- [x] RED: `npm test -w @tracker/shared -- src/studyMetrics.test.ts`.
  Expected: отсутствие экспортов calculateStudyPace/calculatePassChance.
- [x] Реализовать формулы спецификации и экспортировать функции/типы.
- [x] GREEN: та же команда. Expected: все тесты метрик проходят.

### Task 2: Пул и случайный выбор

**Files:** создать `packages/shared/src/roulette.ts` и `roulette.test.ts`;
изменить `packages/shared/src/index.ts`.

**Interfaces:** `RoulettePoolMode = 'all' | 'unlearned' | 'repeat'`;
`buildRoulettePool<T extends Pick<TicketDto, 'id' | 'status'>>(tickets: readonly T[], mode: RoulettePoolMode): T[]`;
`RouletteDraw<T> { selected: T[]; remaining: T[] }`;
`drawRouletteTickets<T>(pool: readonly T[], count: 1 | 2, random: () => number): RouletteDraw<T>`.

- [x] Написать тесты всех фильтров/пустых пулов, сохранения полей и frozen-входов;
  выбора 1/2, RNG 0 и близкого к 1, независимых массивов, последовательного
  исчерпания, последнего одиночного билета и нового цикла с обновлёнными статусами.
- [x] RED: `npm test -w @tracker/shared -- src/roulette.test.ts`.
  Expected: отсутствие экспортов buildRoulettePool/drawRouletteTickets.
- [x] Реализовать фильтрацию и выбор случайного индекса из копии оставшегося пула;
  удалять выбранный элемент из копии. Экспортировать функции и типы.
- [x] GREEN: та же команда. Expected: все тесты рулетки проходят.

### Task 3: Проверка и передача

- [x] Отдельно проверить весь diff по спецификации и Review Focus; без сабагентов.
- [x] Запустить `npm run typecheck`, `npm run build`, `npm test`, `npm run lint`,
  `git diff --check`. Expected: typecheck/build/test/diff-check exit 0; результат общего lint зафиксировать отдельно.
- [x] Закоммитить изменения и запушить ветку в origin.
- [ ] При доступной авторизации создать MR с `#hack_tm3-44`, добавить комментарий
  в Сферу и перевести задачу в done. При HTTP 401 сохранить точный статус блокировки.

## Результат проверки (2026-12-10)

- Коммит реализации `071ace1`, база `origin/main` — `b34f024`.
- Ветка `hack_tm3-44-study-roulette` опубликована в origin.
- После rebase прошли `npm run typecheck`, `npm run build`, `npm test`:
  133/133 (shared 51, api 40, web 42); `git diff --check` без ошибок.
- Добавлено 39 тестов, каждый набор проверен RED → GREEN.
- ESLint всех файлов задачи проходит. Общий `npm run lint` падает на унаследованной
  из main строке `apps/web/src/features/exams/EditExamDialog.tsx:36`:
  `Definition for rule 'react-hooks/exhaustive-deps' was not found`.
  Файл совпадает с origin/main и в рамках задачи 44 не менялся.
- Входные диапазоны чисел и RNG — предусловия из подтверждённого описания;
  вызывающая сторона обязана их соблюдать, нормализация не добавлялась.
- Авторское ревью выполнено последовательно без сабагентов по AGENTS.md;
  вспомогательные отсутствующие скрипты пайплайна заменены ручным учётом.
  Нужен независимый ревьюер перед слиянием.
- MR и обновление задачи заблокированы: свежий процесс sfera-mcp возвращает
  HTTP 401 для задач и Сфера Code. Статус задачи в Сфере не изменён.

## WIP PR и оставшиеся требования (2026-12-11)

- Открыт WIP PR #233: https://gateway-nsu.saas.sferaplatform.ru/sourcecode/projects/hack_t1/repos/hack_tm3-team3/pulls/233
- Свежие build/test перед созданием PR проходят: 133/133.
- Задача назначена Владимиру и переведена в inProgress; завершённой не считается.
- После восстановления доступа описание Сферы выявило расхождения с ранее
  подтверждённым решением: normal вместо on_track, unfinished вместо unlearned,
  calculatePassChance({ totalTickets, doneTickets }) вместо массива статусов.
- В DoD Сферы бейдж темпа в таблице свойств экзамена входит в задачу 44;
  в подтверждённом нами описании он был отнесён к задаче 45. Бейдж пока не реализован.
- До завершения требуется согласовать эти расхождения и выполнить оставшийся DoD.
- В описании WIP PR и комментарии задачи эти пункты перечислены явно.
- Автоматическая привязка задачи к PR вернула HTTP 500 при валидации sfera.task.
  Сам PR создан и проверен в списке PR, дубликат не создавался; ссылка есть в задаче.
