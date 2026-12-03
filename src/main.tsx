import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
// Inter со своего сайта, без Google Fonts: только нужные начертания и алфавиты
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/cyrillic-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/cyrillic-600.css';
import './styles.css';
import './chat.css';

const root = document.getElementById('root')!;
const initialDay = root.dataset.renderDay ?? new Date().toISOString().slice(0, 10);
const app = (
  <StrictMode>
    <App initialDay={initialDay} />
  </StrictMode>
);

if (root.dataset.renderDay) hydrateRoot(root, app);
else createRoot(root).render(app);
