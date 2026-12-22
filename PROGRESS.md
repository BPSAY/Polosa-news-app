# PROGRESS

## Готово и проверено
- **api/ (Go)** — тесты зелёные: collector на сэмплах, round order, stable pages,
  engine-down (heat=0 / поиск 503), 201/422/409/401/404. Собирает 10 фидов, SQLite, демо-сид.
- **engine/ (C++)** — BM25, tf-idf similar, истории (cosine≥0.30, 48ч, разные источники),
  heat, trending. Тесты: «заражения»→«заражение», «еще»→«ещё», регистр. Собирается и тестируется в Docker.
- **web/ (React+Vite)** — собран; Playwright 1440+390: лента, тема, поиск, статья, регистрация,
  лайк, закладка, комментарий; layout-аудит чистый (нет overflow/overlap/clip/broken-img).
- **mobile/ (Expo SDK 58)** — typecheck чистый, expo export web OK; Playwright web@390: лента,
  тема, статья, вход/регистрация, лайк, закладка. Плюрализация/время ручные (Hermes-safe).
  prebuild проверяет: targetSdk 36, usesCleartextTraffic=true, ACCESS_LOCAL_NETWORK отсутствует.
- **Общий аккаунт**: закладка сайт→приложение и удаление приложение→сайт — проверено.
- **Engine down/up**: лента heat=0 + поиск 503 с сообщением; восстановление ~12с.
- **Demo**: пустая БД + недоступные фиды → 30 демо (6/тема) + баннер.
- **scripts/**: start.ps1, smoke.ps1 (UTF-8 BOM). **docs/**: report.md (7 разделов),
  architecture.png, screens/*.

## Осталось (нужен пользователь)
- **APK**: локально нет JDK17+Android SDK и подключённого телефона. Сборка — облаком Expo:
  из mobile/ выполнить `npx eas-cli@latest build -p android --profile preview` (первый раз —
  вход в Expo и ключ подписи). Положить результат в `release/polosa.apk`. Команда в README.
- Проверка на реальном телефоне/эмуляторе (чек-лист в README/report) — не выполнена.

## Запуск
docker compose up --build  →  сайт http://localhost:3000, API :8080, движок 127.0.0.1:8090

## APK собран (EAS cloud)
- Build id: 65cfebd1-0ccd-4b5f-b02d-2f3866a557b5 (FINISHED).
- APK: release/polosa.apk (90.4 MB, 1294 entries; AndroidManifest.xml + classes.dex + native libs).
- Разблокировавшая правка: compileSdk=37 (модули SDK58 требуют 37), targetSdk остаётся 36.
- Установка: https://expo.dev/accounts/bpsay/projects/polosa/builds/65cfebd1-0ccd-4b5f-b02d-2f3866a557b5 или adb install -r release/polosa.apk
