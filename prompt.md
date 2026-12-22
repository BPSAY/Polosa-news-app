# Build «Полоса»: a news feed website, an Android app and two backend services

Build a complete, working news system: a one-page website, an Android app and two backend services, one in Go and one in C++. Both clients use the same backend.

I will run it on my Windows PC, install the APK on an Android phone and present it against the requirements below. It has to work on those two devices, not only in tests.

The interface and the project documents are in Russian. Code, comments and commit messages are in English.

## Requirements

1. **Purpose.** Describe who the system is for, what problem it solves, and what a user can do on the website and in the app.
2. **Architecture.** Define what each service is responsible for, use a different language for each, and draw how the components interact.
3. **Website.** Build the pages and forms needed for the main user scenarios.
4. **Mobile app.** Build the screens and navigation needed for the main actions on a phone.
5. **First service (Go).** Implement its functions. Describe the requests it accepts, the data it returns and how it reports errors.
6. **Second service (C++).** Implement its functions. Where a task needs both services, set up data exchange between them.
7. **Integration.** Connect both clients to the backend through the API, check the main scenarios on both, and show the output of each service.

## Product

«Полоса» means both "newspaper page" and "strip". It is for Russian-speaking readers who want to see what happened in five topics without opening ten websites. It collects news from ten sources into one feed and sends the reader to the original for the full text.

The topics are Технологии (`tech`), Наука (`science`), Мир (`world`), Спорт (`sport`) and Культура (`culture`).

- Without an account, a user can read the feed, filter by topic, search, open an article, see similar articles and trending stories, and go to the source.
- With an account, a user can also like, bookmark and comment. The account is shared, so a bookmark made on the website appears in the app.

Leave out user-published news, moderation, push notifications, offline reading, a dark theme and an iOS build.

## Architecture

| Part | Folder | Stack | Responsible for | Port |
|---|---|---|---|---|
| Public API | `api/` | Go, SQLite | Collecting RSS, storing articles and user data, serving both clients | 8080 |
| Search and ranking engine | `engine/` | C++20 | Full-text search, similar articles, trending. Keeps its index in memory, has no database | 8090, published on 127.0.0.1 only |
| Website | `web/` | React, TypeScript, Vite | The page itself. nginx serves it and passes `/api` to Go | 3000 |
| Android app | `mobile/` | React Native, Expo | The app. It calls Go at the PC's network address | none |

`docker compose up --build` starts the first three. Clients never call the engine directly, and only Go touches the database.

The services work together like this:

- After each RSS run, Go sends new articles to the engine.
- After a like, bookmark or comment, Go sends the article's new counters.
- For search, similar articles and trending, Go asks the engine, gets article ids with scores, loads those articles from SQLite and returns them.
- For each page of the feed, Go asks the engine for the `heat` of the articles on it, with a 500 ms timeout.
- The engine starts empty. Go reads its `/health` every 15 seconds and resends everything when the engine holds fewer articles than the database.

When the engine is down, the feed, articles, accounts, likes, bookmarks and comments keep working, with `heat` set to 0. Search, similar articles and trending return 503. The clients then hide the trending and similar blocks, and search says «Поиск временно недоступен. Лента работает как обычно.»

Each service logs one line per request (method, path, status, duration), so `docker compose logs -f api engine` shows them working together.

## Go service (`api/`)

### Collecting news

Keep the sources in `api/feeds.json` so I can change them without touching code. All ten returned valid RSS on 22 December 2026.

| Topic | Source | Feed |
|---|---|---|
| tech | 3DNews | https://3dnews.ru/news/rss/ |
| tech | iXBT | https://www.ixbt.com/export/news.rss |
| science | Naked Science | https://naked-science.ru/feed |
| science | Наука ТВ | https://naukatv.ru/rss |
| world | Новости ООН | https://news.un.org/feed/subscribe/ru/news/all/rss.xml |
| world | Анадолу | https://www.aa.com.tr/ru/rss/default?cat=live |
| sport | Чемпионат | https://www.championat.com/rss/news/ |
| sport | Спорт-Экспресс | https://www.sport-express.ru/services/materials/news/se/ |
| culture | The Art Newspaper Russia | https://www.theartnewspaper.ru/rss/ |
| culture | Канобу | https://kanobu.ru/rss/news.xml |

Fetch all feeds in parallel at startup and every 10 minutes, with a 15-second timeout each. One failing feed must not affect the others. Record the last result of each feed for the status endpoint.

Checked on the live feeds:

- `github.com/mmcdole/gofeed` parses all ten, and its `item.Image` already finds the picture in enclosures, media tags or the HTML.
- iXBT leaves the description empty and puts the text in `Content`.
- Анадолу and Спорт-Экспресс have no pictures, so about a quarter of all articles come without one.
- Спорт-Экспресс returns more than 500 items. Take the newest 40 per feed on each run.

The topic comes from the feed. An article with a known link is the same article. Store the summary as plain text: strip the HTML, decode entities and cut at about 500 characters on a word boundary. Show only the title, summary, picture, source name and link, and never copy the full text.

If the database is empty and no feed can be reached, load 30 invented articles from `api/seed/` (six per topic, times relative to startup) with `demo: true`. Both clients then show «Нет связи с источниками, показаны демо-новости». Once real articles arrive, delete the demo ones, clear the engine's index and send everything again.

### Feed order

With a topic filter, the order is newest first. Without one, build the feed in rounds: each round takes the newest article not yet shown from every topic, sorted by time within the round. One query does it: `ROW_NUMBER() OVER (PARTITION BY topic ORDER BY published_at DESC, id DESC)`, then sort by that number and by time. A plain newest-first list fails here: on live data, 33 of the latest 40 articles were sport.

A page holds 30 articles. The cursor is an opaque string with the time of the first request and an offset, and the query ignores articles fetched after that time. New arrivals then do not shift pages, and nothing repeats while someone scrolls.

### Endpoints

All paths start with `/api/v1`.

| Request | Sign-in | Returns |
|---|---|---|
| `GET /articles?topic=&cursor=` | no | `{items, next_cursor}` |
| `GET /articles/{id}` | no | one article |
| `GET /articles/{id}/similar` | no | up to 4 articles, through the engine |
| `GET /search?q=&topic=` | no | up to 30 articles by relevance, through the engine |
| `GET /trending` | no | up to 5 items `{article, sources}`, through the engine |
| `POST /auth/register` `{name, email, password}` | no | 201 `{token, user}` |
| `POST /auth/login` `{email, password}` | no | `{token, user}` |
| `POST /auth/logout` | yes | 204 |
| `GET /me` | yes | the user |
| `GET /me/bookmarks` | yes | bookmarked articles, latest bookmark first |
| `PUT` or `DELETE /articles/{id}/like` | yes | `{liked, likes}` |
| `PUT` or `DELETE /articles/{id}/bookmark` | yes | `{bookmarked}` |
| `GET /articles/{id}/comments` | no | comments, oldest first |
| `POST /articles/{id}/comments` `{text}` | yes | 201, the comment |
| `GET /status` | no | state of both services and of each feed |

Every article has the same shape everywhere:

```json
{
  "id": 412,
  "topic": "science",
  "title": "…",
  "summary": "…",
  "image_url": null,
  "source": "Naked Science",
  "url": "https://…",
  "published_at": "2026-12-22T08:10:01Z",
  "likes": 3,
  "comments": 1,
  "liked": false,
  "bookmarked": true,
  "heat": 2.4,
  "demo": false
}
```

Hash passwords (at least 8 characters) with bcrypt. Issue random session tokens, store only their hashes, and accept them in `Authorization: Bearer`. Allow CORS from localhost origins for the dev servers and browser tests. Use `modernc.org/sqlite`, which needs no C compiler.

### Errors

Both services report errors in one shape:

```json
{"error": {"code": "validation_failed", "message": "Проверьте поля формы", "fields": {"email": "Введите корректный адрес"}}}
```

Use 400 for a malformed request, 401 for a missing session or a wrong password, 404 for an unknown article, 409 for a taken e-mail, 422 for failed validation, 503 with `engine_unavailable`, and 500 for the rest. Go's `message` is in Russian and is shown to the user as is, so it must never contain internal details.

## C++ service (`engine/`)

| Request | Returns |
|---|---|
| `PUT /v1/documents` `{documents: [...]}` | adds or updates articles, `{indexed, total}` |
| `DELETE /v1/documents` | clears the index, 204 |
| `PATCH /v1/documents/{id}` `{likes, bookmarks, comments}` | updates the counters, returns the new `heat` |
| `GET /v1/search?q=&topic=&limit=` | `{hits: [{id, score}], total, took_us}` |
| `GET /v1/similar/{id}?limit=` | `{hits: [{id, score}]}` |
| `GET /v1/trending?limit=` | `{stories: [{id, heat, sources}]}` |
| `POST /v1/heat` `{ids: [...]}` | `{heat: {"412": 2.4}}` |
| `GET /health` | `{status, documents, last_search_us, uptime_s}` |

- **Russian text.** Cyrillic letters take two bytes in UTF-8, so `std::tolower`, `std::isalpha` and byte indexing corrupt them. Decode to code points, lowercase Latin and Cyrillic, treat ё as е, drop stop words, and strip common Russian endings while keeping at least four letters, so that «заражения» matches «заражение».
- **Search.** Use an inverted index with BM25. Words in the title count twice.
- **Similar articles.** Rank by the cosine of tf-idf vectors, with title words counted twice.
- **Stories.** A story is one event that several sources cover. Two articles belong to the same story when they come from different sources, were published within 48 hours of each other, and have a cosine of 0.30 or more. On a sample of live articles, every pair above that threshold was the same event, and most pairs below it were only related.
- **Heat.** `(3 × other sources on the same story + likes + bookmarks + 2 × comments) × 0.5^(age in hours / 24)`. Give no points for freshness alone: the feed is already sorted by time, and sport would always win.
- **Trending.** List stories by heat with one entry per story. If every article gets its own entry, the same event takes several places. `sources` lists every source that covers the story.

Use `cpp-httplib` and `nlohmann/json`, and commit both headers to the repository so the build does not depend on the network. `cpp-httplib` answers from a thread pool, so guard the index with `std::shared_mutex`.

## Website (`web/`)

One page at `/`. The address reflects what is open (`?topic=sport`, `?q=…`, `?article=123`, `?view=bookmarks`), so links can be shared and Back closes the article.

- **Header.** Logo, search form, «Закладки», and «Войти» or the user's name with «Выйти». The header and the topic strip stay visible while scrolling.
- **Feed.** It ends with a «Показать ещё» button. No endless scrolling, because the footer has to stay reachable.
- **Article panel.** It slides over the feed from the right (640 px wide, full screen on a phone), and the feed keeps its scroll position. It holds the picture, headline, summary, source and time, a main button such as «Читать на 3DNews» that opens the original in a new tab, like, bookmark, «Похожие новости», and comments with a form.
- **Sign-in and registration.** One dialog for both. If a signed-out visitor likes, bookmarks or comments, open it and complete that action after they sign in.
- **«Состояние системы»** in the footer opens a panel with live data from each service. For Go: number of articles, time of the last collection, state of each feed. For C++: number of indexed articles, duration of the last search, uptime.
- **States.** Every view has a loading, empty and error state. Loading shows placeholders in the final layout. Errors offer «Повторить». Form errors appear next to the field, and the form keeps what the user typed.
- **Keyboard.** Everything works without a mouse. Esc closes the panel and the dialog, and focus returns to where it was.
- **Pictures.** Load them with `referrerpolicy="no-referrer"`. If one fails, switch to the layout without a picture.

## Android app (`mobile/`)

Keep it as simple as possible: it has to open, work and look like the website. Use Expo Router.

- Tabs: «Лента», «Поиск», «Закладки», «Профиль».
- «Лента» has the topic strip, the bands, the trending row and pull to refresh, and loads the next page near the end of the list.
- An article opens as its own screen from any list, with the same content as the website's panel. The source opens in the in-app browser.
- Sign-in and registration are one modal screen.
- «Профиль» has the user's name, «Выйти», and the field «Адрес сервера» with a «Проверить» button.

On a phone, `localhost` is the phone itself, so the app needs the PC's address in the local network, such as `http://192.168.1.20:8080`, and that address can change. Take the default from `EXPO_PUBLIC_API_URL` at build time and let the user change it in «Профиль» without a rebuild. When the server cannot be reached, say so and link to that field.

Keep the session token in `expo-secure-store`. It is not available on the web, so use `localStorage` there for the browser tests.

### Getting the APK

- Build the release variant. A debug APK needs a running dev server and shows an error on my phone without it.
- Android blocks plain HTTP in release builds. Set `android.usesCleartextTraffic` to `true` through `expo-build-properties`, otherwise every request fails with "Network request failed".
- Keep `targetSdkVersion` at 36, the default in Expo SDK 58, and do not declare `ACCESS_LOCAL_NETWORK`. An app that targets 37 cannot reach the PC from a phone with Android 17 until the user grants that permission, and its requests simply time out.
- Hermes on Android has no `Intl.PluralRules` or `Intl.RelativeTimeFormat`. Code that uses them passes type checks and works in the browser, then crashes in the APK. Write small helpers for Russian plurals («1 источник», «2 источника», «5 источников») and relative time («5 мин», «3 ч», «2 дн»), the same in both clients.
- By default, use Expo's cloud build, which needs no Android SDK. In `eas.json`, the `preview` profile has `distribution: "internal"`, `android.buildType: "apk"`, and `EXPO_PUBLIC_API_URL` under `env`, because a git-ignored `.env` is not uploaded. Run `npx eas-cli@latest build -p android --profile preview` from `mobile/`. The first run asks me to sign in to Expo and creates a signing key, so give me the command and wait. The free plan allows 15 Android builds a month and can queue for over an hour, so finish testing in the browser first.
- If JDK 17 and the Android SDK are already installed, build locally: `npx expo prebuild -p android`, then `.\gradlew.bat assembleRelease` in `mobile/android`. If it fails with "Filename longer than 260 characters", follow https://docs.expo.dev/troubleshooting/windows-long-paths/.
- Keep `web/` and `mobile/` as separate npm projects without workspaces, which complicate Metro and the cloud build. Put the finished file in `release/polosa.apk`.

## Look (the same in both clients)

The design is built on one idea: a band of five colours, one per topic. The topic filter is such a band, and so is every group of five articles in the feed.

### Colours

| Topic | Block | Text on the block |
|---|---|---|
| Технологии | `#2A3BEF` | `#FFFFFF` |
| Наука | `#0B6B4C` | `#FFFFFF` |
| Мир | `#14161B` | `#FFFFFF` |
| Спорт | `#FF5B22` | `#14161B` |
| Культура | `#F4A6CB` | `#14161B` |

The page is `#FFFFFF`, quiet surfaces are `#EEF1F2`, text is `#14161B`, secondary text is `#59606B`. All these pairs pass WCAG AA. Use topic colours only as fills, never for text: orange and pink are unreadable on white.

### Topic strip

Under the header runs a full-width row of solid segments: «Всё» on `#EEF1F2`, then the five topics. Segments are 44 px high. The selected one is 56 px and hangs below the row like a tab. On a phone the row scrolls sideways.

### Bands

Split the feed into groups of five consecutive articles, so that in «Всё» each group has one article per topic. One article leads the group: the one with the highest `heat`, on a tie one with a picture, then the newest.

- **The lead** is a solid block in its topic colour with a 16:9 picture, topic, headline, up to three lines of summary, source and time. Without a picture, the headline grows to fill the block.
- **The other four** stand beside it in two independent columns. Each has a 3:2 picture, a topic tag (a small label filled with the topic colour), headline, source and time. Without a picture, an article gets a larger headline and three lines of summary. A strict 2×2 grid would leave holes next to articles without pictures.
- **On wide screens** the lead takes 7 of 12 columns and switches sides from band to band. Between 700 and 1100 px it goes on top, with the other four in two columns below. On a phone it is full width, and the others become rows with a 112 px square picture on the right.
- **In a single-topic view** hide the topic tags.

After the first band comes «В тренде» on `#EEF1F2`: a topic tag, a headline and the reason the story is there, such as «пишут 3 источника» or «4 лайка». It has five columns on desktop and scrolls sideways on a phone.

Search results and bookmarks are plain rows without a lead, in the order the API returns them.

### Type

Use Sofia Sans Extra Condensed (700 to 900) for headlines, topic names and the logo, and Golos Text for everything else. Both have Cyrillic, and the condensed face keeps Russian headlines (80 characters on average, up to 180) to three or four lines. Bundle the fonts: `@fontsource-variable` packages on the website, `@expo-google-fonts` packages in the app. Sofia Sans has no ₽ sign, so list Golos Text as its fallback on the website.

| Size in px | Desktop | Phone |
|---|---|---|
| Lead headline / over 90 characters | 58 / 44 | 42 / 34 |
| Lead headline without a picture / over 90 characters | 84 / 60 | 52 / 42 |
| Other headlines / without a picture | 27 / 36 | 23 / 30 |
| Text, line height 1.5 | 16 | 16 |
| Source and time | 14 | 14 |

Headlines have a line height of 1.0.

Corners are square, with no shadows, gradients or outlines around cards. The only motion is the selected segment growing and the article panel sliding in, both under 200 ms and off when the user prefers reduced motion. The logo is the word «Полоса», and the favicon and app icon are five vertical stripes in the topic colours.

## Windows details

- `scripts/start.ps1` starts the containers, waits until they are healthy, and prints the website address and the address to enter on the phone.
- Scripts must run in Windows PowerShell 5.1. Save `.ps1` files as UTF-8 with BOM, send request bodies as UTF-8 bytes, and have both services answer with `Content-Type: application/json; charset=utf-8`. Otherwise Cyrillic turns into garbage. In the README, run scripts with `powershell -ExecutionPolicy Bypass -File …`.
- Keep the SQLite file in a named Docker volume. File locking is unreliable on a folder mounted from Windows.
- The final Go image needs CA certificates, or every HTTPS feed fails.
- Use `.gitattributes` to keep LF line endings in files that run inside containers.

## Checks

Run all of these and fix what fails before you report.

1. Unit tests for both services. For the engine, cover Russian: «заражения» finds «заражение», «еще» finds «ещё», and letter case does not matter. For Go, cover the collector on saved RSS samples, the round order, stable pages, and behaviour with the engine down.
2. `scripts/smoke.ps1` calls both running services and prints each request with its real answer, including the errors: 422 for a bad registration form, 409 for a taken e-mail, 401 without a session, 404 for an unknown article.
3. Playwright on the website at 1440 and 390 px and on the app's web version at 390 px: feed, topic, search, article, registration, like, bookmark, comment. Look at the screenshots yourself and fix holes, overlaps and cut-off headlines.
4. Shared account: a bookmark made on the website appears in the app, and removing it in the app removes it on the website.
5. Stop the engine: the feed works and search shows its message. Start it again: search recovers within 30 seconds without manual steps.
6. Start with an empty database and unreachable feeds: the demo articles appear with the notice.
7. If a phone or emulator is connected through `adb`, install the APK and repeat the scenario from check 3 there. Otherwise give me a short checklist to do it by hand, and say that this part is unchecked.

## Documents (in Russian)

- `README.md`: what to install, how to start, how to install the APK and set the server address, and a five-minute script for showing the project, including the moment when the engine is stopped. Add what to do if the phone cannot connect: same Wi-Fi, private network profile in Windows, a firewall rule for port 8080, or `adb reverse tcp:8080 tcp:8080` over USB with the address `http://127.0.0.1:8080`.
- `docs/report.md`: seven sections that answer the seven requirements in order. Include the architecture diagram as a PNG, endpoint tables for both services with real request and response examples, the error table, screenshots of both clients, and the test results.

## How to work

Start by checking the machine. Docker Desktop, Node.js and Git are required. JDK 17, the Android SDK and `adb` are optional. If something required is missing, give me the `winget` command and wait. If I say that Docker cannot be installed, run the parts natively. The engine then needs Visual Studio Build Tools, because `cpp-httplib` does not support MinGW. If the project path is long or has spaces or Cyrillic letters, ask me to move it to something like `C:\dev\polosa`, because Android build tools can fail on such paths.

The stable versions on 22 December 2026 are Go 1.27, Node.js 26 LTS, Expo SDK 58 (React Native 0.88), React 19, Vite 8, cpp-httplib 0.72 and nlohmann/json 3.12. They may be newer than what you remember, so check the package registries and official docs. In `mobile/`, add native packages with `npx expo install`, which picks compatible versions.

Build in this order and commit after each working step: both services with the smoke script, the website, the app in the browser, the APK, the report. Keep `PROGRESS.md` up to date with what works and what comes next, so a new session can continue from it.

Decide on details yourself. Stop only when you need me: to install something, to run the first cloud build, or to test on the phone. At the end, tell me how to start everything, what you checked and what you could not check.
