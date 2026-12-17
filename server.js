'use strict';

const express = require('express');
const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const PUBLIC_DIR = ROOT;
const DATA_DIR = path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(ROOT, 'uploads');
const DB_FILE = path.join(DATA_DIR, 'db.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

/* ----------------------------- Хранилище ----------------------------- */

function emptyDb() {
  return { users: [], videos: [], likes: [], comments: [], sessions: {}, actions: [] };
}

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyPassword(password, user) {
  const actual = crypto.scryptSync(password, user.salt, 64);
  const expected = Buffer.from(user.passwordHash, 'hex');
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function encryptVideoUrl(videoUrl) {
  if (!videoUrl) return '';
  // AES-256 требует ключ длиной 32 байта (256 бит)
  const key = Buffer.from('video-hosting-secret-key-32bytes-exact', 'utf8').subarray(0, 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(videoUrl, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  return iv.toString('hex') + encrypted;
}

function seedDb() {
  const admin = hashPassword('admin123');
  const user = hashPassword('user123');
  const anna = hashPassword('anna123');
  const now = Date.now();

  const db = emptyDb();
  db.users = [
    {
      id: 'u_admin', email: 'admin@video.local', username: 'Администратор',
      passwordHash: admin.hash, salt: admin.salt, role: 'admin', createdAt: now - 1000 * 60 * 60 * 24 * 10
    },
    {
      id: 'u_user', email: 'user@video.local', username: 'Иван',
      passwordHash: user.hash, salt: user.salt, role: 'user', createdAt: now - 1000 * 60 * 60 * 24 * 8
    },
    {
      id: 'u_anna', email: 'anna@video.local', username: 'Анна',
      passwordHash: anna.hash, salt: anna.salt, role: 'user', createdAt: now - 1000 * 60 * 60 * 24 * 6
    }
  ];

  // Initialize sample actions
  db.actions = [
    { id: 'a1', userId: 'u_admin', userUsername: 'Администратор', actionType: 'login', description: 'Вход в систему', createdAt: now - 1000 * 60 * 60 * 24 * 30 },
    { id: 'a2', userId: 'u_admin', userUsername: 'Администратор', actionType: 'logout', description: 'Выход из аккаунта', createdAt: now - 1000 * 60 * 60 * 24 * 20 },
    { id: 'a3', userId: 'u_user', userUsername: 'Иван', actionType: 'login', description: 'Вход в систему', createdAt: now - 1000 * 60 * 60 * 24 * 15 },
  ];

  const sample = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';
  db.videos = [
    {
      id: 'v1', title: 'Big Buck Bunny — классика анимации',
      description: 'Короткометражный анимационный фильм Blender Foundation. Отличный пример открытого контента.',
      videoUrl: `${sample}/BigBuckBunny.mp4`,
      thumbnailUrl: `${sample}/images/BigBuckBunny.jpg`,
      authorId: 'u_user', authorName: 'Иван', status: 'published', commentsEnabled: true,
      views: 1284, createdAt: now - 1000 * 60 * 60 * 24 * 4
    },
    {
      id: 'v2', title: 'Elephants Dream — первый открытый фильм',
      description: 'Экспериментальный анимационный фильм, созданный сообществом Blender.',
      videoUrl: `${sample}/ElephantsDream.mp4`,
      thumbnailUrl: `${sample}/images/ElephantsDream.jpg`,
      authorId: 'u_anna', authorName: 'Анна', status: 'published', commentsEnabled: true,
      views: 742, createdAt: now - 1000 * 60 * 60 * 24 * 3
    },
    {
      id: 'v3', title: 'Sintel — фэнтези-история',
      description: 'Анимационный фильм о девушке и её драконе. Музыка и визуальный ряд.',
      videoUrl: `${sample}/Sintel.mp4`,
      thumbnailUrl: `${sample}/images/Sintel.jpg`,
      authorId: 'u_user', authorName: 'Иван', status: 'published', commentsEnabled: true,
      views: 986, createdAt: now - 1000 * 60 * 60 * 24 * 2
    },
    {
      id: 'v4', title: 'For Bigger Blazes — короткий ролик',
      description: 'Небольшое демо-видео для проверки плеера и интерфейса.',
      videoUrl: `${sample}/ForBiggerBlazes.mp4`,
      thumbnailUrl: `${sample}/images/ForBiggerBlazes.jpg`,
      authorId: 'u_anna', authorName: 'Анна', status: 'published', commentsEnabled: false,
      views: 415, createdAt: now - 1000 * 60 * 60 * 18
    },
    {
      id: 'v5', title: 'Tears of Steel — научная фантастика',
      description: 'Фильм Blender Foundation в жанре sci-fi. Скрыт модератором для примера.',
      videoUrl: `${sample}/TearsOfSteel.mp4`,
      thumbnailUrl: `${sample}/images/TearsOfSteel.jpg`,
      authorId: 'u_user', authorName: 'Иван', status: 'hidden', commentsEnabled: true,
      views: 132, createdAt: now - 1000 * 60 * 60 * 6
    },
    {
      id: 'v6', title: 'Rutube — пример интерактивного видео',
      description: 'Ролик с Rutube. Площадка доступна в РФ без VPN, воспроизводится встроенным плеером.',
      videoUrl: 'https://rutube.ru/video/c58d26a4cee64df61b940e8d8d5d4445/',
      thumbnailUrl: 'https://pic.rtbcdn.ru/video/2024-11-06/60/fd/60fd405fd7c430cb8dcc846325fa7e03.jpg?size=l',
      authorId: 'u_anna', authorName: 'Анна', status: 'published', commentsEnabled: true,
      views: 634, createdAt: now - 1000 * 60 * 60 * 12
    },
    {
      id: 'v7', title: 'Одноклассники — основы веб-дизайна',
      description: 'Видео с ok.ru: практика в Figma и создание первого макета. Доступно в РФ.',
      videoUrl: 'https://ok.ru/video/1570439958787',
      thumbnailUrl: 'https://iv.okcdn.ru/i?r=BEH7dJIjJJO0pjyIf46vcZ9AoSczKlA7HM7irDSSKqq_6OsQRQWLLZFsvveR5pBK46m5CqdNleAEysdLnA60zUgQ&fn=external_8',
      authorId: 'u_user', authorName: 'Иван', status: 'published', commentsEnabled: true,
      views: 358, createdAt: now - 1000 * 60 * 60 * 9
    },
    {
      id: 'v8', title: 'Rutube — что такое oEmbed',
      description: 'Ещё один пример ролика с Rutube: как сайты встраивают видео со сторонних площадок.',
      videoUrl: 'https://rutube.ru/video/190d1d5f4081959426a3b2c915849291/',
      thumbnailUrl: 'https://pic.rtbcdn.ru/video/59/95/5995979df8d1a9948a6a821505d338e2.jpg?size=l',
      authorId: 'u_anna', authorName: 'Анна', status: 'published', commentsEnabled: false,
      views: 271, createdAt: now - 1000 * 60 * 60 * 5
    },
    {
      id: 'v9', title: 'Rutube — вставка html-кода',
      description: 'Видео из документации 1С-Битрикс о размещении роликов на сайте через html-код.',
      videoUrl: 'https://rutube.ru/video/58e22e43f86683faa867bf647286ac76/',
      thumbnailUrl: 'https://pic.rtbcdn.ru/video/6e/ce/6ece6f8f30177518c97e604e7abdd2fd.png?size=l',
      authorId: 'u_user', authorName: 'Иван', status: 'published', commentsEnabled: true,
      views: 196, createdAt: now - 1000 * 60 * 60 * 3
    }
  ];

  db.likes = [
    { userId: 'u_anna', videoId: 'v1', value: 1 },
    { userId: 'u_user', videoId: 'v2', value: 1 },
    { userId: 'u_anna', videoId: 'v3', value: 1 },
    { userId: 'u_user', videoId: 'v4', value: -1 }
  ];

  db.comments = [
    { id: 'c1', videoId: 'v1', userId: 'u_anna', username: 'Анна', text: 'Обожаю этот мультфильм с детства!', createdAt: now - 1000 * 60 * 60 * 20, deleted: false },
    { id: 'c2', videoId: 'v1', userId: 'u_user', username: 'Иван', text: 'Отличный пример открытой анимации.', createdAt: now - 1000 * 60 * 60 * 17, deleted: false },
    { id: 'c3', videoId: 'v2', userId: 'u_user', username: 'Иван', text: 'Интересный эксперимент, но сюжет своеобразный.', createdAt: now - 1000 * 60 * 60 * 10, deleted: false },
    { id: 'c4', videoId: 'v3', userId: 'u_anna', username: 'Анна', text: 'Красивая история и музыка.', createdAt: now - 1000 * 60 * 60 * 4, deleted: false }
  ];

  db.seedVersion = 2;
  return db;
}

function loadDb() {
  if (!fs.existsSync(DB_FILE)) {
    const fresh = seedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2));
    return fresh;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

    /* Добавляем демо-ролики с российских площадок в уже существующую базу */
    if (parsed.seedVersion !== 2 && Array.isArray(parsed.videos)) {
      parsed.videos = parsed.videos.map(video => video || {});
      const fresh = seedDb();
      fresh.videos.filter(v => ['v4', 'v6', 'v7', 'v8', 'v9'].includes(v.id)).forEach(video => {
        const existing = parsed.videos.find(item => item.id === video.id);
        if (!existing) parsed.videos.push(video);
        else if (existing.videoUrl && existing.videoUrl.includes('youtube')) Object.assign(existing, video);
      });
      parsed.seedVersion = 2;
      fs.writeFileSync(DB_FILE, JSON.stringify(parsed, null, 2));
    }

    return { ...emptyDb(), ...parsed };
  } catch (error) {
    console.error('Не удалось прочитать data/db.json, создаём исходные данные:', error.message);
    const fresh = seedDb();
    fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2));
    return fresh;
  }
}

let db = loadDb();

function saveDb() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

/* ----------------------------- Утилиты ----------------------------- */

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    username: user.username,
    role: user.role,
    createdAt: user.createdAt
  };
}

function findUserByLogin(login) {
  const query = String(login || '').trim().toLowerCase();
  return db.users.find(u => u.email.toLowerCase() === query || u.username.toLowerCase() === query);
}

function issueToken(userId) {
  const token = crypto.randomBytes(24).toString('hex');
  db.sessions[token] = userId;
  return token;
}

function likeCounts(videoId) {
  const rows = db.likes.filter(l => l.videoId === videoId);
  return {
    likes: rows.filter(l => l.value === 1).length,
    dislikes: rows.filter(l => l.value === -1).length
  };
}

function serializeVideo(video, extra = {}) {
  return {
    id: video.id,
    title: video.title,
    description: video.description || '',
    videoUrl: video.videoUrl,
    thumbnailUrl: video.thumbnailUrl || '',
    authorId: video.authorId,
    authorName: video.authorName,
    status: video.status,
    commentsEnabled: !!video.commentsEnabled,
    views: video.views || 0,
    createdAt: video.createdAt,
    ...likeCounts(video.id),
    ...extra
  };
}

function serializeComment(comment) {
  return {
    id: comment.id,
    videoId: comment.videoId,
    userId: comment.userId,
    username: comment.username,
    text: comment.text,
    createdAt: comment.createdAt
  };
}

function visibleComments(videoId) {
  return db.comments
    .filter(c => c.videoId === videoId && !c.deleted)
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(serializeComment);
}

function fail(res, status, message) {
  return res.status(status).json({ error: message });
}

/* ----------------------------- Обложки со сторонних сайтов ----------------------------- */

function fetchText(target, redirects = 0) {
  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(target);
    } catch (_error) {
      return reject(new Error('Некорректная ссылка'));
    }
    const hostname = parsed.hostname.toLowerCase();
    if (!['http:', 'https:'].includes(parsed.protocol) ||
        hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' ||
        hostname.endsWith('.local') || /^10\./.test(hostname) || /^192\.168\./.test(hostname) ||
        /^169\.254\./.test(hostname) || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)) {
      return reject(new Error('Ссылка не разрешена'));
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const request = client.get(target, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; VideoHosting/1.0)',
        'Accept': 'text/html,application/json;q=0.9,*/*;q=0.8'
      }
    }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location && redirects < 3) {
        response.resume();
        return resolve(fetchText(new URL(response.headers.location, target).toString(), redirects + 1));
      }
      if (response.statusCode < 200 || response.statusCode >= 300) {
        response.resume();
        return reject(new Error(`Сайт вернул HTTP ${response.statusCode}`));
      }
      let data = '';
      response.setEncoding('utf8');
      response.on('data', chunk => {
        data += chunk;
        if (data.length > 2 * 1024 * 1024) request.destroy(new Error('Ответ слишком большой'));
      });
      response.on('end', () => resolve(data));
    });
    request.setTimeout(8000, () => request.destroy(new Error('Таймаут запроса')));
    request.on('error', reject);
  });
}

function sourceInfo(rawUrl) {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.replace(/^www\./, '').toLowerCase();

    if (host === 'youtu.be') return { type: 'youtube', id: url.pathname.split('/').filter(Boolean)[0] };
    if (['youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(host)) {
      const id = url.searchParams.get('v') ||
        (String(url.pathname).match(/\/(?:embed|shorts|live)\/([^/]+)/) || [])[1];
      return id ? { type: 'youtube', id } : null;
    }
    if (host === 'rutube.ru' || host === 'm.rutube.ru') {
      const id = (String(url.pathname).match(/\/(?:video|play|play\/embed)\/([A-Za-z0-9]+)/) || [])[1];
      return id ? { type: 'rutube', id } : null;
    }
    if (['ok.ru', 'm.ok.ru', 'ok.com'].includes(host)) {
      const id = (String(url.pathname).match(/\/(?:video|videoembed)\/(\d+)/) || [])[1];
      return id ? { type: 'ok', id } : null;
    }
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const id = (String(url.pathname).match(/\/(\d+)/) || [])[1];
      return id ? { type: 'vimeo', id } : null;
    }
  } catch (_error) {
    return null;
  }
  return null;
}

function validateText(value, label, max = 2000) {
  const text = String(value || '').trim();
  if (!text) return { error: `Укажите ${label}` };
  if (text.length > max) return { error: `${label}: не более ${max} символов` };
  return { value: text };
}

function validateUrl(value, label, required = true) {
  const raw = String(value || '').trim();
  if (!raw) return required ? { error: `Укажите ${label}` } : { value: '' };
  if (raw.length > 2000) return { error: `${label}: слишком длинная ссылка` };
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { error: `${label}: поддерживаются только http и https` };
    }
    return { value: raw };
  } catch (_error) {
    return { error: `${label}: некорректная ссылка` };
  }
}

/* Обложка может быть как ссылкой, так и кадром из видео в base64 */
function validateThumbnail(value) {
  const raw = String(value || '').trim();
  if (!raw) return { value: '' };
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=\s]+$/.test(raw) && raw.length <= 2 * 1024 * 1024) {
    return { value: raw };
  }
  return validateUrl(raw, 'ссылка на обложку', false);
}

/* Получает обложку по ссылке на видео с сайта-источника (YouTube / Rutube / Vimeo / OK).
   Возвращает { thumbnailUrl } или null, если обложку получить не удалось. */
async function resolveThumbnailFromSource(rawUrl) {
  const info = sourceInfo(rawUrl);
  if (!info) return null;

  if (info.type === 'youtube') {
    return { thumbnailUrl: `https://i.ytimg.com/vi/${info.id}/hqdefault.jpg` };
  }

  let body;
  let thumbnailUrl = '';

  if (info.type === 'rutube') {
    body = await fetchText(`https://rutube.ru/api/oembed/?url=${encodeURIComponent(rawUrl)}&format=json`);
    try {
      thumbnailUrl = JSON.parse(body).thumbnail_url || '';
    } catch (_error) {
      return null;
    }
  } else if (info.type === 'vimeo') {
    body = await fetchText(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(rawUrl)}`);
    try {
      thumbnailUrl = JSON.parse(body).thumbnail_url || '';
    } catch (_error) {
      return null;
    }
  } else if (info.type === 'ok') {
    body = await fetchText(`https://ok.ru/video/${info.id}`);
    const match = String(body).match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i);
    thumbnailUrl = match ? match[1].replace(/&amp;/g, '&') : '';
  }

  if (!thumbnailUrl) return null;
  const validated = validateThumbnail(thumbnailUrl);
  if (validated.error) return null;
  return { thumbnailUrl: validated.value };
}

/* ----------------------------- Приложение ----------------------------- */

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use('/uploads', express.static(UPLOAD_DIR));

app.get('/api/thumb', async (req, res) => {
  const raw = String(req.query.url || '').trim();
  if (!raw) return fail(res, 400, 'Укажите ссылку на видео');

  try {
    const result = await resolveThumbnailFromSource(raw);
    if (!result) return fail(res, 404, 'Обложка для этой ссылки не поддерживается');
    return res.json(result);
  } catch (error) {
    return fail(res, 502, 'Не удалось получить обложку с сайта: ' + error.message);
  }
});

function userFromRequest(req) {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  const userId = token && db.sessions[token];
  return userId ? db.users.find(u => u.id === userId) || null : null;
}

function attachUser(req, _res, next) {
  req.user = userFromRequest(req);
  next();
}

function requireAuth(req, res, next) {
  if (!req.user) return fail(res, 401, 'Требуется авторизация');
  next();
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return fail(res, 403, 'Доступ только для администратора');
  next();
}

/* ----------------------------- AUTH API ----------------------------- */

app.post('/api/auth/register', (req, res) => {
  const { email, username, password } = req.body || {};
  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedName = String(username || '').trim();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) return fail(res, 400, 'Некорректный email');
  if (normalizedName.length < 2 || normalizedName.length > 40) return fail(res, 400, 'Имя должно быть от 2 до 40 символов');
  if (String(password || '').length < 6) return fail(res, 400, 'Пароль должен быть не короче 6 символов');
  if (db.users.some(u => u.email === normalizedEmail)) return fail(res, 409, 'Этот email уже занят');
  if (db.users.some(u => u.username.toLowerCase() === normalizedName.toLowerCase())) {
    return fail(res, 409, 'Это имя пользователя уже занято');
  }

  const { salt, hash } = hashPassword(password);
  const user = {
    id: 'u_' + crypto.randomBytes(8).toString('hex'),
    email: normalizedEmail,
    username: normalizedName,
    passwordHash: hash,
    salt,
    role: 'user',
    createdAt: Date.now()
  };
  db.users.push(user);
  const token = issueToken(user.id);
  saveDb();
  res.status(201).json({ token, user: publicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { login, password } = req.body || {};
  const user = findUserByLogin(login);
  if (!user || !verifyPassword(String(password || ''), user)) {
    return fail(res, 401, 'Неверный логин или пароль');
  }
  const token = issueToken(user.id);
  // Логируем вход в систему
  db.actions.push({
    id: 'a' + crypto.randomBytes(4).toString('hex'),
    userId: user.id,
    userUsername: user.username,
    actionType: 'login',
    description: 'Вход в систему',
    videoId: null,
    videoUrl: null,
    createdAt: Date.now()
  });
  saveDb();
  res.json({ token, user: publicUser(user) });
});

app.post('/api/auth/logout', attachUser, (req, res) => {
  const header = req.get('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (token) delete db.sessions[token];
  // Логируем выход из аккаунта
  db.actions.push({
    id: 'a' + crypto.randomBytes(4).toString('hex'),
    userId: req.user.id,
    userUsername: req.user.username,
    actionType: 'logout',
    description: 'Выход из аккаунта',
    videoId: null,
    videoUrl: null,
    createdAt: Date.now()
  });
  saveDb();
  res.json({ ok: true });
});

app.get('/api/auth/me', attachUser, (req, res) => {
  res.json(publicUser(req.user));
});

/* ----------------------------- VIDEO API ----------------------------- */

app.get('/api/videos', (req, res) => {
  const query = String(req.query.q || '').trim().toLowerCase();
  let videos = db.videos.filter(v => v.status === 'published');

  if (query) {
    videos = videos.filter(v =>
      v.title.toLowerCase().includes(query) ||
      (v.description || '').toLowerCase().includes(query) ||
      (v.authorName || '').toLowerCase().includes(query)
    );
  }

  videos.sort((a, b) => b.createdAt - a.createdAt);
  res.json(videos.map(v => serializeVideo(v)));
});

app.get('/api/me/videos', attachUser, requireAuth, (req, res) => {
  const videos = db.videos
    .filter(v => v.authorId === req.user.id && v.status !== 'deleted')
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(v => serializeVideo(v));
  res.json(videos);
});

app.get('/api/videos/:id', attachUser, (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id);
  const allowed = video && (
    video.status === 'published' ||
    req.user?.role === 'admin' ||
    (req.user && video.authorId === req.user.id)
  );
  if (!allowed || video.status === 'deleted') return fail(res, 404, 'Видео не найдено или недоступно');

  res.json({
    ...serializeVideo(video),
    myRating: req.user ? db.likes.find(l => l.userId === req.user.id && l.videoId === video.id)?.value || 0 : 0,
    comments: visibleComments(video.id)
  });
});

app.post('/api/videos/:id/view', (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id && v.status === 'published');
  if (!video) return fail(res, 404, 'Видео не найдено');
  video.views = (video.views || 0) + 1;
  saveDb();
  res.json({ views: video.views });
});

const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`);
  }
});

const upload = multer({
  storage: uploadStorage,
  limits: { fileSize: 200 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (file.fieldname === 'video') {
      const ok = file.mimetype.startsWith('video/') && ['.mp4', '.webm', '.mov', '.m4v'].includes(ext);
      return ok ? cb(null, true) : cb(new Error('Поддерживаются видеофайлы mp4, webm, mov, m4v'));
    }
    if (file.fieldname === 'thumbnail') {
      const ok = file.mimetype.startsWith('image/') && ['.jpg', '.jpeg', '.png', '.webp'].includes(ext);
      return ok ? cb(null, true) : cb(new Error('Поддерживаются изображения jpg, png, webp'));
    }
    cb(new Error('Неизвестное поле загрузки'));
  }
});

app.post('/api/videos', attachUser, requireAuth, (req, res) => {
  upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'thumbnail', maxCount: 1 }
  ])(req, res, error => {
    if (error) return fail(res, 400, error.message);
    if (!req.files?.video?.[0]) return fail(res, 400, 'Выберите видеофайл');

    const title = validateText(req.body.title, 'название', 120);
    if (title.error) return fail(res, 400, title.error);

    const description = validateText(req.body.description, 'описание', 2000).value || '';
    const videoFile = req.files.video[0];
    const thumbFile = req.files.thumbnail?.[0];

    const video = {
      id: 'v_' + crypto.randomBytes(8).toString('hex'),
      title: title.value,
      description,
      videoUrl: '/uploads/' + videoFile.filename,
      thumbnailUrl: thumbFile ? '/uploads/' + thumbFile.filename : '',
      authorId: req.user.id,
      authorName: req.user.username,
      status: 'published',
      commentsEnabled: true,
      views: 0,
      createdAt: Date.now()
    };
    db.videos.push(video);
    // Логируем создание видео
    db.actions.push({
      id: 'a' + crypto.randomBytes(4).toString('hex'),
      userId: req.user.id,
      userUsername: req.user.username,
      actionType: 'video_upload',
      description: 'Загрузка видеоролика',
      videoId: video.id,
      videoUrl: encryptVideoUrl(video.videoUrl),
      createdAt: Date.now()
    });
    saveDb();
    res.status(201).json(serializeVideo(video));
  });
});

app.post('/api/videos/link', attachUser, requireAuth, async (req, res) => {
  const title = validateText(req.body?.title, 'название', 120);
  if (title.error) return fail(res, 400, title.error);

  const description = validateText(req.body?.description, 'описание', 2000).value || '';
  const videoUrl = validateUrl(req.body?.videoUrl, 'ссылка на видео');
  if (videoUrl.error) return fail(res, 400, videoUrl.error);

  const thumbnailUrl = validateThumbnail(req.body?.thumbnailUrl);
  if (thumbnailUrl.error) return fail(res, 400, thumbnailUrl.error);

  const video = {
    id: 'v_' + crypto.randomBytes(8).toString('hex'),
    title: title.value,
    description,
    videoUrl: videoUrl.value,
    thumbnailUrl: thumbnailUrl.value,
    authorId: req.user.id,
    authorName: req.user.username,
    status: 'published',
    commentsEnabled: true,
    views: 0,
    createdAt: Date.now()
  };

  // Если ссылку на обложку не указали — подтягиваем её с сайта-источника.
  if (!video.thumbnailUrl) {
    try {
      const result = await resolveThumbnailFromSource(video.videoUrl);
      if (result && result.thumbnailUrl) video.thumbnailUrl = result.thumbnailUrl;
    } catch (_error) {
      // Обложку с сайта получить не удалось — оставляем пустым,
      // клиентский код позже попытается взять кадр из видео.
    }
  }

  db.videos.push(video);
  saveDb();
  res.status(201).json(serializeVideo(video));
});

app.post('/api/videos/:id/like', attachUser, requireAuth, (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id && v.status === 'published');
  if (!video) return fail(res, 404, 'Видео не найдено');

  const value = Number(req.body?.value);
  if (![1, -1, 0].includes(value)) return fail(res, 400, 'Некорректная оценка');

  const index = db.likes.findIndex(l => l.userId === req.user.id && l.videoId === video.id);
  if (value === 0) {
    if (index !== -1) db.likes.splice(index, 1);
  } else if (index === -1) {
    db.likes.push({ userId: req.user.id, videoId: video.id, value });
  } else {
    db.likes[index].value = value;
  }
  // Логируем действие лайк/дизлайк
  db.actions.push({
    id: 'a' + crypto.randomBytes(4).toString('hex'),
    userId: req.user.id,
    userUsername: req.user.username,
    actionType: 'like',
    description: value === 1 ? 'Поставили Like' : value === -1 ? 'Поставили Dislike' : 'Удалили оценку',
    videoId: video.id,
    videoUrl: encryptVideoUrl(video.videoUrl),
    createdAt: Date.now()
  });
  saveDb();
  res.json({ ...likeCounts(video.id), myRating: value });
});

app.post('/api/videos/:id/comments', attachUser, requireAuth, (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id && v.status === 'published');
  if (!video) return fail(res, 404, 'Видео не найдено');
  if (!video.commentsEnabled) return fail(res, 403, 'Комментарии заблокированы администратором');

  const text = validateText(req.body?.text, 'комментарий', 2000);
  if (text.error) return fail(res, 400, text.error);

  const comment = {
    id: 'c_' + crypto.randomBytes(8).toString('hex'),
    videoId: video.id,
    userId: req.user.id,
    username: req.user.username,
    text: text.value,
    createdAt: Date.now()
  };
  db.comments.push(comment);
  // Логируем оставленный комментарий
  db.actions.push({
    id: 'a' + crypto.randomBytes(4).toString('hex'),
    userId: req.user.id,
    userUsername: req.user.username,
    actionType: 'comment',
    description: 'Оставил комментарий',
    videoId: video.id,
    videoUrl: encryptVideoUrl(video.videoUrl),
    createdAt: Date.now()
  });
  saveDb();
  res.status(201).json(serializeComment(comment));
});

app.delete('/api/comments/:id', attachUser, requireAuth, (req, res) => {
  const comment = db.comments.find(c => c.id === req.params.id && !c.deleted);
  if (!comment) return fail(res, 404, 'Комментарий не найден');
  if (comment.userId !== req.user.id && req.user.role !== 'admin') {
    return fail(res, 403, 'Нельзя удалить чужой комментарий');
  }
  comment.deleted = true;
  saveDb();
  res.json({ ok: true });
});

/* ----------------------------- ADMIN API ----------------------------- */

app.get('/api/admin/videos', attachUser, requireAdmin, (_req, res) => {
  const videos = db.videos
    .slice()
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(v => serializeVideo(v, { hiddenReason: v.hiddenReason || null }));
  res.json(videos);
});

app.patch('/api/admin/videos/:id', attachUser, requireAdmin, (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id);
  if (!video) return fail(res, 404, 'Видео не найдено');

  const { status, commentsEnabled } = req.body || {};
  if (status !== undefined) {
    if (!['published', 'hidden', 'deleted'].includes(status)) return fail(res, 400, 'Некорректный статус');
    video.status = status;
    if (status === 'hidden' && !video.hiddenReason) video.hiddenReason = 'Скрыто администратором';
    if (status === 'published') delete video.hiddenReason;
  }
  if (commentsEnabled !== undefined) {
    video.commentsEnabled = Boolean(commentsEnabled);
  }
  saveDb();
  res.json(serializeVideo(video, { hiddenReason: video.hiddenReason || null }));
});

app.delete('/api/admin/videos/:id', attachUser, requireAdmin, (req, res) => {
  const video = db.videos.find(v => v.id === req.params.id);
  if (!video) return fail(res, 404, 'Видео не найдено');
  video.status = 'deleted';
  video.hiddenReason = 'Удалено за нарушение правил';
  saveDb();
  res.json({ ok: true });
});

app.get('/api/admin/users', attachUser, requireAdmin, (_req, res) => {
  const users = db.users.sort((a, b) => b.createdAt - a.createdAt).map(u => ({
    id: u.id,
    email: u.email,
    username: u.username,
    role: u.role,
    createdAt: u.createdAt
  }));
  res.json(users);
});

app.get('/api/admin/actions', attachUser, requireAdmin, (_req, res) => {
  let actions = db.actions.slice().sort((a, b) => b.createdAt - a.createdAt);

  // Фильтрация по пользователю
  const userId = _req.query.userId;
  if (userId) {
    actions = actions.filter(a => a.userId === userId);
  }

  // Фильтрация по типу действия
  const actionType = _req.query.actionType;
  if (actionType) {
    actions = actions.filter(a => a.actionType === actionType);
  }

  // Фильтрация по видео (есть видеоссылка)
  const withVideo = _req.query.withVideo;
  if (withVideo === 'true') {
    actions = actions.filter(a => a.videoUrl && a.videoUrl.length > 0);
  }

  actions = actions.map(a => ({
    id: a.id,
    userId: a.userId,
    userUsername: a.userUsername,
    actionType: a.actionType,
    description: a.description,
    videoId: a.videoId,
    videoUrl: a.videoUrl,
    createdAt: a.createdAt
  }));

  res.json(actions);
});

/* ----------------------------- Маршруты ----------------------------- */

app.use('/api', (_req, res) => fail(res, 404, 'Маршрут API не найден'));

const pages = {
  '/': 'index.html',
  '/video': 'video.html',
  '/auth': 'auth.html',
  '/cabinet': 'cabinet.html',
  '/upload': 'upload.html',
  '/admin': 'admin.html'
};

Object.entries(pages).forEach(([route, file]) => {
  app.get(route, (_req, res) => {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.sendFile(path.join(PUBLIC_DIR, file));
  });
});

app.use(express.static(PUBLIC_DIR, {
  index: false,
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (['.html', '.css', '.js', '.json', '.svg', '.webmanifest'].includes(ext)) {
      const ct = res.getHeader('Content-Type');
      if (ct && !String(ct).includes('charset')) {
        res.setHeader('Content-Type', String(ct) + '; charset=utf-8');
      }
    }
  }
}));

app.use((error, _req, res, _next) => {
  console.error(error);
  if (res.headersSent) return;
  fail(res, 500, 'Внутренняя ошибка сервера');
});

app.listen(PORT, () => {
  console.log(`ВидеоХаб запущен: http://localhost:${PORT}`);
  console.log('Демо-аккаунты: admin@video.local / admin123, user@video.local / user123');
});
