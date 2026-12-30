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
  "privacy": {
    "title": "Политика конфиденциальности проекта «Недумай»",
    "html": "<p>Черновик. Редакция от <mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark>.</p>\n<h2>1. Кто отвечает за данные</h2>\n<p>Эта политика объясняет, какие данные собирает проект «Недумай», зачем они нужны и что ты можешь с ними сделать.</p>\n<p>Оператор персональных данных: <mark class=\"doc-placeholder\">[нужно от Алексея: ФИО или ИП]</mark>, ИНН <mark class=\"doc-placeholder\">[нужно от Алексея: ИНН]</mark>.<br />\nАдрес оператора: <mark class=\"doc-placeholder\">[нужно от Алексея: адрес для обращений]</mark>.<br />\nПочта для запросов: <mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark>.</p>\n<p>Политика распространяется на лендинг проекта и на мини-приложение «Недумай» в MAX и Telegram. Автор и ведущий практики — Алексей Зорин.</p>\n<h2>2. Какие данные мы обрабатываем</h2>\n<p><strong>На лендинге.</strong> Лендинг ничего о тебе не собирает: на нём нет форм, счётчиков аналитики и cookies. Когда ты нажимаешь кнопку, ты переходишь в MAX или Telegram, и дальше действуют правила этих сервисов.</p>\n<p><strong>В мини-приложении.</strong> Когда ты открываешь «Недумай» в MAX или Telegram, приложение получает от мессенджера данные профиля:</p>\n<ul>\n<li>имя и фамилию, как они указаны в мессенджере;</li>\n<li>идентификатор в мессенджере;</li>\n<li>имя пользователя (username), если оно есть;</li>\n<li>ссылку на аватар;</li>\n<li>язык интерфейса.</li>\n</ul>\n<p>Пока ты участвуешь в практике, приложение сохраняет:</p>\n<ul>\n<li>какой поток ты проходишь и с какого дня;</li>\n<li>отметки о выполненных практиках, их длительность и дату;</li>\n<li>тексты твоих отчётов о практике;</li>\n<li>видео практики (таймлапс), если ты его прикрепил;</li>\n<li>ответы ведущего на твои отчёты;</li>\n<li>твои согласия: на условия участия, на обработку персональных данных и на публикацию отчёта в чате потока, с датой и версией документа.</li>\n</ul>\n<p>Приложение также хранит служебные данные: часовой пояс, сессию входа (в базе лежит только её хеш) и журнал действий ведущего.</p>\n<p>Приложение не запрашивает номер телефона, адрес и платёжные данные.</p>\n<h2>3. Зачем нужны данные</h2>\n<ul>\n<li>чтобы вести твой прогресс в практике и показывать его тебе;</li>\n<li>чтобы ведущий мог посмотреть отчёт и дать личную обратную связь;</li>\n<li>чтобы присылать тебе ответы ведущего в приложении и в личке от бота;</li>\n<li>чтобы опубликовать твой отчёт в чате потока, но только если ты дал на это согласие и ведущий решил им поделиться;</li>\n</ul>\n<h2>4. На каком основании</h2>\n<ul>\n<li>твоё согласие на обработку персональных данных, которое ты даёшь при старте в мини-приложении;</li>\n<li>выполнение условий участия в практике, которые ты принимаешь там же.</li>\n</ul>\n<h2>5. Сколько хранятся данные</h2>\n<ul>\n<li><strong>Видео практики</strong> хранится до 14 суток с момента загрузки, потом автоматически удаляется с сервера.</li>\n<li><strong>Тексты отчётов</strong> хранятся, пока ты пользуешься приложением или пока ты не попросишь удалить данные.</li>\n<li><strong>Остальные данные профиля и прогресса</strong> хранятся, пока ты пользуешься приложением или пока ты не попросишь удалить данные.</li>\n<li><strong>Записи о согласиях</strong> хранятся, пока нужно подтверждать, что согласие было дано: <mark class=\"doc-placeholder\">[нужно от Алексея: срок хранения записей о согласиях после удаления данных]</mark>.</li>\n</ul>\n<p>Если ты просишь удалить данные, профиль обезличивается: имя и данные мессенджера стираются, и связать оставшиеся записи с тобой уже нельзя.</p>\n<h2>6. Кому передаются данные</h2>\n<ul>\n<li><strong>MAX и Telegram.</strong> Через них работает мини-приложение, и через бота приходят ответы ведущего. Если твой отчёт публикуется в чате потока, его видят участники этого чата.</li>\n<li><strong>Хостинг.</strong> Данные приложения хранятся на сервере: <mark class=\"doc-placeholder\">[нужно от Алексея: где расположен сервер, страна и хостинг]</mark>.</li>\n<li><strong>Сервис автоматизации n8n.</strong> Приложение отправляет туда события: участник записался в поток, практика выполнена, ведущий ответил на отчёт. В этих событиях есть имя, идентификатор в мессенджере и сведения о прогрессе. Кто управляет этим сервисом и где он расположен: <mark class=\"doc-placeholder\">[нужно от Алексея: кто получает события в n8n и где расположен этот сервис]</mark>.</li>\n<li><strong>Лендинг</strong> размещён на GitHub Pages (GitHub, Inc.). Лендинг не передаёт туда данные посетителей, потому что сам их не собирает.</li>\n<li><strong>Взносы.</strong> Добровольные взносы проходят по внешней ссылке на страницу сбора в Т-Банке. Платёжные данные внутри приложения и на лендинге не собираются.</li>\n</ul>\n<p>Передача данных по требованию закона возможна только государственным органам в случаях, которые предусмотрены законом.</p>\n<p>Трансграничная передача: <mark class=\"doc-placeholder\">[нужно от Алексея: подтвердить, хранятся ли данные за пределами России]</mark>.</p>\n<h2>7. Твои права</h2>\n<p>Ты можешь:</p>\n<ul>\n<li>узнать, какие твои данные мы храним;</li>\n<li>попросить исправить неточные данные;</li>\n<li>попросить удалить данные или обезличить профиль;</li>\n<li>отозвать согласие на обработку данных;</li>\n<li>отозвать согласие на публикацию отчёта в чате потока.</li>\n</ul>\n<h2>8. Как отправить запрос</h2>\n<p>Напиши на почту <mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark> или ведущему через ссылку «Написать по вопросам проекта» в подвале лендинга. Укажи, что именно ты хочешь узнать или изменить. Чтобы мы поняли, что запрос от тебя, мы можем попросить подтвердить его из того аккаунта MAX или Telegram, с которого ты пользуешься приложением.</p>\n<p>Срок ответа: <mark class=\"doc-placeholder\">[нужно от Алексея: срок ответа на запросы, если отличается от 10 рабочих дней по 152-ФЗ]</mark>.</p>\n<h2>9. Cookies и аналитика</h2>\n<p>На лендинге нет cookies, счётчиков посещаемости и систем аналитики. Лендинг не сохраняет данные в браузере. Мини-приложение использует техническую сессию входа, без которой оно не работает.</p>\n<p>Если на лендинге появятся аналитика или cookies, мы обновим этот раздел.</p>\n<h2>10. Изменения политики</h2>\n<p>Мы можем обновить политику. Новая редакция публикуется на этой странице, дата редакции указана в начале.</p>\n<hr />\n<h2>Заглушки: нужно от Алексея</h2>\n<ul>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: ФИО или ИП]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: ИНН]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: адрес для обращений]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: где расположен сервер, страна и хостинг]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: кто получает события в n8n и где расположен этот сервис]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: подтвердить, хранятся ли данные за пределами России]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: срок хранения записей о согласиях после удаления данных]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: срок ответа на запросы, если отличается от 10 рабочих дней по 152-ФЗ]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark></li>\n</ul>"
  },
  "personal": {
    "title": "Согласие на обработку персональных данных",
    "html": "<p>Черновик. Редакция от <mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark>.</p>\n<p>Я даю согласие оператору персональных данных <mark class=\"doc-placeholder\">[нужно от Алексея: ФИО или ИП]</mark>, ИНН <mark class=\"doc-placeholder\">[нужно от Алексея: ИНН]</mark>, адрес: <mark class=\"doc-placeholder\">[нужно от Алексея: адрес для обращений]</mark> (далее — Оператор), на обработку моих персональных данных на условиях ниже.</p>\n<h2>1. Какие данные</h2>\n<ul>\n<li>имя и фамилия из моего профиля в MAX или Telegram;</li>\n<li>мой идентификатор в мессенджере, имя пользователя (username), ссылка на аватар и язык интерфейса;</li>\n<li>сведения о моём участии: поток, выполненные практики, их длительность и даты;</li>\n<li>тексты моих отчётов о практике;</li>\n<li>видео практики (таймлапс), если я его прикрепил;</li>\n<li>ответы ведущего на мои отчёты;</li>\n<li>сведения о моих согласиях.</li>\n</ul>\n<h2>2. Зачем</h2>\n<ul>\n<li>чтобы вести мой прогресс в практике «Недумай» и показывать его мне;</li>\n<li>чтобы ведущий мог посмотреть мои отчёты и дать личную обратную связь;</li>\n<li>чтобы присылать мне ответы ведущего в приложении и в личке от бота.</li>\n</ul>\n<p>Публикация моего отчёта в чате потока этим согласием не покрывается: для неё я даю отдельное согласие в приложении.</p>\n<h2>3. Что можно делать с данными</h2>\n<p>Собирать, записывать, хранить, уточнять, использовать, передавать тем, кто указан в пункте 4, обезличивать, блокировать и удалять. Обработка может быть автоматической и без автоматизации.</p>\n<h2>4. Кому данные могут передаваться</h2>\n<ul>\n<li>MAX и Telegram, через которые работает мини-приложение и приходят сообщения бота;</li>\n<li>хостингу, на котором работает сервер приложения: <mark class=\"doc-placeholder\">[нужно от Алексея: где расположен сервер, страна и хостинг]</mark>;</li>\n<li>сервису автоматизации n8n, куда приложение отправляет события об участии и практике вместе с именем и идентификатором в мессенджере: <mark class=\"doc-placeholder\">[нужно от Алексея: кто получает события в n8n и где расположен этот сервис]</mark>.</li>\n</ul>\n<h2>5. Сколько действует согласие</h2>\n<p>Согласие действует, пока я пользуюсь приложением, или до тех пор, пока я его не отзову. Видео практики в любом случае удаляется не позже чем через 14 суток после загрузки.</p>\n<h2>6. Как отозвать согласие</h2>\n<p>Я могу отозвать согласие, написав на почту <mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark> или ведущему через ссылку «Написать по вопросам проекта» в подвале лендинга. После отзыва Оператор прекращает обработку и удаляет мои данные или обезличивает профиль, кроме случаев, когда закон разрешает хранить данные дальше.</p>\n<h2>7. Как даётся согласие</h2>\n<p>Согласие даётся в мини-приложении «Недумай» при старте, отдельной отметкой о согласии на обработку персональных данных. Приложение сохраняет дату согласия и версию этого документа.</p>\n<hr />\n<h2>Заглушки: нужно от Алексея</h2>\n<ul>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: ФИО или ИП]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: ИНН]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: адрес для обращений]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: где расположен сервер, страна и хостинг]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: кто получает события в n8n и где расположен этот сервис]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark></li>\n</ul>"
  },
  "terms": {
    "title": "Соглашение участника проекта «Недумай»",
    "html": "<p>Черновик. Редакция от <mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark>.</p>\n<p>«Недумай» — благотворительный проект без платных курсов. Он живёт и развивается за счёт основателя и добровольной поддержки участников: все взносы идут на серверы, разработку и развитие приложения. Автор и ведущий практики — Алексей Зорин.</p>\n<h2>1. О практике</h2>\n<p>Спокойный ум тренируется регулярно, как мышца в спортзале: эффект приходит не за один вечер, а через ежедневную практику.</p>\n<p>Один день — одна практика. Практика занимает от 15 минут в день. Каждый день открывается одно короткое задание.</p>\n<h2>2. Участие бесплатное</h2>\n<p>Участие бесплатное — ты ничего не платишь, пока продолжаешь практиковать.</p>\n<h2>3. Пропуски</h2>\n<p>Первый пропуск — ничего страшного. Второй пропуск — напоминание о добровольном взносе от 500 ₽ на развитие проекта (по желанию, доступ не блокируется).</p>\n<p>При пропуске дня принято делать добровольный взнос от 500 ₽ на развитие проекта — это мягкий якорь для твоей собственной дисциплины.</p>\n<p>Если забыл отметить практику вовремя, день можно закрыть через кнопку «Практиковал, забыл отметить».</p>\n<p>Добровольные взносы проходят по внешней ссылке — платёжные данные внутри приложения не собираются.</p>\n<h2>4. Отчёты</h2>\n<p>После таймера коротко напиши, как прошла практика. Если ничего особенного не заметил — так честно и напиши. Пока отчёт не отправлен, день не считается закрытым. С 8-го дня комментарий можно не писать: достаточно завершить практику.</p>\n<p>В первую неделю к отчёту прикрепляется видео практики, снятое в режиме «Таймлапс». Видео хранится временно (до 14 суток с момента загрузки), после чего автоматически удаляется с сервера.</p>\n<h2>5. Общение</h2>\n<p>В общем чате общаемся бережно и по делу. Твой отчёт попадёт в чат, только если ты дал согласие и ведущий сам решил им поделиться. Личные ответы Алексея приходят прямо в приложение и в личку от бота.</p>\n<h2>6. Персональные данные</h2>\n<p>Как мы обращаемся с данными, описано в Политике конфиденциальности. Согласие на обработку персональных данных даётся отдельно при старте в мини-приложении.</p>\n<h2>7. Как связаться</h2>\n<p>По вопросам проекта: ссылка «Написать по вопросам проекта» в подвале лендинга или почта <mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark>.</p>\n<hr />\n<h2>Заглушки: нужно от Алексея</h2>\n<ul>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: почта для запросов]</mark></li>\n<li><mark class=\"doc-placeholder\">[нужно от Алексея: дата редакции]</mark></li>\n</ul>"
  }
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
      docBody.innerHTML = doc.html;
      docModal.classList.add('is-open');
      docBody.scrollTop = 0;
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
