# Публикация ВидеоХаба на Netlify (регистрация и вход)

## 1. Создать проект Supabase
1. Создайте проект в Supabase.
2. Откройте Project Settings → API.
3. Скопируйте Project URL и anon/public key.

## 2. Задать переменные в Netlify
В Netlify откройте Site configuration → Environment variables и добавьте:
- `SUPABASE_URL` — Project URL из Supabase.
- `SUPABASE_ANON_KEY` — anon/public key из Supabase.

Не используйте `service_role` key в браузере или в этих настройках функции без отдельной необходимости. Для этого решения нужен именно anon/public key.

## 3. Загрузить проект
Загрузите содержимое папки `video-hosting` в GitHub и подключите репозиторий к Netlify. В качестве Publish directory оставьте `.`. Build command не нужен. После добавления переменных запустите Deploy site ещё раз.

## 4. Подтверждение почты
В Supabase → Authentication → URL Configuration укажите адрес опубликованного сайта в Site URL и добавьте его в Redirect URLs. Подтверждение email можно оставить включённым: после регистрации пользователь подтвердит адрес по письму и затем войдёт.

## Важно — что уже перенесено
Эта заготовка переносит на Netlify Functions только регистрацию, вход, проверку текущей сессии и выход через Supabase Auth. Остальные API сайта (каталог из базы, лайки, комментарии, загрузка видео, личный кабинет и админ-панель) пока остаются серверными маршрутами исходного Express-сервера и не заработают на Netlify до отдельного переноса в Supabase/Storage. Netlify не сохраняет локальные файлы `data/db.json` и `uploads/` между вызовами функций.
