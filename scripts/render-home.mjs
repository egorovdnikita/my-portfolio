import { readFile, writeFile } from 'node:fs/promises';

process.env.NODE_ENV = 'production';
const [{ createServer }, { createElement }, { renderToString }] = await Promise.all([
  import('vite'),
  import('react'),
  import('react-dom/server'),
]);

const server = await createServer({
  mode: 'production',
  server: { middlewareMode: true, watch: null, ws: false },
});
try {
  const { default: App } = await server.ssrLoadModule('/src/App.tsx');
  const initialDay = new Date().toISOString().slice(0, 10);
  const markup = renderToString(createElement(App, { initialDay }));
  const path = new URL('../dist/index.html', import.meta.url);
  const html = await readFile(path, 'utf8');
  const root = '<div id="root"></div>';
  if (!html.includes(root)) throw new Error('В index.html отсутствует контейнер приложения');
  await writeFile(path, html.replace(root, () => `<div id="root" data-render-day="${initialDay}">${markup}</div>`));
} finally {
  await server.close();
}
