# Схема базы данных

ER-диаграмма PostgreSQL по [схеме Drizzle](../apps/api/src/db/schema.ts) и [миграциям](../apps/api/drizzle).

```mermaid
erDiagram
    users ||..o{ refresh_sessions : "имеет сессии"
    users ||..o{ exams : "владеет экзаменами"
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
    }

    tickets {
        uuid id PK
        uuid exam_id FK
        integer order_index
        text title
        ticket_status status
        timestamptz updated_at
    }
```

- Все поля обязательны (`NOT NULL`). Все внешние ключи используют `ON DELETE CASCADE`.
- `ticket_status` — перечисление `not_started`, `in_progress`, `repeat`, `done`. Билет создаётся со статусом `not_started` по умолчанию.
- Индексы находятся на `refresh_sessions(user_id)`, `exams(user_id, created_at, id)` и `tickets(exam_id, order_index)`. Индекс экзаменов поддерживает фильтрацию по владельцу и сортировку списка от новых к старым.
