import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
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

test('В сборке есть оба начертания Inter, ширина анимации задаётся тем же словом, что и буквы', async () => {
  const dist = new URL('../dist/', import.meta.url);
  for (const weight of ['Medium', 'SemiBold']) {
    const font = await readFile(new URL(`fonts/Inter-${weight}-core.woff2`, dist));
    assert.equal(font.toString('ascii', 0, 4), 'wOF2');
  }
  const dom = new JSDOM(await readFile(new URL('index.html', dist), 'utf8'));
  const words = dom.window.document.querySelectorAll('.fx-word');
  assert.ok(words.length > 0);
  for (const word of words) {
    assert.equal(word.dataset.word, word.querySelector('.fx-letters').textContent);
  }
  dom.window.close();
});

test('Главная гидратируется, чат восстанавливается после таймаута и история кейсов остаётся корректной', async (t) => {
  const html = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  const dom = new JSDOM(html, { url: 'https://example.com/#/case/1win-product', pretendToBeVisual: true });
  t.after(() => dom.window.close());
  const { window } = dom;
  globalThis.window = window;
  globalThis.document = window.document;
  globalThis.requestAnimationFrame = window.requestAnimationFrame.bind(window);
  globalThis.cancelAnimationFrame = window.cancelAnimationFrame.bind(window);
  const narrow = Object.assign(new window.EventTarget(), { matches: false });
  window.matchMedia = query => query === '(max-width: 1099px)'
    ? narrow
    : { matches: false, addEventListener() {}, removeEventListener() {} };
  window.HTMLElement.prototype.scrollTo = () => {};
  document.fonts ??= { ready: Promise.resolve() };
  globalThis.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  };

  const setTimeout = window.setTimeout.bind(window);
  window.setTimeout = (fn, ms) => setTimeout(fn, ms === 10_000 ? 10 : ms);
  let timedOut = false;
  const requests = [];
  const roleQuestion = 'Что ты делал в проекте?';
  const contactQuestion = 'Как с тобой связаться?';
  const roleReply = 'Я был ведущим дизайнером';
  const ambiguousQuestion = 'А сколько это занимает?';
  const payoutContext = { caseId: '1win-product', id: 'payout-time', questionIndex: 1 };
  const pendingContext = { ...payoutContext, pending: true };
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.includes('/starters')) return new Response('{}');
    const body = JSON.parse(options.body);
    requests.push(body);
    if (url.endsWith('/ask') && options.method === 'POST') {
      if (body.text === ambiguousQuestion) return Response.json({
        status: 'clarify', entryId: 'payout-time', context: pendingContext, messages: ['Вы про сроки вывода?'],
      });
      if (body.text === 'Да') return Response.json({
        status: 'answer', entryId: 'payout-time', context: payoutContext, messages: ['Стандартный вывод — от 120 минут'],
      });
      if (body.text === roleQuestion || body.text === contactQuestion) {
        const contact = body.text === contactQuestion;
        const entryId = contact ? 'contact' : 'role';
        return Response.json({
          status: 'answer', entryId, telegram: contact, suggestions: [],
          context: { caseId: body.caseId, id: entryId, questionIndex: 0 },
          messages: [contact ? 'По ссылке откроется личный чат с Никитой' : roleReply],
        });
      }
    }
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
  assert.equal(container.querySelectorAll('img[fetchpriority="low"]').length, 4);
  const hydrationErrors = [];
  const root = hydrateRoot(container, createElement(App, { initialDay: container.dataset.renderDay }), {
    onRecoverableError: error => hydrationErrors.push(error),
  });

  try {
    await waitFor(() => container.querySelector('.case'));
    assert.deepEqual(hydrationErrors, []);

    const input = await waitFor(() => document.querySelector('.case-chat-input'));
    const home = container.querySelector('.chat-surface');
    const cashierImages = container.querySelectorAll('.case-media img');
    assert.equal(cashierImages.length, 5);
    for (const image of cashierImages) assert.equal(image.width * 1280, image.height * 2150);
    const close = container.querySelector('.case-close');
    const cashier = home.querySelector('a[href="#/case/1win-product"]');
    const ds = home.querySelector('a[href="#/case/1win"]');
    assert.equal(document.activeElement, close);
    assert.equal(home.hasAttribute('inert'), false);

    // При сужении окна фокус с левой колонки переходит в панель и остаётся там.
    cashier.focus();
    narrow.matches = true;
    narrow.dispatchEvent(new window.Event('change'));
    await waitFor(() => container.querySelector('.case[aria-modal="true"]'));
    assert.ok(home.hasAttribute('inert'));
    assert.equal(document.activeElement, close);
    const tab = shiftKey => document.activeElement.dispatchEvent(
      new window.KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true, shiftKey }),
    );
    assert.equal(tab(true), false);
    assert.equal(document.activeElement, input);
    assert.equal(tab(false), false);
    assert.equal(document.activeElement, close);
    narrow.matches = false;
    narrow.dispatchEvent(new window.Event('change'));
    await waitFor(() => container.querySelector('.case[aria-modal="false"]'));
    assert.equal(home.hasAttribute('inert'), false);
    assert.equal(tab(true), true);

    const setValue = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set;
    const longQuestion = 'Как устроена касса? https://example.com/' + 'a'.repeat(130);
    setValue.call(input, longQuestion);
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await waitFor(() => !input.form.querySelector('button[type="submit"]').disabled);
    input.form.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    await waitFor(() => document.body.textContent.includes('Чат сейчас недоступен') &&
      !document.querySelector('.case-chat-typing'));
    assert.equal(timedOut, true);
    const assets = new URL('../dist/assets/', import.meta.url);
    const caseCss = (await readdir(assets)).find(name => /^CasePage-.*\.css$/.test(name));
    const style = document.createElement('style');
    style.textContent = await readFile(new URL(caseCss, assets), 'utf8');
    document.head.appendChild(style);
    const message = container.querySelector('.case-chat .case-question');
    assert.equal(message.textContent, longQuestion);
    assert.equal(window.getComputedStyle(message).overflowWrap, 'anywhere');

    setValue.call(input, 'Как устроен вывод?');
    input.dispatchEvent(new window.Event('input', { bubbles: true }));
    await waitFor(() => !input.form.querySelector('button[type="submit"]').disabled);

    // Действие браузера перехватываем только после обработчика React, чтобы JSDOM не сменил адрес.
    for (const modifier of ['metaKey', 'ctrlKey', 'shiftKey', 'altKey']) {
      let prevented;
      document.addEventListener('click', e => {
        prevented = e.defaultPrevented;
        e.preventDefault();
      }, { once: true });
      ds.dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, [modifier]: true }));
      assert.equal(prevented, false, modifier);
      assert.equal(window.location.hash, '#/case/1win-product');
      assert.equal(document.querySelector('.case-chat-input').value, 'Как устроен вывод?');
    }

    const initialLength = window.history.length;
    for (let i = 0; i < 2; i++) {
      window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    }
    await waitFor(() => !container.querySelector('.case'));
    assert.equal(document.activeElement, cashier);
    assert.equal(window.history.length, initialLength + 1);
    window.history.back();
    await waitFor(() => container.querySelector('.case'));
    assert.equal(window.location.hash, '#/case/1win-product');

    const send = async text => {
      const field = await waitFor(() => container.querySelector('.case-chat-input'));
      const button = field.form.querySelector('button[type="submit"]');
      setValue.call(field, text);
      field.dispatchEvent(new window.Event('input', { bubbles: true }));
      await waitFor(() => !button.disabled);
      button.click();
      return waitFor(() => [...container.querySelectorAll('.case-chat-turn')].find(
        turn => turn.querySelector('.case-question').textContent === text && turn.querySelector('.case-answers'),
      ));
    };

    // На уточнение передаём контекст с номером вопроса, без текста прошлой переписки.
    const role = await send(roleQuestion);
    assert.equal(role.querySelector('.case-answers').textContent, roleReply);
    assert.equal(role.querySelector('a'), null);
    const clarification = await send(ambiguousQuestion);
    assert.equal(clarification.querySelector('.case-answers').textContent, 'Вы про сроки вывода?');
    const confirmed = await send('Да');
    assert.equal(confirmed.querySelector('.case-answers').textContent, 'Стандартный вывод — от 120 минут');
    const contact = await send(contactQuestion);
    assert.deepEqual(requests.slice(1), [
      { caseId: '1win-product', text: roleQuestion, asked: [] },
      {
        caseId: '1win-product', text: ambiguousQuestion, asked: ['role'],
        context: { caseId: '1win-product', id: 'role', questionIndex: 0 },
      },
      { caseId: '1win-product', text: 'Да', asked: ['role'], context: pendingContext },
      { caseId: '1win-product', text: contactQuestion, asked: ['role', 'payout-time'], context: payoutContext },
    ]);
    const telegram = await waitFor(() => contact.querySelector('a'));
    assert.equal(telegram.textContent, 'Написать в Telegram');
    assert.equal(telegram.href, home.querySelector('.compose-btn').href);

    // Навигация во время анимации отменяет ожидающее закрытие.
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    await waitFor(() => container.querySelector('.case.is-closing'));
    window.location.hash = '#/case/1win';
    await waitFor(() => container.querySelector('.case--ds'));
    await delay(250);
    assert.equal(window.location.hash, '#/case/1win');
    assert.ok(container.querySelector('.case--ds'));
    assert.equal(document.activeElement, container.querySelector('.case-close'));
    assert.equal(container.querySelector('.case-chat-turn'), null);

    const compare = container.querySelector('.case-compare').closest('.case-section');
    assert.equal(compare.querySelector('.case-section-label').textContent, 'Цель');
    const brands = container.querySelectorAll('.case-brands button');
    assert.equal(brands[1].getAttribute('aria-pressed'), 'true');
    assert.ok(brands[3].disabled);
    // Сравниваем один и тот же экран у разных брендов.
    const gallery = () => container.querySelector('.case-brands + .case-gallery');
    const track = gallery().querySelector('.case-gallery-track');
    Object.defineProperty(track, 'clientWidth', { value: 552 });
    track.scrollLeft = track.clientWidth;
    track.dispatchEvent(new window.Event('scroll'));
    const activeSlide = () => gallery().querySelector('[aria-current="true"]').getAttribute('aria-label');
    await waitFor(() => activeSlide() === 'Слайд 2');
    const expected = [['1-home', '1-santa'], ['2-1', '2-2'], ['3-1', '3-3']];
    for (const i of [0, 2, 1]) {
      brands[i].click();
      await waitFor(() => brands[i].getAttribute('aria-pressed') === 'true');
      assert.equal(activeSlide(), 'Слайд 2');
      assert.equal(gallery().querySelector('.case-gallery-track').scrollLeft, 552);
      assert.equal(gallery().querySelectorAll('.case-gallery-dot').length, 2);
      assert.ok(gallery().querySelector('.case-arrow--next').disabled);
      assert.ok(!gallery().querySelector('.case-arrow--prev').disabled);
      const slides = gallery().querySelectorAll('img');
      assert.equal(slides.length, 2);
      slides.forEach((slide, j) => assert.ok(slide.src.endsWith(`case-ds-code-${expected[i][j]}.webp`)));
    }
    const systemImages = container.querySelectorAll('.case-compare img, .case-media img');
    assert.equal(systemImages.length, 8);
    for (const image of systemImages) assert.equal(image.width * 1150, image.height * 1920);

    await send(roleQuestion);
    assert.deepEqual(requests.at(-1), { caseId: '1win', text: roleQuestion, asked: [] });
    const failed = await send('Сколько у вас брендов?');
    assert.equal(failed.querySelector('.case-answers li').textContent, 'Чат сейчас недоступен');
    assert.deepEqual(requests.at(-1), {
      caseId: '1win', text: 'Сколько у вас брендов?', asked: ['role'],
      context: { caseId: '1win', id: 'role', questionIndex: 0 },
    });
    const afterTimeout = await send(contactQuestion);
    assert.deepEqual(requests.at(-1), { caseId: '1win', text: contactQuestion, asked: [] });
    await waitFor(() => afterTimeout.querySelector('a'));
    container.querySelector('.case-close').click();
    await waitFor(() => !container.querySelector('.case'));
    assert.equal(document.activeElement, ds);
    cashier.click();
    await waitFor(() => container.querySelector('.case'));
    assert.equal(window.location.hash, '#/case/1win-product');
    assert.equal(document.activeElement, container.querySelector('.case-close'));
    window.history.back();
    await waitFor(() => !container.querySelector('.case'));
    assert.equal(document.activeElement, cashier);
  } finally {
    root.unmount();
  }
});
