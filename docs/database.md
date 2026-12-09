# Схема базы данных

ER-диаграмма PostgreSQL по [схеме Drizzle](../apps/api/src/db/schema.ts) и [миграциям](../apps/api/drizzle).

```mermaid
erDiagram
    users ||..o{ refresh_sessions : "имеет сессии"
    users ||..o{ exams : "владеет экзаменами"
    users ||..o{ ai_usage : "делает AI-запросы"
    exams ||..o{ tickets : "содержит билеты"

    users {
        uuid id PK
        text email UK
        text password_hash
        timestamptz created_at
    }

    refresh_sessions {
        uuid id PK
        uuid user_id FK
        text token_hash
        timestamptz expires_at
    }

    exams {
        uuid id PK
        uuid user_id FK
        text title
        date exam_date
        timestamptz created_at
        text share_token UK
    }

    tickets {
        uuid id PK
        uuid exam_id FK
        integer order_index
        text title
        ticket_status status
        text notes
        jsonb self_check_items
        timestamptz updated_at
    }

    ai_usage {
        uuid id PK
        uuid user_id FK
        ai_usage_kind kind
        timestamptz created_at
    }
```

- `exams.share_token` уникален и принимает `NULL` для экзамена с выключенным шерингом. Остальные поля обязательны. Все внешние ключи используют `ON DELETE CASCADE`.
- `ticket_status` — перечисление `not_started`, `in_progress`, `repeat`, `done`. Билет создаётся со статусом `not_started` по умолчанию.
- Заметки и вопросы самопроверки по умолчанию пустые. `ai_usage_kind` принимает `notes` и `questions`.
- Индексы находятся на `refresh_sessions(user_id)`, `exams(user_id, created_at, id)`, `tickets(exam_id, order_index)` и `ai_usage(user_id, created_at)`. Индекс экзаменов поддерживает фильтрацию по владельцу и сортировку списка от новых к старым. Индекс обращений к AI поддерживает подсчёт дневного лимита пользователя.
