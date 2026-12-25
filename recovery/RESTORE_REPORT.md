# Восстановление исходного кода ИИ-системы RAMZES / Tattoo Manager

Дата снимка: 2026-12-25  
Репозиторий: `inkpeople/inkpeople.github.io`  
Ветка: `recovery/ai-system-source-2026-12-25`  
База ветки: `master` на commit `8fb2d36b35f27f7b884c73a9b4fd50436131baff`

## 1. Результат восстановления

В отдельную ветку выгружены актуальные исходники **22 активных Supabase Edge Functions** проекта `ndetzxmpkfqcbzftaxtv`. Сохранено 26 исходных файлов: по одному `index.ts` на функцию и четыре файла `deno.json` для функций с import map.

Исходники находятся в `recovery/edge-functions/<function-slug>/`. Версии и bundle SHA-256 зафиксированы в `recovery/function-manifest.json`.

Ветка содержит резервную копию исходников и документацию восстановления. Дополнительно сохранены TypeScript-типы БД, каталог 64 таблиц с колонками/ограничениями/индексами/RLS/триггерами, определения 16 пользовательских SQL-функций и список 50 применённых миграций. Production-функции не обновлялись, SQL не выполнялся на запись, секреты и реальные данные не переносились.

## 2. Проверка целостности

**Все 26 файлов для 22 функций побайтно сверены с актуальным source, полученным из Supabase, и совпали.** В частности, отдельно подтверждены четыре крупнейшие функции:
- `tattoo-manager-vk-ai` v262 — 240 943 байта;
- `tattoo-manager-api` v146 — 183 500 байт;
- `tattoo-manager-notifications` v113 — 121 844 байта;
- `tattoo-manager-bot` v67 — 41 610 байт.

Восьми ключевым функциям дополнительно проведён поиск распространённых форматов захардкоженных API-ключей/токенов — совпадений не найдено. Значения secrets из Supabase не экспортировались.

Это snapshot восстановления, а не сборка или проверенный deploy-артефакт. Исторические тела SQL-миграций не доступны через список миграций Supabase; в GitHub master найдено только два файла в `supabase/migrations`, без миграций AI/CRM. Поэтому каталог БД и функции SQL сохранены как read-only снимок текущего состояния, но это не заменяет историческую последовательность replayable migrations. Deno fmt/check, compile/typecheck и runtime-тесты после восстановления ещё не выполнялись.

## 3. Что обнаружено в работающей системе

### Выбор Supabase-проекта

Проверены оба подключённых проекта. Для текущей системы Tattoo Manager источником восстановления выбран `TattooManagerBackup` (`ndetzxmpkfqcbzftaxtv`): действующий `tattoo-manager-notifications` именно в этом проекте вызывает `https://ndetzxmpkfqcbzftaxtv.supabase.co/functions/v1/tattoo-manager-vk-ai`, а клиентский Mini App в `client.html` обращается к тому же проекту. Второй проект `inkpeople's Project` (`jgzzdsittnzomedvsspj`) содержит более старый набор `inkos-*` и старые версии общих функций; активного `tattoo-manager-vk-ai` там нет. Его не смешивали с текущим Tattoo Manager snapshot.

### VK

- Активный обработчик: `tattoo-manager-vk-ai` v262.
- VK Callback API подключён; сообщество имеет статус `connected`.
- В реестре БД — 37 включённых специализированных ролей.
- За последние 7 дней: 26 запусков; 7 через LLM-провайдера, 19 через `deterministic_fallback`; ошибок с заполненным `error_code` в этих 26 запусках нет.
- Среднее число выбранных ролей на запуск — 13,7 (диапазон 12–15).
- История CRM: 21 диалог, 965 сообщений.

Роли — это не 37 отдельных независимых ботов. Это реестр специализированных функций/ролей, выбираемых внутри одного обработчика. Включены: `quality_auditor`, `coordinator`, `response_composer`, `dialog_memory`, `fact_checker`, `payment_evidence`, `complaint_escalation`, `intent_detector`, `master_handoff`, `consent_safety`, `no_repeat_guard`, `conversation_state`, `failure_recovery`, `price_estimator`, `calendar_checker`, `language_editor`, `booking_intent`, `tone_guard`, `later_followup`, `booking_policy`, `reference_analyst`, `objection_handler`, `reschedule_policy`, `deposit_explainer`, `reminder_manager`, `sales_guide`, `tattoo_consultant`, `style_expert`, `client_profile`, `installment_advisor`, `image_quality`, `lead_qualifier`, `design_adaptation`, `placement_expert`, `size_detail_expert`, `crm_sync`, `analytics_agent`.

### VK: обнаруженные несогласованности статусов передачи мастеру

В агрегированных CRM-данных:
- 2 записи имеют `ai_mode=auto`, но одновременно `master_takeover=true` и состояние takeover `master`;
- 7 записей с `ai_mode=auto` не имеют соответствующей строки в таблице состояния takeover.

Это не доказывает, что автоответ был отправлен в этих диалогах: обработчик проверяет отдельное состояние передачи. Но это расхождение данных/статусов, которое необходимо устранить и покрыть тестами.

В Edge logs также найден один HTTP 400 на `tattoo-manager-vk-ai` 25 декабря. Причина и инициатор запроса пока не установлены; нельзя считать его подтверждённой ошибкой пользовательского сценария без корреляции с входящим VK event.

### Telegram

- `tattoo-manager-bot` v67 обрабатывает Telegram webhook, регистрацию, callback-кнопки, подтверждения/отмены и уведомления.
- `tattoo-manager-ai` v48 используется клиентским Mini App через прямой вызов Edge Function.
- В клиентском интерфейсе история передаётся в ИИ из локального массива последних восьми сообщений.
- Прямой Telegram bot webhook не вызывает `tattoo-manager-ai` и не передаёт обычный текстовый диалог в VK-оркестратор.
- Следовательно, единый консультант с общей памятью для обычных сообщений VK и Telegram пока не подтверждён.

### Запись и календарь

Есть отдельные функции проверки доступности:
- `tm-ai-booking-check` v4;
- `tm-ai-booking-check-telegram` v7;
- `tm-ai-calendar-availability` v6.

Проверка доступности и фактическое создание записи — разные операции. В Telegram-проверке зафиксирован read-only режим (`booking_created=false`, `read_only=true`). Полный единый процесс «свободное время → выбор клиента → подтверждение → создание записи → уведомление» для обоих каналов не подтверждён.

### Изображения

VK-обработчик содержит анализ изображений/референсов и резервные сценарии при недоступности vision-провайдера. Полноценный маршрут генерации нового эскиза для клиента через VK и Telegram в качестве подключённого production-процесса не подтверждён.

## 4. Точный перечень необходимых исправлений

Ниже — план исправлений, а не уже внесённые изменения.

1. **Закрепить источник истины.** После проверки перенести восстановленные исходники из `recovery/edge-functions/` в каноническую структуру `supabase/functions/<slug>/` отдельным коммитом; добавить конфигурацию проекта и шаблон имён переменных окружения. До этого snapshot остаётся архивным и не предназначен для прямого deploy.
2. **Согласовать takeover.** Исправить атомарное обновление `ai_mode`, `master_takeover` и `ramzes_vk_takeover_state`; определить поведение при отсутствии строки состояния; добавить тесты переходов AI → master → AI.
3. **Сделать fallback наблюдаемым.** Для каждого запуска хранить провайдера, причину fallback, этап обработки и итог контроля качества; различать «ответ сгенерирован моделью» и «ответ собран детерминированно».
4. **Разобрать HTTP 400.** Добавить безопасную корреляцию VK event → webhook → AI run; воспроизвести 400 на синтетическом payload и зафиксировать ожидаемый ответ для некорректных/неполных событий.
5. **Единая память каналов.** Вынести историю клиента в общий слой диалогов, связать VK peer и Telegram user с одной CRM-карточкой при подтверждённой идентификации; исключить склейку только по имени или телефону без проверки.
6. **Подключить Telegram к координатору.** Для обычных входящих сообщений бота добавить контролируемый маршрут в общий консультант/оркестратор, сохранив отдельные команды регистрации, подтверждений и системных уведомлений.
7. **Объединить запись.** Оставить календарь единственным источником свободных интервалов; добавить подтверждаемое создание записи с блокировкой слота, идемпотентностью, проверкой рабочих часов и повторной проверкой перед сохранением. Не считать проверку доступности фактическим бронированием.
8. **Разделить анализ и генерацию изображений.** Анализировать входящие референсы отдельно от генерации; при отсутствии генератора не обещать готовый эскиз. Генерация должна сохранять ограничения клиента и передаваться мастеру на утверждение.
9. **Унифицировать handoff и уведомления.** Единый статус диалога и одна очередь уведомлений для VK/Telegram; исключить дубли и автоответы во время takeover.
10. **Добавить регрессионный набор.** Синтетические сценарии: новый клиент, повторное обращение, фото, запрос цены, свободные даты, запись/перенос/отмена, передача мастеру, отказ от сообщений, повтор webhook, сбой LLM и восстановление после него.
11. **Добавить статические проверки.** Deno fmt/check, unit tests, проверка import maps, secret scanning и CI на ветке восстановления. До прохождения проверок не переносить код в master.
12. **Завершить карту зависимостей БД и secrets.** Уже сохранены 64 таблицы, каталожные определения, 16 пользовательских SQL-функций и 50 записей migration history. Осталось связать каждую Edge Function с конкретными таблицами/RPC и перечнем имён env-переменных; сами значения секретов не экспортировать.

## 5. Границы восстановления БД

Сохранены:
- `recovery/database/database.types.ts` — типы 64 таблиц/схем `public` и `private`;
- `recovery/database/schema-catalog.json` — колонки, defaults, constraints, indexes, RLS flags, policies и triggers;
- `recovery/database/ai-and-tm-functions.sql` — определения 16 пользовательских SQL-функций;
- `recovery/database/migration-history.json` — 50 версий и имён применённых миграций.

Не восстановлены как replayable SQL: исторические тела всех 50 миграций, полный seed/reference data и значения environment secrets. Поэтому Edge Function source восстановлен полностью, а database deployment history пока только документирована и дополнена снимком текущего каталога.

## 6. Что не сделано намеренно

- Не менялись production Edge Functions и их версии.
- Не менялись таблицы, RPC, RLS, записи клиентов, бронирования, финансы и история переписок.
- Не отправлялись сообщения в VK или Telegram.
- Не запускалась генерация изображений и не создавались бронирования.
- Не выполнялся deploy и не выполнялось слияние с `master`.
- Не экспортировались токены, API keys, service-role keys и значения переменных окружения.

## 7. Каноническая структура проекта

Ветка дополнена стандартной структурой Supabase CLI:
- `supabase/config.toml` — локальная recovery-конфигурация, без production project ref и без секретов;
- `supabase/functions/<slug>/index.ts` — все 22 функции из manifest;
- четыре восстановленных `deno.json` import maps;
- `deno.json` с локальными задачами;
- `scripts/verify-recovery-snapshot.mjs` — проверка соответствия canonical source архивному снимку;
- `.github/workflows/ai-system-recovery.yml` — CI только для recovery-ветки;
- `tests/ai-channel-integration.test.ts` — синтетические сценарии VK/Telegram.

Полная карта путей и версий: `recovery/canonical-project-manifest.json`.

Три функции получили тестируемую обёртку:
- `tattoo-manager-bot` экспортирует `handleTelegramWebhook`;
- `tattoo-manager-vk-ai` экспортирует `handleVkAiRequest`;
- `vk-callback` экспортирует `handleVkCallback`.

В ходе Deno typecheck обнаружены и исправлены ошибки типов/контрактов в восьми функциях:
- `tattoo-manager-vk-ai`: тип `Set<string>` и сохранение входящего текста для vision fallback в `catch`;
- `tattoo-manager-notifications`: область видимости текста очереди и некорректный REST-style вызов вместо PostgreSQL tagged-template insert;
- `tattoo-task-reminders`: явный тип `Map<number, string>`;
- `tattoo-manager-ai`: nullable-safe Telegram user ID при загрузке master/client context;
- `tattoo-manager-vk-ai-test`: guard отсутствующего `DATABASE_URL` и типизированный массив провайдеров;
- `vk-lead-form-webhook`: JSON-нормализация metadata перед `sql.json`;
- `vk-callback`: тип Supabase `EdgeRuntime.waitUntil`;
- `tattoo-manager-api`: уточнены типы счётчика синхронизации, списков ID и map, patch-объектов и binary `BodyInit`.

Дополнительно `vk-callback` больше не содержит жёстко прописанный production URL: адреса notifications/lead-form берутся из `SUPABASE_URL` или явных URL overrides; локальный fallback — localhost. Это сохраняет production-маршрут при наличии production env и не направляет локальный тестовый запуск в production.

Выполнение `Deno.serve` у трёх тестируемых обработчиков запускается только при непосредственном запуске entrypoint через `import.meta.main`. Неизменённые оригиналы сохранены в `recovery/edge-functions/`. Остальные 19 функций и все четыре import maps скопированы без изменений.

Две старые функции `inkos-*`, уже присутствовавшие в базовой структуре репозитория, оставлены без изменений и не входят в 22-функционный manifest Tattoo Manager.

## 8. Синтетические проверки и их границы

Набор `tests/ai-channel-integration.test.ts` проверяет:
1. Telegram webhook: секрет webhook, синтетический `/start`, клавиатура выбора ролей.
2. Telegram AI analyzer: синтетическая история, классификация запроса на запись, извлечение сюжета/стиля/места/даты/времени; проверяется, что анализ не утверждает доступность календаря и не создаёт запись.
3. VK Callback API: синтетический `message_new`, передача события в notifications handler, сохранение исходного payload; upstream заменён mock.
4. VK AI entrypoint: отказ без service authorization и отказ на некорректном payload до обращения к БД.
5. Все внешние `fetch` в тесте перехватываются; нераспознанный сетевой вызов блокирует тест.

Это не полный end-to-end прогон 37 VK-ролей и не проверка CRM/уведомлений. PostgreSQL-backed оркестратор VK и side effects notifications требуют disposable local DB с отдельным синтетическим schema fixture. Live Supabase, Telegram, VK и LLM провайдеры в этих тестах не вызываются.

CI workflow: `.github/workflows/ai-system-recovery.yml`. Он проверяет целостность архива и canonical source, Deno format config, типы всех 22 функций и синтетические channel tests. Workflow не имеет deploy шага и не запускает миграции.

## 9. Результат Deno CI

**CI №30 — успешно**

- Workflow run: [51764073364](https://github.com/inkpeople/inkpeople.github.io/actions/runs/51764073364)
- Commit: `0d9d303759a2e4e13d43568fdb2c974b0de03ddf`
- Recovered source integrity: success.
- Deno format check: success.
- Deno typecheck: **22/22 Edge Function entrypoints passed**.
- Synthetic VK/Telegram tests: success.
- В workflow два job; deploy, migration, production credentials и live integration отсутствуют.

Синтетический тест прошёл:
1. Telegram webhook `/start` и выдача меню выбора роли.
2. Telegram AI analyzer: intent, сюжет, стиль, место, дата/время; подтверждено, что анализ не заявляет проверку календаря и не создаёт запись.
3. VK Callback `message_new`: передача в mocked notifications endpoint с сохранением event payload.
4. VK AI: отказ без service auth и отказ на невалидном payload до DB.
5. Все внешние `fetch` заменены mock; неразрешённый вызов блокирует тест.

Ограничение осталось прежним: это не end-to-end проверка PostgreSQL-backed VK orchestrator, всех 37 ролей, CRM-записей и реальной доставки уведомлений. Для них нужен отдельный disposable local DB fixture. Реальные VK, Telegram, LLM и Supabase не вызывались.

## 10. Следующий безопасный этап

1. Завершить CI typecheck и синтетические VK/Telegram tests; исправлять только recovery branch.
2. Подготовить disposable local PostgreSQL/Supabase schema fixture для VK orchestrator и notifications; никакого подключения к live базе.
3. Добавить тесты takeover AI → master → AI, CRM history, idempotency, LLM fallback и notification queue.
4. Восстановить reviewed baseline SQL для текущего каталога БД и сверить его с migration history — без применения к live базе.
5. После отдельного отчёта согласовать дальнейшие исправления; merge/deploy не выполнять без отдельного разрешения.

**Статус:** все 22 Edge Functions и 26 файлов исходного кода восстановлены в отдельную ветку и побайтно сверены с Supabase; все 22 entrypoints прошли Deno typecheck; синтетические VK/Telegram tests прошли; текущий каталог БД, 16 SQL-функций и история миграций сохранены как read-only reference. Исторические SQL migration bodies ещё не восстановлены; PostgreSQL-backed end-to-end тесты ещё не проведены; внедрение не выполнялось.
