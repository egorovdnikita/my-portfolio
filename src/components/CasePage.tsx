import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { type CaseMedia, type CaseSection, type CaseStudy } from '../cases';
import { icons } from '../content';
import { Icon } from './Cards';
import { CaseChat } from './CaseChat';
import '../case.css';

export { findCase } from '../cases';

type Props = {
  study: CaseStudy;
  closing: boolean;
  onClose: () => void;
};

function cycleFocus(event: KeyboardEvent<HTMLElement>) {
  if (event.key !== 'Tab') return;
  const controls = event.currentTarget.querySelectorAll<HTMLElement>(
    'button:enabled, input:enabled, a[href], [tabindex="0"]',
  );
  const first = controls[0];
  const last = controls[controls.length - 1];
  if (event.target === (event.shiftKey ? first : last)) {
    event.preventDefault();
    (event.shiftKey ? last : first).focus();
  }
}

/**
 * Панель кейса справа от переписки (на узком экране — поверх неё).
 * При прокрутке крупный заголовок уходит вверх, а в закреплённой шапке плавно появляется его короткая версия —
 * как имя в профиле Telegram.
 */
export function CasePage({ study, closing, onClose }: Props) {
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const [dock, setDock] = useState<HTMLDivElement | null>(null);
  const [modal, setModal] = useState(false);

  // Когда панель перекрывает главную, скрытые ссылки должны уйти из порядка Tab.
  useLayoutEffect(() => {
    const home = document.querySelector<HTMLElement>('.chat-surface');
    const preview = home?.querySelector<HTMLAnchorElement>(`a[href="#/case/${study.id}"]`);
    const narrow = window.matchMedia('(max-width: 1099px)');
    const sync = () => {
      setModal(narrow.matches);
      home?.toggleAttribute('inert', narrow.matches);
      if (narrow.matches && !panelRef.current?.contains(document.activeElement)) {
        closeRef.current?.focus({ preventScroll: true });
      }
    };
    closeRef.current?.focus({ preventScroll: true });
    sync();
    narrow.addEventListener('change', sync);
    return () => {
      narrow.removeEventListener('change', sync);
      home?.removeAttribute('inert');
      preview?.focus({ preventScroll: true });
    };
  }, [study.id]);

  // Новый кейс — с начала
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [study.id]);

  // Прогресс сворачивания заголовка: 0 — крупный заголовок виден целиком, 1 — он ушёл под шапку
  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    const title = titleRef.current;
    const bar = barRef.current;
    if (!scroller || !title || !bar) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const barBottom = bar.offsetHeight;
      const top = title.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      // плавно: на протяжении высоты заголовка и ещё 64px прокрутки
      const p = Math.max(0, Math.min(1, (barBottom + 32 - top) / (title.offsetHeight + 64)));
      scroller.style.setProperty('--collapse', p.toFixed(3));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    scroller.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      scroller.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [study.id]);

  return (
    <>
    <button type="button" className={`case-backdrop${closing ? ' is-closing' : ''}`} tabIndex={-1} aria-label="Закрыть кейс" onClick={onClose} />
    <aside
      ref={panelRef}
      className={`case${study.id === '1win' ? ' case--ds' : ''}${closing ? ' is-closing' : ''}`}
      role="dialog"
      aria-modal={modal}
      aria-label={study.title}
      onKeyDown={modal ? cycleFocus : undefined}
    >
      <div className="case-card">
        <div ref={scrollRef} className="case-scroll">
          <div ref={barRef} className="case-bar">
            <span className="case-bar-title" aria-hidden>
              {study.title}
            </span>
            <button ref={closeRef} type="button" className="case-close" aria-label="Закрыть кейс" onClick={onClose}>
              <Icon src={icons.close} size={32} className="icon--strong" />
            </button>
          </div>

          <article key={study.id} className="case-article">
            <div className="case-cover">
              <img src={study.cover.src} alt={study.cover.alt} width={128} height={128} />
            </div>

            <section className="case-group case-intro">
              <header className="case-heading">
                <h1 ref={titleRef} className="case-title">
                  {study.title}
                </h1>
                <p className="case-lead">{study.lead}</p>
              </header>
              <div className="case-meta">
                {study.meta.map((m) => (
                  <div key={m.label} className="case-meta-item">
                    <span className="case-label">{m.label}</span>
                    <span className="case-value">{m.value}</span>
                  </div>
                ))}
              </div>
              {study.sections.map((s) => (
                <Section key={s.label} section={s} />
              ))}
              <CaseChat key={study.id} caseId={study.id} dock={dock} />
            </section>
          </article>
        </div>
      </div>
      <div ref={setDock} className="case-dock" />
    </aside>
    </>
  );
}

/** Секция-переписка: подпись по центру, вопрос справа, картинки и ответы слева, как в макете */
function Section({ section }: { section: CaseSection }) {
  const media = section.media?.map((m, i) => <Media key={i} item={m} />);
  const answers = (
    <ul className="case-answers">
      {section.answers.map((answer) => typeof answer === 'string' ? (
        <li key={answer}>{answer}</li>
      ) : (
        <li key={answer.strong}><strong>{answer.strong}</strong>{answer.rest}</li>
      ))}
    </ul>
  );
  return (
    <div className="case-section">
      <span className="case-section-label">{section.label}</span>
      <h2 className="case-question">{section.question}</h2>
      {media ? (
        <div className="case-content">
          {media}
          {answers}
        </div>
      ) : (
        answers
      )}
    </div>
  );
}

function Media({ item }: { item: CaseMedia }) {
  if (item.media === 'compare') return <Compare item={item} />;
  if (item.media === 'brands') return <BrandGallery item={item} />;
  if (item.media === 'gallery') return <Gallery {...item} />;
  return (
    <div className="case-media">
      <img src={item.src} alt={item.alt} width={item.width} height={item.height} loading="lazy" decoding="async" draggable={false} />
    </div>
  );
}

function BrandGallery({ item }: { item: Extract<CaseMedia, { media: 'brands' }> }) {
  const [selected, setSelected] = useState(item.initial);
  const group = item.groups[selected];
  return (
    <>
      <div className="case-brands" role="group" aria-label="Бренд">
        {item.groups.map(({ label }, i) => (
          <button key={label} type="button" aria-pressed={i === selected} onClick={() => setSelected(i)}>
            {label}
          </button>
        ))}
        <button type="button" disabled>Soon</button>
      </div>
      <Gallery slides={group.slides} width={item.width} height={item.height} />
    </>
  );
}

/**
 * Сравнение: две картинки со скруглением 24 у каждой половины и щелью 2px между ними, как в макете.
 * Скруглённый изгиб едет вместе с разделителем; тянется мышью, пальцем и стрелками
 */
function Compare({ item }: { item: Extract<CaseMedia, { media: 'compare' }> }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState(50);

  const moveTo = (clientX: number) => {
    const box = boxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    setPos(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    moveTo(e.clientX);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) moveTo(e.clientX);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    if (e.key === 'ArrowLeft') setPos((p) => Math.max(0, p - step));
    else if (e.key === 'ArrowRight') setPos((p) => Math.min(100, p + step));
    else return;
    e.preventDefault();
  };

  return (
    <div
      ref={boxRef}
      className="case-compare"
      style={{ ['--pos' as string]: `${pos}%` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
    >
      <img className="case-compare-img case-compare-after" src={item.after} alt={item.alt} width={item.width} height={item.height} loading="lazy" decoding="async" draggable={false} />
      <img className="case-compare-img case-compare-before" src={item.before} alt="" width={item.width} height={item.height} loading="lazy" decoding="async" draggable={false} />
      <span
        className="case-compare-handle"
        role="slider"
        tabIndex={0}
        aria-label="Разделитель сравнения"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pos)}
        onKeyDown={onKeyDown}
      >
        {/* Bolt «Hamburger Menu», повёрнутая на 90°, как в макете */}
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
          <rect x="6.25" y="3.25" width="1.5" height="17.5" rx="0.75" />
          <rect x="11.25" y="3.25" width="1.5" height="17.5" rx="0.75" />
          <rect x="16.25" y="3.25" width="1.5" height="17.5" rx="0.75" />
        </svg>
      </span>
    </div>
  );
}

type GalleryProps = Omit<Extract<CaseMedia, { media: 'gallery' }>, 'media'>;

function Gallery({ background, slides, width, height }: GalleryProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const goTo = (i: number) => {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.scrollTo({ left: i * track.clientWidth, behavior: reduced ? 'instant' : 'smooth' });
  };

  const onScroll = () => {
    const track = trackRef.current;
    if (!track?.clientWidth) return;
    const index = Math.round(track.scrollLeft / track.clientWidth);
    setActive(Math.max(0, Math.min(slides.length - 1, index)));
  };

  return (
    <div className="case-gallery" role="group" aria-roledescription="галерея" aria-label={slides[active].alt}>
      <div
        ref={trackRef}
        className="case-media case-gallery-track"
        style={background ? { backgroundImage: `url(${background})` } : undefined}
        onScroll={onScroll}
      >
        {/* У всех брендов одинаковый порядок экранов. Меняем источник, сохраняя позицию прокрутки. */}
        {slides.map((slide, i) => (
          <img key={i} src={slide.src} alt={slide.alt} width={width} height={height} loading="lazy" decoding="async" draggable={false} />
        ))}
      </div>
      <button type="button" className="case-arrow case-arrow--prev" aria-label="Предыдущий слайд" disabled={active === 0} onClick={() => goTo(active - 1)} />
      <button type="button" className="case-arrow case-arrow--next" aria-label="Следующий слайд" disabled={active === slides.length - 1} onClick={() => goTo(active + 1)} />
      <div className="case-gallery-dots">
        {slides.map((_, i) => (
          <button
            key={i}
            type="button"
            className={`case-gallery-dot${i === active ? ' is-active' : ''}`}
            aria-label={`Слайд ${i + 1}`}
            aria-current={i === active}
            onClick={() => goTo(i)}
          />
        ))}
      </div>
    </div>
  );
}
