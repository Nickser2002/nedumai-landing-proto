/* ==========================================================================
   «Недумай» — живой фон первого экрана «Круги на воде».
   Шейдер перенесён 1-в-1 с витрины bg/ (вариант №1, коммит c32fe8a):
   аналитическая волна + светотень, дизеринг IGN против полос.
   Добавлено: затухание амплитуды колец в зоне текста (контраст на 390),
   пауза вне экрана и в скрытой вкладке, статичный кадр при prefers-reduced-motion,
   CSS-фолбэк без WebGL.
   ========================================================================== */
(() => {
  // Один модуль на все подложки с «Кругами на воде»: первый экран и общая
  // подложка финального баннера с подвалом. Каждый контейнер живёт сам по себе.
  const instances = {};
  function initWaterCircles(container, options) {
  const opts = options || {};

  const STATIC_TIME = 4.2;
  const MAX_DPR = 2;

  const VERT_SRC = 'attribute vec2 a_pos;void main(){gl_Position=vec4(a_pos,0.0,1.0);}';

  const FRAG_SRC = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_center;
    uniform float u_n;          // число центров: 1 на первом экране, 3 на подложке финала
    uniform vec2 u_c1;
    uniform vec2 u_c2;
    uniform vec4 u_s1;          // масштаб, прозрачность, фаза, скорость
    uniform vec4 u_s2;
    uniform vec4 u_text;   // зона текста: x0, y0, x1, y1 в долях холста, y сверху
    uniform vec4 u_text2;  // вторая зона текста (подвал), по умолчанию вне холста
    uniform vec2 u_fade;   // мягкость перехода по x и y
    uniform float u_textMin; // остаточная амплитуда колец под текстом

    const vec3 C_BG   = vec3(0.9647, 0.9569, 0.9373); // #f6f4ef
    const vec3 C_SURF = vec3(0.9922, 0.9922, 0.9843); // #fdfdfb
    const vec3 C_SOFT = vec3(0.8941, 0.9216, 0.8941); // #e4ebe4
    const vec3 C_SAGE = vec3(0.7961, 0.8588, 0.8039); // #cbdbcd
    const vec3 C_DEEP = vec3(0.3961, 0.4902, 0.4392); // #657d70

    float ign(vec2 p) {
      vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(m.z * fract(dot(p, m.xy)));
    }
    vec3 applyDither(vec3 col, vec2 fc) {
      float d = (ign(fc) + ign(fc + 17.3) - 1.0) * 0.5;
      return clamp(col + d / 255.0, 0.0, 1.0);
    }

    void wave(vec2 uv, vec2 center, float aspect, float t, float scale, out float height, out vec2 grad, out float r, out vec2 dir) {
      vec2 p = (uv - center) * vec2(aspect, 1.0) / max(scale, 0.05);
      r = length(p);
      dir = p / max(r, 0.0005);
      float k1 = 31.0;
      float w1 = 1.9;
      float env1 = exp(-r * 1.55) * smoothstep(0.0, 0.07, r);
      float ph1 = r * k1 - t * w1;
      float h1 = sin(ph1) * env1;
      float dh1 = (cos(ph1) * k1 - sin(ph1) * 1.55) * env1;

      float k2 = 17.5;
      float w2 = 1.1;
      float env2 = exp(-r * 1.15) * smoothstep(0.0, 0.10, r);
      float ph2 = r * k2 - t * w2 + 1.2;
      float h2 = sin(ph2) * env2 * 0.45;
      float dh2 = (cos(ph2) * k2 - sin(ph2) * 1.15) * env2 * 0.45;

      float pulseT = fract(t * 0.105);
      float pulseR = pulseT * 1.20;
      float dPulse = r - pulseR;
      float pulseEnv = exp(-dPulse * dPulse * 55.0) * sin(pulseT * 3.14159265) * (1.0 - smoothstep(0.75, 1.22, r));
      float h3 = cos(dPulse * 24.0) * pulseEnv * 0.72;
      float dh3 = (-sin(dPulse * 24.0) * 24.0 - cos(dPulse * 24.0) * dPulse * 110.0) * pulseEnv * 0.72;

      height = h1 + h2 + h3;
      grad = dir * (dh1 + dh2 + dh3) * 0.036;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      float aspect = u_res.x / u_res.y;
      float height;
      vec2 grad;
      float r;
      vec2 dir;
      wave(uv, u_center, aspect, u_time, 1.0, height, grad, r, dir);
      float halo = exp(-r * r * 1.9);
      if (u_n > 1.5) {
        float hB; vec2 gB; float rB; vec2 dB;
        wave(uv, u_c1, aspect, u_time * u_s1.w + u_s1.z, u_s1.x, hB, gB, rB, dB);
        height += hB * u_s1.y;
        grad += gB * u_s1.y;
        halo = max(halo, exp(-rB * rB * 1.9) * u_s1.y);
      }
      if (u_n > 2.5) {
        float hC; vec2 gC; float rC; vec2 dC;
        wave(uv, u_c2, aspect, u_time * u_s2.w + u_s2.z, u_s2.x, hC, gC, rC, dC);
        height += hC * u_s2.y;
        grad += gC * u_s2.y;
        halo = max(halo, exp(-rC * rC * 1.9) * u_s2.y);
      }

      // Затухание колец под текстовым блоком: мягкий прямоугольник с плавным краем
      vec2 q = vec2(uv.x, 1.0 - uv.y);
      float inX = smoothstep(u_text.x - u_fade.x, u_text.x + u_fade.x, q.x) * (1.0 - smoothstep(u_text.z - u_fade.x, u_text.z + u_fade.x, q.x));
      float inY = smoothstep(u_text.y - u_fade.y, u_text.y + u_fade.y, q.y) * (1.0 - smoothstep(u_text.w - u_fade.y, u_text.w + u_fade.y, q.y));
      float inX2 = smoothstep(u_text2.x - u_fade.x, u_text2.x + u_fade.x, q.x) * (1.0 - smoothstep(u_text2.z - u_fade.x, u_text2.z + u_fade.x, q.x));
      float inY2 = smoothstep(u_text2.y - u_fade.y, u_text2.y + u_fade.y, q.y) * (1.0 - smoothstep(u_text2.w - u_fade.y, u_text2.w + u_fade.y, q.y));
      float amp = mix(1.0, u_textMin, max(inX * inY, inX2 * inY2));
      height *= amp;
      grad *= amp;

      vec2 lightDir = normalize(vec2(-0.62, 0.78));
      float shade = clamp(dot(grad, lightDir), -1.0, 1.0);

      vec3 col = mix(C_BG, C_SOFT, halo * 0.50);

      col = mix(col, C_SAGE, smoothstep(0.0, 0.78, -shade) * 0.58);
      col = mix(col, C_DEEP, smoothstep(0.12, 0.95, -shade) * 0.14);
      col = mix(col, C_SURF, smoothstep(0.0, 0.75, shade) * 0.76);
      col = mix(col, C_SOFT, smoothstep(-0.5, 0.85, height) * 0.16);

      gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
    }
  `;

  const canvas = document.createElement('canvas');
  canvas.className = 'hero-bg__canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let gl = null;
  try {
    gl = canvas.getContext('webgl', {
      alpha: false, antialias: false, depth: false, stencil: false,
      powerPreference: 'low-power', preserveDrawingBuffer: false,
    });
  } catch (_e) { gl = null; }

  const state = {
    webgl: Boolean(gl), reducedMotion: false, visible: true, hidden: document.hidden,
    rafId: 0, startTime: performance.now(), elapsed: 0, manualTime: null,
    center: [0.73, 0.5], text: [-2, -2, -1, -1], text2: [-2, -2, -1, -1], fade: [0.08, 0.06], textMin: 1,
  };

  if (!gl) {
    container.classList.add('hero-bg--fallback');
    if ((opts.name || container.id) === 'hero') document.documentElement.dataset.heroBg = 'fallback';
    instances[opts.name || container.id] = { status: () => ({ webgl: false, fallback: true }) };
    return;
  }

  function compile(type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader');
    return sh;
  }

  let prog;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT_SRC));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG_SRC));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('link');
  } catch (_e) {
    container.classList.add('hero-bg--fallback');
    if ((opts.name || container.id) === 'hero') document.documentElement.dataset.heroBg = 'fallback';
    instances[opts.name || container.id] = { status: () => ({ webgl: false, fallback: true }) };
    return;
  }

  container.appendChild(canvas);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(prog, 'a_pos');
  const U = {};
  ['u_res', 'u_time', 'u_center', 'u_text', 'u_text2', 'u_fade', 'u_textMin', 'u_n', 'u_c1', 'u_c2', 'u_s1', 'u_s2'].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });

  const motionMql = window.matchMedia('(prefers-reduced-motion: reduce)');
  state.reducedMotion = motionMql.matches;

  function updateClosingGeometry() {
    const box = container.getBoundingClientRect();
    const W = Math.max(1, box.width);
    const H = Math.max(1, box.height);
    state.center = [0.5, 0.5];
    const zones = [];
    ['.footer-brand .brand, .footer-desc, .footer-copy', '.footer-col'].forEach((sel) => {
      const els = sel.split(',').map((q) => document.querySelector('#footer ' + q.trim())).filter(Boolean);
      if (!els.length) return;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      els.forEach((e) => {
        const b = e.getBoundingClientRect();
        x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top);
        x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
      });
      const padX = 24, padY = 16;
      zones.push([(x0 - padX - box.left) / W, (y0 - padY - box.top) / H, (x1 + padX - box.left) / W, (y1 + padY - box.top) / H]);
    });
    state.text = zones[0] || [-2, -2, -1, -1];
    state.text2 = zones[1] || [-2, -2, -1, -1];
    state.fade = [0.06, 0.05];
    state.textMin = 0.18;
  }

  function updateGeometry() {
    if (opts.mode === 'closing') { updateClosingGeometry(); return; }
    const box = container.getBoundingClientRect();
    const W = Math.max(1, box.width);
    const H = Math.max(1, box.height);
    const monk = document.querySelector('.hero-monk');
    let cx = W <= 820 ? 0.5 : 0.73;
    let cyTop = W <= 820 ? 0.76 : 0.5;
    if (monk) {
      const m = monk.getBoundingClientRect();
      if (m.width > 10 && m.height > 10) {
        cx = (m.left + m.width * 0.5 - box.left) / W;
        cyTop = (m.top + m.height * 0.48 - box.top) / H;
      }
    }
    state.center = [Math.max(0.05, Math.min(0.95, cx)), Math.max(0.05, Math.min(0.95, 1 - cyTop))];

    // Зона текста: от верха лида до низа сноски, по ширине текстовой колонки
    const els = ['.hero-lead', '.hero-lead--second', '.hero-cta-group', '.hero-footnote']
      .map((s) => document.querySelector(s)).filter(Boolean);
    if (els.length) {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      els.forEach((e) => {
        const b = e.getBoundingClientRect();
        x0 = Math.min(x0, b.left); y0 = Math.min(y0, b.top);
        x1 = Math.max(x1, b.right); y1 = Math.max(y1, b.bottom);
      });
      const padX = 24, padY = 16;
      state.text = [(x0 - padX - box.left) / W, (y0 - padY - box.top) / H, (x1 + padX - box.left) / W, (y1 + padY - box.top) / H];
    }
    const mobile = W <= 820;
    state.fade = mobile ? [0.10, 0.05] : [0.07, 0.08];
    state.textMin = mobile ? 0.22 : 1.0;
    const tune = window.__heroBgTune;
    if (tune) {
      if (typeof tune.textMin === 'number') state.textMin = tune.textMin;
      if (tune.fade) state.fade = tune.fade;
    }
  }

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    const box = container.getBoundingClientRect();
    const pw = Math.max(1, Math.round(box.width * dpr));
    const ph = Math.max(1, Math.round(box.height * dpr));
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    gl.viewport(0, 0, pw, ph);
    updateGeometry();
  }

  function currentTime() {
    if (state.manualTime !== null) return state.manualTime;
    if (state.reducedMotion) return STATIC_TIME;
    return (performance.now() - state.startTime) * 0.001;
  }

  function renderOnce(t) {
    state.elapsed = t;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(aPos);
    gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform2f(U.u_res, canvas.width, canvas.height);
    gl.uniform1f(U.u_time, t);
    gl.uniform2f(U.u_center, state.center[0], state.center[1]);
    gl.uniform4f(U.u_text, state.text[0], state.text[1], state.text[2], state.text[3]);
    gl.uniform4f(U.u_text2, state.text2[0], state.text2[1], state.text2[2], state.text2[3]);
    gl.uniform2f(U.u_fade, state.fade[0], state.fade[1]);
    gl.uniform1f(U.u_textMin, state.textMin);
    const extra = opts.centers || [];
    gl.uniform1f(U.u_n, 1 + extra.length);
    const e1 = extra[0] || { x: 0, y: 0, scale: 1, opacity: 0, phase: 0, speed: 1 };
    const e2 = extra[1] || { x: 0, y: 0, scale: 1, opacity: 0, phase: 0, speed: 1 };
    gl.uniform2f(U.u_c1, e1.x, e1.y);
    gl.uniform2f(U.u_c2, e2.x, e2.y);
    gl.uniform4f(U.u_s1, e1.scale, e1.opacity, e1.phase, e1.speed);
    gl.uniform4f(U.u_s2, e2.scale, e2.opacity, e2.phase, e2.speed);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!container.classList.contains('is-ready')) container.classList.add('is-ready');
  }

  function stopLoop() {
    if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = 0; }
  }

  function syncLoop() {
    const run = state.manualTime === null && !state.reducedMotion && state.visible && !state.hidden;
    if (!run) { stopLoop(); renderOnce(currentTime()); return; }
    if (!state.rafId) {
      const tick = (now) => {
        state.rafId = 0;
        if (state.manualTime !== null || state.reducedMotion || state.hidden || !state.visible) return;
        renderOnce((now - state.startTime) * 0.001);
        state.rafId = requestAnimationFrame(tick);
      };
      state.rafId = requestAnimationFrame(tick);
    }
  }

  if (motionMql.addEventListener) {
    motionMql.addEventListener('change', (e) => { state.reducedMotion = e.matches; syncLoop(); });
  }
  document.addEventListener('visibilitychange', () => {
    state.hidden = document.hidden;
    if (!state.hidden) state.startTime = performance.now() - state.elapsed * 1000;
    syncLoop();
  });
  const hero = opts.observe || container.closest('.hero') || container;
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      state.visible = entries.some((e) => e.isIntersecting);
      if (state.visible) state.startTime = performance.now() - state.elapsed * 1000;
      syncLoop();
    }, { threshold: 0.01 }).observe(hero);
  }
  let resizeTimer = 0;
  const onResize = () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { resize(); renderOnce(currentTime()); }, 60);
  };
  window.addEventListener('resize', onResize);
  if ('ResizeObserver' in window) new ResizeObserver(onResize).observe(container);
  const monkImg = document.querySelector('.hero-monk');
  if (monkImg && !monkImg.complete) monkImg.addEventListener('load', () => { resize(); renderOnce(currentTime()); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { resize(); renderOnce(currentTime()); });
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    stopLoop();
    container.classList.remove('is-ready');
    container.classList.add('hero-bg--fallback');
  });

  resize();
  syncLoop();
  if ((opts.name || container.id) === 'hero') document.documentElement.dataset.heroBg = 'webgl';

  instances[opts.name || container.id] = {
    setTime: (s) => {
      if (typeof s === 'number' && Number.isFinite(s)) { state.manualTime = s; stopLoop(); renderOnce(s); }
      else { state.manualTime = null; state.startTime = performance.now() - state.elapsed * 1000; syncLoop(); }
    },
    refresh: () => { resize(); renderOnce(currentTime()); },
    canvas,
    status: () => ({
      webgl: true, fallback: false, reducedMotion: state.reducedMotion, running: Boolean(state.rafId),
      visible: state.visible, hidden: state.hidden, elapsed: state.elapsed,
      dpr: canvas.width / Math.max(1, container.getBoundingClientRect().width),
      canvas: [canvas.width, canvas.height], center: state.center, text: state.text, textMin: state.textMin,
    }),
  };
}

  // Подложка финального баннера и подвала: центр кругов посередине подложки,
  // кольца мягко гаснут в двух зонах текста подвала, чтобы контраст был не ниже 4,5:1.
  function boot() {
    const heroBg = document.getElementById('hero-bg');
    if (heroBg) initWaterCircles(heroBg, { name: 'hero' });
    const closingBg = document.getElementById('closing-bg');
    if (closingBg) initWaterCircles(closingBg, {
      name: 'closing', mode: 'closing', observe: closingBg.parentElement,
      centers: [
        { x: 0.64, y: 0.22, scale: 0.62, opacity: 0.8, phase: 2.4, speed: 0.72 },
        { x: 0.88, y: 0.70, scale: 1.25, opacity: 0.62, phase: 5.1, speed: 1.28 },
      ],
    });
  }
  window.__waterCircles = instances;
  window.__heroBg = { status: () => instances.hero && instances.hero.status(), setTime: (t) => instances.hero && instances.hero.setTime && instances.hero.setTime(t), refresh: () => instances.hero && instances.hero.refresh && instances.hero.refresh() };
  boot();
})();
