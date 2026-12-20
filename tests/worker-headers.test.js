import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import worker, { OWN_CSP, OWN_HEADERS, PREVIEW_CSP, ownResponse, renderTaskPreviewHtml } from '../worker/index.js';
import { renderPage } from '../worker/seo.js';
import { cwApi } from '../worker/cw.js';
import { contactApi } from '../worker/contact.js';

/* Аудит 17.12, раздел 3: ответы, которые воркер собирает сам, получают
   заголовки безопасности; HEAD — без тела; превью ботам — на языке адреса. */

const headersFile = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8');
const headerValue = name => headersFile.match(new RegExp(`^\\s+${name}: (.+)$`, 'm'))?.[1].trim();

const env = (extra = {}) => ({
  ASSETS: { fetch: vi.fn().mockImplementation(async () => new Response('SPA', { headers: { 'content-type': 'text/plain' } })) },
  ...extra
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('заголовки на собственных ответах воркера', () => {
  it('значения совпадают с public/_headers', () => {
    for (const name of ['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Strict-Transport-Security']) {
      expect(OWN_HEADERS[name], name).toBe(headerValue(name));
    }
    expect(headerValue('Strict-Transport-Security')).toBe('max-age=2592000');
  });

  it('неизвестный /api/* — JSON 404 с заголовками и строгим CSP', async () => {
    const response = await worker.fetch(new Request('https://mathtasks.lv/api/nothing'), env());
    expect(response.status).toBe(404);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('x-frame-options')).toBe('DENY');
    expect(response.headers.get('content-security-policy')).toBe(OWN_CSP);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({ error: 'not_found' });
  });

  it('каждый адрес API и assetlinks — с заголовками на настоящем ответе', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response('[]')));
    const e = env({ SUPABASE_URL: 'https://db.example', SUPABASE_KEY: 'anon' });
    for (const path of ['/api/duel/nothing', '/api/contact', '/api/cw/nothing', '/api/backup/list', '/api/push/key',
      '/.well-known/assetlinks.json']) {
      const response = await worker.fetch(new Request(`https://mathtasks.lv${path}`), e);
      for (const [name, value] of Object.entries(OWN_HEADERS)) expect(response.headers.get(name), `${path} ${name}`).toBe(value);
      expect(response.headers.get('content-security-policy'), path).toBe(OWN_CSP);
    }
  });

  it('карта сайта — с заголовками, но без CSP', async () => {
    const response = await worker.fetch(new Request('https://mathtasks.lv/sitemap.xml'), {});
    expect(response.headers.get('content-type')).toContain('application/xml');
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
    expect(response.headers.get('content-security-policy')).toBeNull();
  });

  it('404 в папке сборки — с заголовками', async () => {
    const e = env();
    e.ASSETS.fetch.mockImplementation(async () => new Response('<!doctype html>', { headers: { 'content-type': 'text/html' } }));
    const response = await worker.fetch(new Request('https://mathtasks.lv/assets/nothing.txt'), e);
    expect(response.status).toBe(404);
    expect(response.headers.get('content-security-policy')).toBe(OWN_CSP);
  });

  it('устаревший хеш без замены — тоже 404 с заголовками', async () => {
    const e = env();
    e.ASSETS.fetch.mockImplementation(async () => new Response('<!doctype html><link href="/assets/other-1.css">', { headers: { 'content-type': 'text/html' } }));
    const response = await worker.fetch(new Request('https://mathtasks.lv/assets/gone-abc123.js'), e);
    expect(response.status).toBe(404);
    expect(response.headers.get('strict-transport-security')).toBe('max-age=2592000');
  });

  it('файл сборки отдаётся как есть, без чужого CSP', async () => {
    const e = env();
    const file = new Response('body{}', { headers: { 'content-type': 'text/css' } });
    e.ASSETS.fetch.mockImplementation(async () => file);
    const response = await worker.fetch(new Request('https://mathtasks.lv/assets/nachala-abc.css'), e);
    expect(response).toBe(file);
  });

  it('свой заголовок ответа не перезаписывается; HEAD — без тела; workers.dev — noindex', async () => {
    const original = new Response('{}', { headers: { 'Content-Security-Policy': "default-src 'self'" } });
    const response = ownResponse(original, new Request('https://x.y.workers.dev/api/a', { method: 'HEAD' }));
    expect(response.headers.get('content-security-policy')).toBe("default-src 'self'");
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
    expect(await response.text()).toBe('');
  });

  it('редирект не трогается', () => {
    const redirect = Response.redirect('https://mathtasks.lv/trainer', 301);
    expect(ownResponse(redirect, new Request('https://mathtasks.lv/a'))).toBe(redirect);
  });
});

describe('HEAD у renderPage', () => {
  const head = path => new Request(`https://mathtasks.lv${path}`, { method: 'HEAD' });

  it('файл не-HTML — без тела, заголовки статики на месте', async () => {
    const e = env();
    e.ASSETS.fetch.mockImplementation(async () => new Response('body{}', { headers: { 'content-type': 'text/css', 'x-test': '1' } }));
    const response = await renderPage(head('/style.css'), e);
    expect(response.status).toBe(200);
    expect(response.headers.get('x-test')).toBe('1');
    expect(await response.text()).toBe('');
  });

  it('отдельная страница — без тела', async () => {
    const e = env();
    e.ASSETS.fetch.mockImplementation(async () => new Response('<!doctype html><title>Тренажёр</title>', { headers: { 'content-type': 'text/html' } }));
    const response = await renderPage(head('/no-such-route-xyz'), e);
    expect(await response.text()).toBe('');
  });
});

describe('превью задачи для ботов', () => {
  const task = {
    id: 7, title: 'Площадь круга', title_lv: 'Riņķa laukums',
    condition_latex: 'Найдите площадь.', condition_latex_lv: 'Aprēķiniet laukumu.',
    condition_image: 'condition/task-7-v1.svg', topics: { title: 'Круг', title_lv: 'Riņķis', grade: 8 }
  };

  it('/ru/ — русский язык, русские тексты, класс по-русски', () => {
    const html = renderTaskPreviewHtml(task, { url: 'https://mathtasks.lv/ru/task/7', origin: 'https://mathtasks.lv', lang: 'ru' });
    expect(html).toContain('<html lang="ru">');
    expect(html).toContain('<title>Площадь круга [8 класс] • Круг — MathTasks</title>');
    expect(html).toContain('Найдите площадь.');
    expect(html).toContain('Открыть задачу на MathTasks');
  });

  it('путь в бакете и SVG — обложка сайта; растровый адрес — как есть', () => {
    expect(renderTaskPreviewHtml(task, { origin: 'https://mathtasks.lv' }))
      .toContain('<meta property="og:image" content="https://mathtasks.lv/og-cover.png">');
    const png = renderTaskPreviewHtml({ ...task, condition_image: 'https://cdn.example.com/a.png' }, { origin: 'https://mathtasks.lv' });
    expect(png).toContain('<meta property="og:image" content="https://cdn.example.com/a.png">');
  });

  it('адрес превью — основного домена, без меток, язык из адреса', async () => {
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => new Response(JSON.stringify([task]))));
    const request = new Request('https://mathtasks-worker.example.workers.dev/ru/task/7-ploshchad?utm_source=x', {
      headers: { 'user-agent': 'TelegramBot (like TwitterBot)' }
    });
    const response = await worker.fetch(request, env({ SUPABASE_URL: 'https://db.example', SUPABASE_KEY: 'anon' }));
    const html = await response.text();
    expect(html).toContain('<html lang="ru">');
    expect(html).toContain('<meta property="og:url" content="https://mathtasks.lv/ru/task/7-ploshchad">');
    expect(html).toContain('<link rel="canonical" href="https://mathtasks.lv/ru/task/7-ploshchad">');
    expect(response.headers.get('content-security-policy')).toBe(PREVIEW_CSP);
    expect(response.headers.get('x-robots-tag')).toBe('noindex');
  });
});

describe('мелочи', () => {
  it('/ru/trainer.html — 301 на /trainer, метки адреса сохраняются', async () => {
    const response = await worker.fetch(new Request('https://mathtasks.lv/ru/trainer.html'), env());
    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('https://mathtasks.lv/trainer');
    const duel = await worker.fetch(new Request('https://mathtasks.lv/ru/duel?play=daily'), env());
    expect(duel.headers.get('location')).toBe('https://mathtasks.lv/duel?play=daily');
  });

  it('429 у контрольной и формы связи — с Retry-After', async () => {
    const limited = { DUEL_LIMIT: { limit: async () => ({ success: false }) } };
    const post = path => new Request(`https://mathtasks.lv${path}`, { method: 'POST', body: '{}', headers: { origin: 'https://mathtasks.lv' } });
    const cw = await cwApi(post('/api/cw/submit'), { SUPABASE_URL: 'https://db.example', SUPABASE_SERVICE_ROLE_KEY: 's', ...limited });
    const contact = await contactApi(post('/api/contact'),
      { TELEGRAM_BOT_TOKEN: 't', TELEGRAM_CHAT_ID: 'c', TURNSTILE_SECRET_KEY: 'k', TURNSTILE_SITE_KEY: 'k', ...limited });
    for (const response of [cw, contact]) {
      expect(response.status).toBe(429);
      expect(response.headers.get('retry-after')).toBe('60');
    }
  });
});
