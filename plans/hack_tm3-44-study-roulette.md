# Темп подготовки и логика рулетки — Implementation Plan

> Выполнять последовательно через `executing-plans`, без сабагентов по AGENTS.md.

**Goal:** Показать темп подготовки на странице экзамена и предоставить общие функции темпа, вероятности и выбора билетов.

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
- UI меняется только для бейджа темпа и использования shared-формулы процентов; API/БД и тренажёр 45 вне задачи.
- Ветка `hack_tm3-44-study-roulette` от main; коммиты `hack_tm3-44: <type>: <description>`.

## Review Focus

- Завершённый или пустой экзамен получает completed даже после даты экзамена.
- Процент — доля done во всём экзамене, а не вероятность готовой пары.
- Фильтр unfinished включает только not_started/in_progress, исключая repeat.
- Замороженные массивы и объекты не изменяются; тип и поля билетов сохраняются.
- Последовательные вытягивания исчерпывают пул без пропусков и повторов.

### Task 1: Метрики подготовки

**Files:** создать `packages/shared/src/studyMetrics.ts` и `studyMetrics.test.ts`;
изменить `packages/shared/src/index.ts` для публичных экспортов.

**Interfaces:** `StudyPaceInput { totalTickets; doneTickets; daysLeft }` и
`StudyPace { remainingTickets; ticketsPerDay; status: 'completed' | 'urgent' | 'normal' }`;
`calculateStudyPace(input: StudyPaceInput): StudyPace`;
`calculatePassChance(input: Pick<StudyPaceInput, 'totalTickets' | 'doneTickets'>): number`.

- [x] Написать тесты completed/urgent/normal, округления темпа вверх,
  пустого экзамена и процентов 0/100/33/67, неизменности входа.
- [x] RED: `npm test -w @tracker/shared -- src/studyMetrics.test.ts`.
  Expected: отсутствие экспортов calculateStudyPace/calculatePassChance.
- [x] Реализовать формулы спецификации и экспортировать функции/типы.
- [x] GREEN: та же команда. Expected: все тесты метрик проходят.

### Task 2: Пул и случайный выбор

**Files:** создать `packages/shared/src/roulette.ts` и `roulette.test.ts`;
изменить `packages/shared/src/index.ts`.

**Interfaces:** `RoulettePoolMode = 'all' | 'unfinished' | 'repeat'`;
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
- [x] При доступной авторизации создать MR с `#hack_tm3-44`, добавить комментарий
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

### Task 4: Завершить DoD Сферы в существующем PR #233 (разрешено 2026-12-11)

**Files:** studyMetrics.ts/test, roulette.ts/test в packages/shared;
apps/web/src/features/exams/ExamTrackerPage.tsx, ExamStudyPace.test.tsx и trackerMetrics.ts;
specs/hack_tm3-44-study-roulette.md, specs/003-sprint2.md.

**Interfaces:** status normal; filter unfinished; calculatePassChance({ totalTickets, doneTickets }).

- [x] Обновить тесты контракта (normal/unfinished/счётчики); запустить RED:
  `npm test -w @tracker/shared -- src/studyMetrics.test.ts src/roulette.test.ts`.
  Expected: прежняя реализация не соответствует новым ожиданиям.
- [x] Исправить общие функции и добиться GREEN той же командой.
- [x] Добавить UI-тесты темпа: округление, фильтр, срочные даты, completed, пустой
  экзамен, изменение props и обе темы. RED: тестовому бейджу не соответствует UI.
- [x] Вывести бейдж около даты и использовать calculatePassChance в trackerMetrics.
  GREEN: `npm test -w @tracker/web -- src/features/exams/ExamTrackerPage.test.tsx src/features/exams/trackerMetrics.test.ts`.
- [x] Проверить UI через web-design-guidelines и браузер в обеих темах/mobile;
  выполнить авторское ревью diff без сабагентов.
- [x] Прогнать typecheck/build/test, lint файлов задачи и git diff --check;
  общий lint запускать с отдельным отчётом по известной ошибке main.
- [x] Закоммитить и запушить доработки; обновить заголовок и описание PR #233,
  исправив повреждённую кодировку описания; добавить итоговый комментарий в задачу.
- [x] После подтверждения DoD перевести задачу в done и запросить независимое ревью.

## Завершение реализации (2026-12-11)

- В ветку интегрирован актуальный main f58f01c, включая уже принятый PR #234.
- Все WIP-пункты реализованы: normal, unfinished, вероятность по счётчикам,
  бейдж темпа рядом с датой в обеих темах; спецификации обновлены.
- Свежие typecheck/build проходят, полный набор тестов 191/191:
  shared 73, api 40, web 78. ESLint файлов задачи и diff-check проходят.
- Общий lint сохраняет известную ошибку main EditExamDialog.tsx:36.
- Native Edge с mock API: normal/urgent/completed/empty, обе темы,
  desktop/mobile, фильтр/поиск, PATCH статуса и даты — PASS; скриншоты просмотрены.
- Бейдж использует исходные токены DESIGN.md. Для пустого/завершённого экзамена
  выбраны правдивые подписи вместо численного нулевого темпа.
- Выполнено отдельное авторское ревью diff; существенных замечаний нет.

## Передано на независимое ревью (2026-12-11)

- Реализация завершена коммитом 6051c18 и опубликована в существующем PR #233.
- WIP снят, заголовок и описание PR обновлены через поддерживаемый PATCH API,
  поскольку MCP не имеет инструмента редактирования PR. Точный UTF-8 текст проверен чтением API.
- Сфера подтверждает PR open/ready и опубликованный коммит реализации.
- В задаче размещён актуальный UTF-8 комментарий с результатами проверок;
  задача hack_tm3-44 переведена в done, статус прочитан и подтверждён.
- PR остаётся открытым для ревью сокомандника; слияние в main не выполнялось.
