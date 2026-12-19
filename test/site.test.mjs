import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createServer } from 'vite';

test('Календарь показывает вклады GitHub, включая создание репозитория', async (t) => {
  const server = await createServer({ optimizeDeps: { noDiscovery: true }, server: { middlewareMode: true, watch: null, ws: false } });
  t.after(() => server.close());
  const { contributionLabel } = await server.ssrLoadModule('/src/contrib.ts');
  assert.deepEqual([0, 1, 2, 5, 11, 14, 22, 31].map(contributionLabel), [
    'Нет вкладов', '1 вклад', '2 вклада', '5 вкладов', '11 вкладов', '14 вкладов', '22 вклада', '31 вклад',
  ]);
});

test('Предпросмотр Vite использует разрешённый для чата адрес', async () => {
  const { resolveConfig } = await import('vite');
  const { preview } = await resolveConfig({}, 'serve', 'production');
  const config = await readFile(new URL('../chat/wrangler.toml', import.meta.url), 'utf8');
  const allowed = config.match(/^ALLOWED_ORIGINS\s*=\s*"([^"]+)"/m)[1].split(',');
  assert.ok(allowed.includes(`http://${preview.host}:${preview.port}`));
  assert.equal(preview.strictPort, true);
});
