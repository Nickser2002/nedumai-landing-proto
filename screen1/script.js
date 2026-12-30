/* ==========================================================================
   «Недумай» — Интерактив первого экрана лендинга
   ========================================================================== */

(() => {
  const header = document.getElementById('site-header');
  const syncHeader = () => {
    header?.classList.toggle('is-scrolled', window.scrollY > 8);
  };
  window.addEventListener('scroll', syncHeader, { passive: true });
  syncHeader();

  // Мягкое уведомление при переходе по пунктам шапки на превью первых 2 экранов
  const toast = document.getElementById('preview-toast');
  const toastText = document.getElementById('preview-toast-text');
  let toastTimer = 0;

  document.querySelectorAll('[data-section-preview]').forEach((link) => {
    link.addEventListener('click', () => {
      const name = link.getAttribute('data-section-preview');
      if (!toast || !toastText || !name) return;
      toastText.textContent = `Раздел «${name}»\u00a0— на\u00a0следующем этапе после утверждения первых 2 экранов`;
      toast.hidden = false;
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(() => {
        toast.hidden = true;
      }, 3200);
    });
  });

  // Блок 02: монах с котиком один раз выплывает слева при появлении блока (как в proto f7d01e7)
  const fitSection = document.getElementById('fit');
  const monkWrap = document.getElementById('fit-monk');
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (monkWrap && fitSection) {
    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      monkWrap.classList.add('is-visible');
    } else {
      const monkObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              monkWrap.classList.add('is-visible');
              monkObserver.disconnect();
            }
          });
        },
        { threshold: 0.16 }
      );
      monkObserver.observe(fitSection);
    }
  }

  // Карточки 01–05: выбор и лёгкий 3D-наклон (как в proto f7d01e7)
  document.querySelectorAll('.fit-card[role="button"]').forEach((card) => {
    const toggleCard = () => {
      const selected = card.classList.toggle('is-selected');
      card.setAttribute('aria-pressed', String(selected));
    };
    card.addEventListener('click', toggleCard);
    card.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        toggleCard();
      }
    });
    if (!prefersReducedMotion) {
      card.addEventListener('mousemove', (event) => {
        if (window.innerWidth <= 820) return;
        const rect = card.getBoundingClientRect();
        const nx = (event.clientX - rect.left) / rect.width - 0.5;
        const ny = (event.clientY - rect.top) / rect.height - 0.5;
        card.style.setProperty('--ry', `${(nx * 2.4).toFixed(2)}deg`);
        card.style.setProperty('--rx', `${(-ny * 2.4).toFixed(2)}deg`);
      });
      card.addEventListener('mouseleave', () => {
        card.style.removeProperty('--rx');
        card.style.removeProperty('--ry');
      });
    }
  });

})();


// ==========================================================================
// ИНТЕРАКТИВ ДЛЯ БЛОКОВ 3–8: НАВИГАЦИЯ, КАРУСЕЛЬ ОТЗЫВОВ, FAQ, ДОКУМЕНТЫ
// ==========================================================================
(() => {
  // Подсветка активного пункта меню при скролле
  const navLinks = Array.from(document.querySelectorAll('.nav-link[href^="#"]'));
  const navTargets = navLinks
    .map((link) => {
      const id = link.getAttribute('href')?.slice(1);
      const el = id ? document.getElementById(id) : null;
      return el ? { link, el } : null;
    })
    .filter(Boolean);

  if (navTargets.length) {
    const syncNav = () => {
      const probeY = window.scrollY + 180;
      let active = null;
      for (const item of navTargets) {
        if (item.el.offsetTop <= probeY) active = item;
      }
      for (const item of navTargets) {
        item.link.classList.toggle('is-active', item === active);
      }
    };
    window.addEventListener('scroll', syncNav, { passive: true });
    syncNav();
  }

  // Карусель отзывов (стрелки, точки, перетаскивание мышью, свайп)
  const viewport = document.getElementById('reviews-viewport');
  const track = document.getElementById('reviews-track');
  const prevBtn = document.getElementById('reviews-prev');
  const nextBtn = document.getElementById('reviews-next');
  const dotsWrap = document.getElementById('reviews-dots');

  if (viewport && track) {
    const cards = Array.from(track.querySelectorAll('.review-card'));
    let dots = [];

    const getStepWidth = () => {
      if (cards.length < 2) return 408;
      return cards[1].offsetLeft - cards[0].offsetLeft;
    };

    const getPageCount = () => {
      const step = Math.max(1, getStepWidth());
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      return Math.max(1, Math.round(maxScroll / step) + 1);
    };

    const syncSlider = () => {
      const step = Math.max(1, getStepWidth());
      const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
      const current = viewport.scrollLeft;
      if (prevBtn) prevBtn.disabled = current <= 8;
      if (nextBtn) nextBtn.disabled = current >= maxScroll - 8;
      const idx = Math.min(dots.length - 1, Math.max(0, Math.round(current / step)));
      dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
    };

    const rebuildDots = () => {
      if (!dotsWrap) return;
      const count = getPageCount();
      dotsWrap.innerHTML = '';
      dots = [];
      for (let i = 0; i < count; i += 1) {
        const dot = document.createElement('button');
        dot.type = 'button';
        dot.className = 'slider-dot';
        dot.setAttribute('aria-label', 'Слайд ' + (i + 1));
        dot.addEventListener('click', () => {
          viewport.scrollTo({ left: i * getStepWidth(), behavior: 'smooth' });
        });
        dotsWrap.appendChild(dot);
        dots.push(dot);
      }
      syncSlider();
    };

    prevBtn?.addEventListener('click', () => {
      viewport.scrollBy({ left: -getStepWidth(), behavior: 'smooth' });
    });

    nextBtn?.addEventListener('click', () => {
      viewport.scrollBy({ left: getStepWidth(), behavior: 'smooth' });
    });

    // Перетаскивание мышью на десктопе
    let isDown = false;
    let startX = 0;
    let startScroll = 0;

    viewport.addEventListener('mousedown', (e) => {
      isDown = true;
      startX = e.pageX - viewport.offsetLeft;
      startScroll = viewport.scrollLeft;
      viewport.classList.add('is-dragging');
    });

    const stopDrag = () => {
      if (!isDown) return;
      isDown = false;
      viewport.classList.remove('is-dragging');
    };

    viewport.addEventListener('mouseleave', stopDrag);
    window.addEventListener('mouseup', stopDrag);
    viewport.addEventListener('mousemove', (e) => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - viewport.offsetLeft;
      viewport.scrollLeft = startScroll - (x - startX);
    });

    viewport.addEventListener('scroll', syncSlider, { passive: true });
    window.addEventListener('resize', rebuildDots);
    rebuildDots();
  }

  // Аккордеон FAQ
  const faqItems = Array.from(document.querySelectorAll('.faq-item'));
  faqItems.forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    trigger?.addEventListener('click', () => {
      const willOpen = !item.classList.contains('is-open');
      faqItems.forEach((other) => {
        if (other !== item) {
          other.classList.remove('is-open');
          other.querySelector('.faq-trigger')?.setAttribute('aria-expanded', 'false');
        }
      });
      item.classList.toggle('is-open', willOpen);
      trigger.setAttribute('aria-expanded', String(willOpen));
    });
  });

  // Модальное окно документов в подвале
  const docModal = document.getElementById('doc-modal');
  const docTitle = document.getElementById('doc-modal-title');
  const docBody = document.getElementById('doc-modal-body');

  const DOCS = {
    privacy: {
      title: 'Политика конфиденциальности',
      paragraphs: [
        'Мы&nbsp;храним твоё имя и&nbsp;идентификатор в&nbsp;мессенджере, тексты отчётов и&nbsp;временные видео практик, чтобы ведущий мог давать личную обратную связь.',
        'Видео хранится временно (до&nbsp;14 суток с&nbsp;момента загрузки), после чего автоматически удаляется с&nbsp;сервера. Тексты отчётов хранятся, пока ты&nbsp;пользуешься приложением или пока не&nbsp;попросишь удалить данные.',
        'Добровольные взносы проходят по&nbsp;внешней ссылке&nbsp;— платёжные данные внутри приложения не&nbsp;собираются.',
      ],
    },
    personal: {
      title: 'Обработка персональных данных',
      paragraphs: [
        'Запуская мини-приложение в&nbsp;MAX или Telegram, участник даёт согласие на&nbsp;обработку базовых данных профиля мессенджера (имя, ID, аватар) исключительно для учёта личного прогресса, рейтинга и&nbsp;обратной связи от&nbsp;ведущего.',
        'По&nbsp;запросу участника профиль и&nbsp;история отчётов полностью обезличиваются или удаляются в&nbsp;соответствии с&nbsp;152-ФЗ.',
      ],
    },
    terms: {
      title: 'Соглашения участников',
      paragraphs: [
        '1. Практикуем каждый день минимум от&nbsp;5 минут в&nbsp;полной тишине&nbsp;— без музыки, подкастов и&nbsp;голоса диктора.',
        '2. После практики оставляем короткий честный отчёт о&nbsp;своём состоянии и&nbsp;по&nbsp;желанию прикрепляем таймлапс для разбора.',
        '3. Относимся бережно к&nbsp;себе и&nbsp;другим участникам в&nbsp;общем чате.',
      ],
    },
    support: {
      title: 'Добровольная поддержка проекта',
      paragraphs: [
        '«Недумай»&nbsp;— открытый проект без платных курсов и&nbsp;подписок. Он&nbsp;живёт и&nbsp;развивается за&nbsp;счёт основателя и&nbsp;добровольной поддержки участников: все взносы идут на&nbsp;серверы, разработку и&nbsp;развитие приложения.',
        'Ссылка на&nbsp;добровольный взнос доступна прямо внутри мини-приложения в&nbsp;MAX и&nbsp;Telegram.',
      ],
    },
  };

  const closeModal = () => {
    if (!docModal) return;
    docModal.classList.remove('is-open');
    docModal.setAttribute('aria-hidden', 'true');
  };

  document.querySelectorAll('[data-open-doc]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.getAttribute('data-open-doc');
      const doc = key ? DOCS[key] : null;
      if (!doc || !docTitle || !docBody) return;
      docTitle.textContent = doc.title;
      docBody.innerHTML = doc.paragraphs.map((p) => '<p>' + p + '</p>').join('');
      docModal.classList.add('is-open');
      docModal.setAttribute('aria-hidden', 'false');
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', closeModal);
  });

  docModal?.addEventListener('click', (e) => {
    if (e.target === docModal) closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
})();

(function () {
  if (new URLSearchParams(location.search).get('grid') !== '1') return;
  const overlay = document.createElement('div');
  overlay.className = 'grid-overlay';
  overlay.setAttribute('aria-hidden', 'true');
  const inner = document.createElement('div');
  inner.className = 'grid-overlay__inner';
  for (let i = 0; i < 12; i++) inner.appendChild(document.createElement('span'));
  overlay.appendChild(inner);
  document.body.appendChild(overlay);
})();
