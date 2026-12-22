# Полоса

**Полоса** — это агрегатор новостей: одна лента из десяти источников по пяти темам,
сайт и Android-приложение на общем бэкенде. Вместо десяти вкладок читатель открывает одно
место, просматривает заголовки и переходит на сайт-источник за полным текстом.

Темы: Технологии (`tech`), Наука (`science`), Мир (`world`), Спорт (`sport`), Культура (`culture`).

---

## Как это выглядит

**Сайт (десктоп, 1440 px)**

<table>
  <tr>
    <td width="50%" align="center"><b>Лента</b><br><img src="docs/screens/web-1440-feed.png" alt="Лента сайта" width="440"></td>
    <td width="50%" align="center"><b>Статья</b><br><img src="docs/screens/web-1440-article.png" alt="Панель статьи" width="440"></td>
  </tr>
  <tr>
    <td width="50%" align="center"><b>Поиск</b><br><img src="docs/screens/web-1440-search.png" alt="Поиск" width="440"></td>
    <td width="50%" align="center"><b>Вход и регистрация</b><br><img src="docs/screens/web-1440-login.png" alt="Вход" width="440"></td>
  </tr>
</table>

**Сайт (телефон, 390 px) и приложение (390 px)**

<table>
  <tr>
    <td width="33%" align="center"><b>Сайт — лента</b><br><img src="docs/screens/web-390-feed.png" alt="Сайт на телефоне" width="230"></td>
    <td width="33%" align="center"><b>Сайт — статья</b><br><img src="docs/screens/web-390-article.png" alt="Статья на телефоне" width="230"></td>
    <td width="33%" align="center"><b>Приложение — лента</b><br><img src="docs/screens/mobile-feed.png" alt="Приложение" width="230"></td>
  </tr>
</table>

---

## Что нужно установить

| Компонент | Зачем | Проверка |
|---|---|---|
| **Docker Desktop** | запускает Go-сервис, C++-движок и сайт | `docker version` |
| **Node.js 26 LTS** | веб-клиент и мобильное приложение (сборка/тесты) | `node --version` |
| **Git** | версии | `git --version` |

Опционально, только для локальной сборки APK: **JDK 17**, **Android SDK**, `adb`.
Для облачной сборки APK (рекомендуется) ничего из этого не нужно — только аккаунт Expo.

> Установка недостающего (PowerShell):
> ```powershell
> winget install -e --id Docker.DockerDesktop
> winget install -e --id OpenJS.NodeJS.LTS
> winget install -e --id Git.Git
> ```
> После установки Docker Desktop запустите его и дождитесь, пока значок станет зелёным.

---

## Как запустить

Из корня проекта:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\start.ps1
```

Скрипт поднимает контейнеры (`docker compose up --build -d`), ждёт готовности всех сервисов
и печатает адреса. Либо вручную:

```powershell
docker compose up --build
```

После старта:

- **Сайт:** http://localhost:3000 (запасной адрес — http://localhost:3001, если 3000 занят другой программой)
- **Go API:** http://localhost:8080 (проксируется с сайта как `/api`)
- **C++ движок:** http://127.0.0.1:8090 — доступен **только с этого ПК**, телефонам недоступен

При первом запуске Go-сервис сразу идёт в сеть за RSS, поэтому через несколько секунд в ленте
появятся настоящие новости (все десять источников). Данные хранятся в docker-томе `polosa-data`,
поэтому переживают перезапуск.

Логи обоих сервисов (по строке на запрос):

```powershell
docker compose logs -f api engine
```

Остановить: `docker compose down`. Остановить и стереть базу: `docker compose down -v`.

---

## Установка приложения на телефон

Приложение — это APK из Expo. Сборка идёт в облаке Expo (нужен бесплатный аккаунт),
локальный Android SDK не требуется.

1. Один раз: `npm install -g eas-cli` (или используйте `npx eas-cli@latest`, как ниже).
2. Узнайте адрес ПК в локальной сети:
   ```powershell
   ipconfig
   ```
   Возьмите IPv4 вида `192.168.1.20`. Пропишите его в `mobile/eas.json` в поле
   `EXPO_PUBLIC_API_URL` (там стоит `http://192.168.1.20:8080` — замените на свой адрес).
3. Из папки `mobile/` запустите сборку:
   ```powershell
   cd mobile
   npx eas-cli@latest build -p android --profile preview
   ```
   Первый запуск попросит войти в Expo и создаст ключ подписи — это нормально.
   Профиль `preview` собирает именно **APK** (`android.buildType: "apk"`, internal distribution).
   Бесплатный тариф — 15 Android-сборок в месяц, очередь может быть больше часа.
4. По завершении скачайте APK по ссылке и положите его в `release/polosa.apk`.
5. Установите APK на телефон (разрешите установку из неизвестных источников).

**Готовый APK уже лежит в репозитории** (`release/polosa.apk`, сборка `1fa99f57`,
адрес по умолчанию `http://192.168.1.110:8080`) — пересборка нужна только после смены адреса ПК.

### Если есть JDK 17 и Android SDK — сборка локально

```powershell
cd mobile
npx expo prebuild -p android
cd android
.\gradlew.bat assembleRelease
```
Готовый файл: `mobile\android\app\build\outputs\apk\release\app-release.apk`.
Если ошибка «Filename longer than 260 characters» — включите длинные пути:
https://docs.expo.dev/troubleshooting/windows-long-paths/

---

## Адрес сервера в приложении

На телефоне `localhost` — это сам телефон, поэтому приложению нужен адрес ПК в Wi-Fi сети,
например `http://192.168.1.110:8080`. Адрес по умолчанию «зашит» при сборке из
`EXPO_PUBLIC_API_URL` (см. `mobile/eas.json`, профиль `preview`).

> Порт можно не писать: если ввести только IP (например `192.168.1.110`), приложение само
> добавит `http://` и порт `:8080`. Полный адрес `http://192.168.1.110:8080` тоже подойдёт.

Поменять адрес **без пересборки**: вкладка **«Профиль» → «Адрес сервера»** → введите адрес →
**«Проверить»**. Приложение сохранит адрес на телефоне и проверит связь с сервером.

### Если телефон не подключается к ПК

1. Телефон и ПК — в **одной сети Wi-Fi**. Гостевая сеть и «изоляция клиентов» не подходят.
2. Сетевой профиль Windows — **«Частная сеть»** (Параметры → Сеть и Интернет → Свойства).
3. Разрешите порт 8080 в брандмауэре Windows:
   ```powershell
   New-NetFirewallRule -DisplayName "Polosa API" -Direction Inbound -Protocol TCP -LocalPort 8080 -Action Allow -Profile Private
   ```
4. Если по Wi-Fi не выходит — подключите телефон по USB и пробросьте порт:
   ```powershell
   adb reverse tcp:8080 tcp:8080
   ```
   затем в «Профиле» укажите адрес `http://127.0.0.1:8080`.

---

## Пятиминутный сценарий показа

1. `powershell -ExecutionPolicy Bypass -File scripts\start.ps1` — сайт на http://localhost:3000.
2. На сайте: листаем ленту (полоса пяти тем, бэнды по пять новостей, блок «В тренде»).
   Клик по теме «Спорт» — фильтр; поиск «заражение» — результаты; откроем статью — панель справа,
   похожие новости, комментарии, кнопка «Читать на …».
3. Регистрация в одном окне. Ставим лайк, закладку, пишем комментарий.
4. В приложении на телефоне (тот же аккаунт): «Закладки» — новость с сайта уже там.
   Удаляем закладку в приложении — она пропадает и на сайте.
5. Footer → **«Состояние системы»**: статьи в базе, время сбора, состояние каждого фида,
   проиндексировано в движке, длительность последнего поиска, uptime.
6. **Момент с остановкой движка:**
   ```powershell
   docker compose stop engine
   ```
   Лента продолжает работать (heat = 0), а поиск показывает
   «Поиск временно недоступен. Лента работает как обычно.», блоки «В тренде» и «Похожие» скрыты.
   Запускаем обратно:
   ```powershell
   docker compose start engine
   ```
   В течение ~15 секунд Go замечает, что индекс пуст, и пересылает все статьи заново — поиск
   восстанавливается сам, без ручных действий.

### Сайт открывается, но показывает чужую страницу или 404

Порт 3000 занят другим приложением (например, у вас запущен какой-то dev-сервер), и Docker не
смог привязать порт. Проверьте, кто занимает порт, и остановите его:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object LocalAddress,OwningProcess
Get-CimInstance Win32_Process -Filter "ProcessId=<PID из прошлой строки>" | Select-Object Name,CommandLine
Stop-Process -Id <PID> -Force
```

Затем заново: `docker compose up -d --force-recreate web`. `scripts\start.ps1` теперь сам
предупреждает, если порт занят посторонним процессом.

---

## Проверки

```powershell
# Unit-тесты Go
cd api; go test ./...

# Unit-тесты C++ движка (в контейнере, там есть компилятор)
docker build -t polosa-engine-test ./engine

# Smoke: оба живых сервиса, каждый запрос с реальным ответом
powershell -ExecutionPolicy Bypass -File scripts\smoke.ps1
```

Подробные результаты и скриншоты — в [docs/report.md](docs/report.md).

---

## Структура проекта

```
api/       Go-сервис: сбор RSS, SQLite, аккаунты, соц. действия, API для клиентов
  feeds.json   список источников (правится без изменения кода)
  seed/        демо-новости на случай недоступности всех фидов
engine/    C++20 движок: BM25-поиск, похожие, истории, тренды, heat
web/       React + TypeScript + Vite, раздаётся nginx
mobile/    React Native + Expo (Expo Router)
scripts/   start.ps1, smoke.ps1
docs/      report.md, architecture.png, screens/
docker-compose.yml
```

## Технологии

- **Go 1.27**, `modernc.org/sqlite` (без C-компилятора), `gofeed`, `bcrypt`.
- **C++20**, `cpp-httplib` и `nlohmann/json` (оба заголовка лежат в `engine/third_party/`).
- **React 19 + Vite 8**, шрифты `@fontsource-variable` (Sofia Sans Extra Condensed, Golos Text).
- **Expo SDK 58 / React Native 0.88**, `expo-router`, `expo-secure-store`.
