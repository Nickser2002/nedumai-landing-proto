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
      toastText.textContent = `Раздел «${name}» — на следующем этапе после утверждения первых 2 экранов`;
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

  // Живой фон первого экрана: ?bg=1 меш-градиент, ?bg=2 лучи света, ?bg=3 круги на воде. По умолчанию 3.
  const heroBg = document.getElementById('hero-bg');
  if (heroBg) {
    const requested = new URLSearchParams(window.location.search).get('bg');
    const variant = ['1', '2', '3'].includes(requested) ? requested : '3';
    const layers = {
      '1': '<span class="bg-blob bg-blob--a"></span><span class="bg-blob bg-blob--b"></span><span class="bg-blob bg-blob--c"></span><span class="bg-grain"></span>',
      '2': '<span class="bg-rays"></span><span class="bg-rays bg-rays--soft"></span>',
      '3': '<span class="bg-rings"></span><span class="bg-rings bg-rings--b"></span>',
    };
    heroBg.classList.add('hero-bg--' + variant);
    heroBg.innerHTML = layers[variant];
    document.documentElement.dataset.bg = variant;
  }
})();
