# Альтернативная сборка APK через Docker

Этот способ не использует GitHub Actions и не требует Android Studio на машине сборки. Нужен Docker Engine/Desktop и доступ к Google Maven/Android SDK/Gradle repositories.

## Сборка из корня репозитория

```bash
docker build -f tattoo-manager-android-widget/Dockerfile -t tattoo-manager-widget-build .
mkdir -p dist
docker run --rm -v "$(pwd)/dist:/out" tattoo-manager-widget-build
```

Готовый файл появится здесь:

`dist/TattooManager-widget-debug.apk`

## Windows PowerShell

```powershell
docker build -f tattoo-manager-android-widget/Dockerfile -t tattoo-manager-widget-build .
New-Item -ItemType Directory -Force .\dist | Out-Null
docker run --rm -v "${PWD}\dist:/out" tattoo-manager-widget-build
```

## Что делает сборка

- Использует JDK 17 и Gradle 8.9.
- Устанавливает Android SDK Platform 35 и Build Tools 35.0.0.
- Собирает только debug APK.
- Копирует APK в смонтированную папку `dist` и печатает SHA-256.

В образ не передаются Supabase service-role key, Telegram bot token или пользовательская сессия. Сборка не подключается к Supabase и не выполняет запросы к рабочей базе.

## Важно

Dockerfile подготовлен как независимый fallback, но в этой среде Docker daemon и Android SDK отсутствуют, а исходящие сетевые загрузки недоступны. Поэтому сам образ и APK здесь пока не собраны. До фактической установки нужно получить APK, проверить его SHA-256 и подпись пакета.
