import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

// Проверяем собранное приложение. Только в нём Vite добавляет к import загрузку CSS.
test('После сбоя предварительной загрузки CSS вместо панели без стилей доступна перезагрузка', async t => {
  const dist = new URL('../dist/', import.meta.url);
  const html = await readFile(new URL('index.html', dist), 'utf8');
  const { window } = new JSDOM(html, { url: 'https://example.com/', pretendToBeVisual: true });
  t.after(() => window.close());
  const { document } = window;
  Object.assign(globalThis, {
    window, document, Event: window.Event, MutationObserver: window.MutationObserver,
    requestAnimationFrame: window.requestAnimationFrame.bind(window),
    cancelAnimationFrame: window.cancelAnimationFrame.bind(window),
    IntersectionObserver: class { observe() {} disconnect() {} },
  });
  t.mock.method(globalThis, 'fetch', async () => new Response('{}'));
  document.fonts ??= { ready: Promise.resolve() };
  window.HTMLElement.prototype.scrollTo = () => {};
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.requestIdleCallback = callback => window.setTimeout(callback, 0);
  window.cancelIdleCallback = id => window.clearTimeout(id);

  const main = document.querySelector('script[type="module"]').getAttribute('src');
  await import(new URL(main.replace(/^\//, ''), dist));
  const cssSelector = 'link[rel="stylesheet"][href*="CasePage-"]';
  for (let i = 0; i < 100 && !document.querySelector(cssSelector); i++) await delay(15);
  const css = document.querySelector(cssSelector);
  assert.ok(css, 'Началась предзагрузка стилей кейса');
  css.dispatchEvent(new window.Event('error'));
  await delay(0);
  assert.equal(document.querySelector('.case-load-status'), null);
  document.querySelector('.preview').click();
  for (let i = 0; i < 100 && !document.querySelector('.case, .case-load-status'); i++) await delay(15);
  assert.equal(document.querySelector('.case'), null);
  assert.equal(document.querySelector('.case-load-status button')?.textContent, 'Обновить страницу');
});
