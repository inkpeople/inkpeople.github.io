# Recovery snapshot — RAMZES AI / Tattoo Manager

Это резервная копия исходников действующих Supabase Edge Functions на 2026-12-25.

- Ветка: `recovery/ai-system-source-2026-12-25`
- База: `master` commit `8fb2d36b35f27f7b884c73a9b4fd50436131baff`
- Источник: связанный Supabase project `ndetzxmpkfqcbzftaxtv`
- 22 функции, 26 исходных файлов; все 26 файлов побайтно сверены с live source.
- Read-only reference БД: типы, каталог 64 таблиц, 16 SQL-функций и 50 записей migration history.
- Инвентарь: [function-manifest.json](function-manifest.json)
- Технический отчёт: [RESTORE_REPORT.md](RESTORE_REPORT.md)
- Каноническая структура проекта: [supabase/](../supabase/)
- Карта восстановленных путей: [canonical-project-manifest.json](canonical-project-manifest.json)
- Синтетические проверки VK/Telegram: [ai-channel-integration.test.ts](../tests/ai-channel-integration.test.ts)
- CI проверки: [ai-system-recovery.yml](../.github/workflows/ai-system-recovery.yml)
- Снимок схемы БД и миграций: [database/README.md](database/README.md)

Важно: snapshot не развёртывает функции и не содержит значений production secrets или копий пользовательских данных. Слияние в master не выполнялось.
