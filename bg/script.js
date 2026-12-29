/* ==========================================================================
   «Недумай» — витрина живых фонов первого экрана
   ========================================================================== */

(() => {
  const { VARIANTS, BackgroundEngine } = window.NedumayBackgrounds;

  const header = document.getElementById('site-header');
  const syncHeader = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  window.addEventListener('scroll', syncHeader, { passive: true });
  syncHeader();

  const heroBg = document.getElementById('hero-bg');
  const canvas = document.getElementById('hero-bg-canvas');
  const engine = new BackgroundEngine(heroBg, canvas);

  const dock = document.getElementById('bg-dock');
  const buttonsWrap = document.getElementById('bg-dock-buttons');
  const titleEl = document.getElementById('bg-dock-title');
  const descEl = document.getElementById('bg-dock-desc');
  const mobileToggle = document.getElementById('bg-dock-toggle');
  const mobileNum = document.getElementById('bg-dock-mobile-num');
  const mobileTitle = document.getElementById('bg-dock-mobile-title');
  const mobileAction = document.getElementById('bg-dock-mobile-action');

  const params = new URLSearchParams(window.location.search);
  if (params.get('ui') === '0' && dock) {
    dock.classList.add('is-hidden');
  }

  const buttons = [];
  VARIANTS.forEach((v) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bg-dock__btn';
    btn.textContent = String(v.id);
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-label', 'Фон ' + v.id + ': ' + v.name);
    btn.setAttribute('aria-selected', 'false');
    btn.addEventListener('click', () => {
      selectVariant(v.id, true);
      if (window.innerWidth <= 820 && dock) {
        dock.classList.remove('is-open');
        mobileToggle?.setAttribute('aria-expanded', 'false');
        if (mobileAction) mobileAction.textContent = 'Фоны';
      }
    });
    buttonsWrap?.appendChild(btn);
    buttons.push({ id: v.id, el: btn });
  });

  if (mobileToggle && dock) {
    mobileToggle.addEventListener('click', () => {
      const open = dock.classList.toggle('is-open');
      mobileToggle.setAttribute('aria-expanded', String(open));
      if (mobileAction) mobileAction.textContent = open ? 'Скрыть' : 'Фоны';
    });
  }

  function selectVariant(id, updateUrl) {
    const v = engine.setVariant(id);

    buttons.forEach((b) => {
      const active = b.id === v.id;
      b.el.classList.toggle('is-active', active);
      b.el.setAttribute('aria-selected', String(active));
    });

    if (titleEl) titleEl.textContent = v.name;
    if (descEl) descEl.textContent = v.desc;
    if (mobileNum) mobileNum.textContent = v.id + ' / ' + VARIANTS.length;
    if (mobileTitle) mobileTitle.textContent = v.name;

    if (updateUrl) {
      const url = new URL(window.location.href);
      url.searchParams.set('bg', String(v.id));
      window.history.replaceState({}, '', url.toString());
    }
  }

  const initialBg = Number(params.get('bg')) || 1;
  selectVariant(initialBg, false);

  const initialT = params.get('t');
  if (initialT !== null && initialT !== '') {
    const parsed = Number(initialT);
    if (Number.isFinite(parsed)) {
      engine.setTime(parsed);
    }
  }

  // Пересчёт центра монаха после загрузки изображения
  const monkImg = document.getElementById('hero-monk');
  if (monkImg && !monkImg.complete) {
    monkImg.addEventListener('load', () => {
      engine.resize();
      engine.renderOnce(engine._currentTime());
    });
  }

  // Публичный API для покадровой съёмки и QA
  window.__bgShowcase = {
    variants: VARIANTS,
    select: (id) => selectVariant(id, true),
    setTime: (seconds) => engine.setTime(seconds),
    status: () => ({
      variant: engine.variant.id,
      engine: engine.variant.engine,
      webglAvailable: engine.webglAvailable,
      reducedMotion: engine.reducedMotion,
      running: Boolean(engine.rafId),
      elapsed: engine.elapsed,
    }),
  };
})();
