import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { createServer } from 'vite';

async function waitFor(check) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    const result = check();
    if (result) return result;
    await delay(15);
  }
  assert.fail('Интерфейс не перешёл в ожидаемое состояние');
}

test('Главная гидратируется, чат восстанавливается после таймаута и история кейсов остаётся корректной', async (t) => {
  const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.com/#/case/1win-product', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.HTMLElement.prototype.scrollTo = () => {};
  document.fonts ??= { ready: Promise.resolve() };
  globalThis.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };

  const setTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms) => setTimeout(fn, ms === 10_000 ? 10 : ms);
  let timedOut = false;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/starters')) return new Response('{}');
    return new Promise((_, reject) => {
      options.signal.addEventListener('abort', () => {
        timedOut = true;
        reject(options.signal.reason);
      }, { once: true });
    });
  });

  const server = await createServer({ server: { middlewareMode: true, watch: null, ws: false } });
  t.after(() => server.close());
  const { default: App } = await server.ssrLoadModule('/src/App.tsx');
  const { hydrateRoot } = await import('react-dom/client');
  const container = document.getElementById('root');
  assert.match(container.textContent, /Привет! Я Никита/);
  assert.equal(container.querySelectorAll('img[fetchpriority="low"]').length, 8);
  const hydrationErrors = [];
  const root = hydrateRoot(container, createElement(App, { initialDay: container.dataset.renderDay }), {
    onRecoverableError: error => hydrationErrors.push(error),
  });

  try {
    await waitFor(() => container.querySelector('.case'));
    assert.deepEqual(hydrationErrors, []);

    const input = await waitFor(() => document.querySelector('.case-chat-input'));
    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
    setValue.call(input, 'Как устроена касса?');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await waitFor(() => !input.form.querySelector('button[type="submit"]').disabled);
    input.form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(() => document.body.textContent.includes('Чат сейчас недоступен') &&
      !document.querySelector('.case-chat-typing'));
    assert.equal(timedOut, true);
    setValue.call(input, 'Как устроен вывод?');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await waitFor(() => !input.form.querySelector('button[type="submit"]').disabled);

    const initialLength = window.history.length;
    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    }
    await waitFor(() => !container.querySelector('.case'));
    assert.equal(window.history.length, initialLength + 1);
    window.history.back();
    await waitFor(() => container.querySelector('.case'));
    assert.equal(window.location.hash, '#/case/1win-product');

    // Навигация во время анимации отменяет ожидающее закрытие.
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    await waitFor(() => container.querySelector('.case.is-closing'));
    window.location.hash = '#/case/1win';
    await waitFor(() => container.querySelector('.case--ds'));
    await delay(250);
    assert.equal(window.location.hash, '#/case/1win');
    assert.ok(container.querySelector('.case--ds'));
  } finally {
    root.unmount();
  }
});
