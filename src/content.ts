// Весь контент главной в одном месте. Тексты и ссылки меняются здесь.

import { BEHANCE } from './cases';

const asset = (name: string) => `${import.meta.env.BASE_URL}assets/${name}`;

export const profile = {
  name: 'Nikita',
  telegramUrl: 'https://t.me/egorov_d_nikita',
};

export const icons = {
  chevronRight: asset('ic-chevron-right.svg'),
  close: asset('ic-close.svg'),
  send: asset('chat-send.svg'),
  external: asset('ic-external.svg'),
};

export const jobs = [
  { company: '1win', period: '2025 - сейчас', logo: asset('job-1win.png') },
  { company: 'Ростелеком', period: '2023 - 2025', logo: asset('job-rostelecom.png') },
  { company: 'Смарт Юнит', period: '2022 - 2023', logo: asset('job-smartunit.png') },
];

export const tools = [
  { name: 'Paper', icon: asset('tool-paper.png') },
  { name: 'Codex', icon: asset('avatar-codex.png') },
  { name: 'Claude', icon: asset('avatar-claude.png') },
  { name: 'Orca', icon: asset('tool-orca.png') },
];

/**
 * Карточка-превью в чате: квадратная картинка, внизу плашка с подписью (домен).
 * Кейс открывается на сайте; у внешних ссылок рядом с подписью значок «открыть в новой вкладке».
 */
export type Preview = {
  /** Название проекта — для подписи картинки (alt) */
  title: string;
  /** Подпись на плашке, как в макете */
  label: string;
  image: string;
  /** Карточка под основной: повёрнута на 2° и полупрозрачна, как в макете */
  back: string;
  open: { caseId: string } | { url: string };
};

export const previews = {
  cashier: { title: 'Касса казино', label: 'igaming.com', image: asset('chat-cashier-v5.webp'), back: asset('chat-cashier-back.webp'), open: { caseId: '1win-product' } },
  ds: { title: 'Дизайн-система', label: 'whitelabel.com', image: asset('chat-ds-v5.webp'), back: asset('chat-ds-back.webp'), open: { caseId: '1win' } },
} satisfies Record<string, Preview>;

export const links = {
  basis: { label: 'Базис', url: BEHANCE.basis, icon: asset('chat-basis.svg') },
  lyceum: { label: 'Лицей', url: BEHANCE.lyceum, icon: asset('chat-lyceum.svg') },
  wink: { label: 'Wink Музыка', url: 'https://wink.ru', icon: asset('chat-wink.svg') },
  github: { label: 'GitHub', url: 'https://github.com/egorovdnikita', icon: asset('chat-github.svg') },
  workspace: { label: 'Workspace.ru', url: 'https://workspace.ru/', icon: asset('chat-workspace.svg') },
};
