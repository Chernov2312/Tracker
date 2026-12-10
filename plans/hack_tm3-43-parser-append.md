# Парсер v2 и дозагрузка билетов — Implementation Plan

> Выполнять последовательно через `executing-plans`, без сабагентов по AGENTS.md.

**Goal:** Дополнять существующий экзамен билетами с единым парсером и живым предпросмотром.

**Architecture:** Расширить `parseTicketsText` в shared. Отдельная модалка использует
готовые shared-схемы и API дозагрузки; App обновляет query изменённого экзамена.

**Tech Stack:** TypeScript, React, TanStack Query, Tailwind v4, Zod, Vitest.

**Spec:** [Подтверждённое решение](../specs/hack_tm3-43-parser-append.md),
[Спринт 2, разделы 3 и 6](../specs/003-sprint2.md), [DESIGN.md](../DESIGN.md).

## Global Constraints

- Сохранить 100% обратной совместимости парсера со Спринтом 1.
- Общие схемы и типы запросов/ответов лежат строго в `packages/shared`.
- Не менять API, БД, чужие модули и функциональность задач 44–45.
- Новые элементы следуют токенам DESIGN.md в обеих темах; переключение темы вне задачи.
- Ветка `hack_tm3-43-parser-append`; коммиты `hack_tm3-43: <type>: <description>`.

## Review Focus

- Похожие на маркеры фразы, десятичные числа и второй маркер сохраняются.
- Пустые маркеры, NBSP, табуляции и CRLF дают тот же результат на клиенте и сервере.
- Сбой POST сохраняет ввод; повторный клик во время запроса не дублирует билеты.
- Смена экзамена/аккаунта не применяет результат к другому экзамену.
- Обновление списка не зависит от активных фильтров; прогресс учитывает новые билеты.

### Task 1: Общий парсер

**Files:** `packages/shared/src/parseTickets.ts`, `packages/shared/src/parseTickets.test.ts`.

**Interfaces:** сохраняется `parseTicketsText(rawTicketsText: string): ParsedTicket[]`.
Task 2 использует результат для предпросмотра; сервер уже использует эту функцию.

- [x] Добавить тесты всех четырёх префиксов, регистра, NBSP/табуляций между частями,
  пустых маркеров, похожих фраз, двойных маркеров, порядка/дубликатов и CRLF.
- [x] RED: `npm test -w @tracker/shared -- src/parseTickets.test.ts`.
  Expected: новые тесты префиксов падают, прежние тесты проходят.
- [x] Расширить только начальный regex; сохранить одно удаление и остальные правила.
- [x] GREEN: та же команда. Expected: все тесты парсера проходят.

### Task 2: Дозагрузка и интерфейс

**Files:** создать `apps/web/src/features/exams/AddTicketsDialog.tsx` и DOM-тест;
изменить `examsApi.ts`, `ExamTrackerPage.tsx`, `apps/web/src/App.tsx`, `apps/web/src/index.css`,
добавить `examsApi.test.ts`, `apps/web/src/App.appendTickets.test.tsx`.
Добавить jsdom и Testing Library только как dev dependencies для DOM-тестов;
в CSS определить используемые новыми элементами токены DESIGN.md и reduced motion.

**Interfaces:** `appendTickets(examId: string, input: AppendTicketsInput,
accessToken: string | null): Promise<AppendTicketsResponse>` использует
`AppendTicketsResponseSchema`. `AddTicketsDialog` получает exam, максимальный индекс,
accessToken, onClose и onAdded; кнопка страницы вызывает `onAddTickets`.

- [x] Добавить тесты API: URL/метод/авторизация/тело, валидный ответ,
  400/401/403/404/413/500, некорректный JSON/ответ, сетевая ошибка.
- [x] RED: `npm test -w @tracker/web -- src/features/exams/examsApi.test.ts`.
  Expected: отсутствует экспорт appendTickets.
- [x] Реализовать запрос в examsApi с существующим authHeaders и общей схемой ответа.
- [x] GREEN: та же команда. Expected: все тесты API проходят.
- [x] Добавить DOM-тесты модалки и App: предпросмотр, индексы после максимума,
  запрет пустого ввода, POST, pending/ошибки/retry, отмена и повторное открытие,
  смена экзамена и обновление готовности после добавления.
- [x] RED: `npm test -w @tracker/web -- src/features/exams/AddTicketsDialog.test.tsx src/App.appendTickets.test.tsx`.
  Expected: отсутствует модалка/кнопка.
- [x] Реализовать нативный dialog с autofocusing textarea и валидацией shared-схемой;
  pending блокирует поля, закрытие и повторную отправку. Ошибка сохраняет текст.
- [x] Подключить кнопку в панели билетов и модалку App, привязать lifecycle к
  examId/accessToken; после POST инвалидировать query именно изменённого экзамена.
- [x] GREEN: та же команда. Expected: DOM-сценарии проходят.

### Task 3: Проверка и передача на ревью

- [x] Проверить новые UI-файлы через web-design-guidelines и DESIGN.md.
- [x] `npm run typecheck`, `npm run build`, `npm test`, `npm run lint`.
  Expected: exit 0; `git diff --check` без ошибок.
- [x] Отдельно прочитать diff целиком и сверить со спецификацией;
  исправить существенные находки с регрессионными тестами.
- [ ] Закоммитить проверенные изменения, запушить ветку в origin.
- [ ] Создать MR в main с `#hack_tm3-43`, описанием и результатами проверок.
- [ ] Оставить комментарий в Сфере с веткой/MR/проверками, перевести задачу в done;
  вернуть пользователю ссылку и запросить ревью. Не сливать в main.
