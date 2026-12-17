# ВидеоХаб

Веб-сервис для загрузки, просмотра и модерации видеороликов. Реализован на HTML, CSS, JavaScript и Node.js (Express).

## Запуск через файл (без Node.js)

Просто откройте `video-hosting/index.html` в браузере — двойным кликом или через `Ctrl+O`.
Сервер не нужен. Все страницы, вход/регистрация, загрузка по ссылке, лайки, комментарии и
модерация работают: данные хранятся в `localStorage` этого браузера. Если браузер блокирует
`localStorage` для `file://`, используйте серверный режим ниже.

Ограничение файлового режима: видео с устройства сохраняется в `localStorage` как `data:`-ссылка,
поэтому очень большие файлы могут превысить лимит хранилища. Для больших роликов используйте
серверный режим или добавление по ссылке.

## Запуск с сервером (для больших файлов)

```bash
cd video-hosting
npm install
npm start
```

Откройте <http://localhost:3000>. Порт можно изменить переменной окружения `PORT`.

При первом запуске создадутся папки `data/` (база в `db.json`) и `uploads/` (загруженные файлы), а также демо-данные.

### Демо-аккаунты

| Роль | Email | Пароль |
| --- | --- | --- |
| Администратор | `admin@video.local` | `admin123` |
| Пользователь | `user@video.local` | `user123` |

## Возможности

- **Гость:** каталог, поиск, просмотр видео, лайки/дизлайки и комментарии только для чтения.
- **Пользователь:** регистрация/вход, загрузка видео файлом или по ссылке (Rutube, Одноклассники, VK Видео, YouTube, YouTu.be, Vimeo, прямые mp4/webm), обложка, оценки, комментарии, личный кабинет со статистикой.
- **Администратор:** всё то же плюс реестр всех роликов, скрытие/показ, блокировка комментариев, удаление и восстановление.

## Видео с сайтов, доступных в РФ

В каталоге уже есть демо-ролики с площадок, которые открываются в России без VPN:

- **Rutube** — `https://rutube.ru/video/c58d26a4cee64df61b940e8d8d5d4445/`
- **Одноклассники** — `https://ok.ru/video/1570439958787`
- **Rutube (oEmbed)** — `https://rutube.ru/video/190d1d5f4081959426a3b2c915849291/`
- **Rutube (html-код)** — `https://rutube.ru/video/58e22e43f86683faa867bf647286ac76/`

Поддерживаемые форматы ссылок при добавлении видео:

| Площадка | Пример |
| --- | --- |
| Rutube | `https://rutube.ru/video/<id>/`, `https://rutube.ru/play/embed/<id>` |
| Одноклассники | `https://ok.ru/video/<id>`, `https://ok.ru/videoembed/<id>` |
| VK Видео | `https://vkvideo.ru/video_ext.php?...` (кнопка «Встроить») или `https://vkvideo.ru/video-<oid>_<id>?hash=...` |
| YouTube / YouTu.be | `https://www.youtube.com/watch?v=...`, `https://youtu.be/...` |
| Vimeo | `https://vimeo.com/<id>` |
| Прямой файл | `https://example.com/video.mp4` |

Ссылки воспроизводятся встроенным iframe-плеером. Обложка подтягивается автоматически: с сайта-источника (oEmbed / известные превью для Rutube, Одноклассники и YouTube), а если сайт не вернул обложку, берётся кадр из видео. Если ссылку на обложку не указали при добавлении, она подтягивается с сайта-источника. При наведении на карточку у роликов с прямой ссылкой на файл (или внешних площадок без превью) показывается превью — видео начинает играть с середины.

## Структура

```
video-hosting/
├── server.js                 API, авторизация, загрузка файлов, модерация
├── data/db.json              данные (создаётся автоматически)
├── uploads/                  загруженные видео и обложки
├── css/
└── js/
    ├── index.html            каталог
    ├── video.html            просмотр ролика
    ├── auth.html             вход / регистрация
    ├── cabinet.html          личный кабинет
    ├── upload.html           загрузка видео
    ├── admin.html            панель администратора
    ├── css/style.css         адаптивные стили (375 / 768 / 1366 px)
    └── js/
        ├── api.js            запросы к API и сессия (серверный режим)
        ├── local-api.js      та же логика на localStorage (открытие через файл)
        ├── app.js            шапка, футер, темы, уведомления, утилиты
        ├── media.js          определение площадки (Rutube / OK / VK / YouTube / Vimeo / файл)
        └── pages/            логика отдельных страниц
```

## Основные API-маршруты

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET /api/videos?q=...`, `GET /api/videos/:id`, `POST /api/videos/:id/view`
- `POST /api/videos` — загрузка файла (multipart: `title`, `description`, `video`, `thumbnail`)
- `POST /api/videos/link` — добавление по ссылке (JSON: `title`, `description`, `videoUrl`, `thumbnailUrl`)
- `POST /api/videos/:id/like`, `POST /api/videos/:id/comments`, `DELETE /api/comments/:id`
- `GET /api/me/videos`
- `GET /api/admin/videos`, `PATCH /api/admin/videos/:id`, `DELETE /api/admin/videos/:id`

Пароли хранятся в виде соли и `scrypt`-хэша. Сессия — токен в `localStorage`, передаётся заголовком `Authorization: Bearer ...`.
