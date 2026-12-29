/* ==========================================================================
   «Недумай» — 10 живых фонов первого экрана (WebGL1 + 2D Canvas)
   Источники и референсы:
   - 2D Simplex Noise: Ashima Arts / Ian McEwan (MIT License)
   - Interleaved Gradient Noise (дизеринг): Jorge Jimenez, 2014
   - Вариант 3 (каустика): по мотивам Dave Hoskins / Inigo Quilez water caustics
   - Вариант 4 (mesh-градиент): по мотивам Stripe Gradient / Whatamesh (Kevin Hufnagl, MIT)
   - Вариант 6 (domain warping): по мотивам Inigo Quilez domain-warped fBM
   ========================================================================== */

(() => {
  const VARIANTS = [
    {
      id: 1,
      name: 'Круги от капли',
      desc: 'Мягкие концентрические волны расходятся от точки за монахом',
      tech: 'WebGL шейдер (аналитическая волна + светотень)',
      source: 'Оригинальный шейдер',
      engine: 'webgl',
      maxDpr: 2,
      staticTime: 4.2,
    },
    {
      id: 2,
      name: 'Капли на воде',
      desc: 'Несколько спокойных капель переплетаются на поверхности воды',
      tech: 'WebGL шейдер (5 источников + интерференция нормалей)',
      source: 'Оригинальный шейдер',
      engine: 'webgl',
      maxDpr: 2,
      staticTime: 5.8,
    },
    {
      id: 3,
      name: 'Свет сквозь воду',
      desc: 'Едва заметные блики и рефракция света на воде',
      tech: 'WebGL шейдер (водная каустика)',
      source: 'По мотивам Dave Hoskins / Inigo Quilez',
      engine: 'webgl',
      maxDpr: 1.5,
      staticTime: 3.4,
    },
    {
      id: 4,
      name: 'Шёлковый градиент',
      desc: 'Плавные переливы палитры Недумай в стиле Stripe',
      tech: 'WebGL шейдер (mesh-градиент на simplex noise)',
      source: 'По мотивам Stripe Gradient / Whatamesh (MIT)',
      engine: 'webgl',
      maxDpr: 1.25,
      staticTime: 6.0,
    },
    {
      id: 5,
      name: 'Утренняя аврора',
      desc: 'Светлые полупрозрачные ленты медленно скользят по фону',
      tech: 'WebGL шейдер (многослойные световые вуали)',
      source: 'Оригинальный шейдер',
      engine: 'webgl',
      maxDpr: 1.25,
      staticTime: 4.5,
    },
    {
      id: 6,
      name: 'Тихое течение',
      desc: 'Мягкие шумовые потоки движутся как утренний туман',
      tech: 'WebGL шейдер (domain-warped simplex noise)',
      source: 'Ashima Arts (MIT) + Inigo Quilez domain warp',
      engine: 'webgl',
      maxDpr: 1.0,
      staticTime: 5.0,
    },
    {
      id: 7,
      name: 'Дышащая сетка',
      desc: 'Тонкий паттерн точек плавно пульсирует в такт волне',
      tech: '2D Canvas (векторная сетка точек в DPR до 2)',
      source: 'Оригинальная реализация',
      engine: 'canvas2d',
      maxDpr: 2,
      staticTime: 2.8,
    },
    {
      id: 8,
      name: 'Дыхание света',
      desc: 'Спокойный ритм вдоха и выдоха света вокруг монаха',
      tech: 'WebGL шейдер (радиальный свет, цикл 10 с)',
      source: 'Оригинальный шейдер',
      engine: 'webgl',
      maxDpr: 1.25,
      staticTime: 4.6,
    },
    {
      id: 9,
      name: 'Живая бумага',
      desc: 'Тонкое зерно с неспешным переливом света и тени',
      tech: 'WebGL шейдер (органическое зерно + световой сдвиг)',
      source: 'Оригинальный шейдер',
      engine: 'webgl',
      maxDpr: 1.5,
      staticTime: 3.5,
    },
    {
      id: 10,
      name: 'Сад камней',
      desc: 'Тонкие плавные изолинии напоминают узоры на песке',
      tech: 'WebGL шейдер (изолинии с аналитическим AA)',
      source: 'Оригинальный шейдер на базе Ashima simplex noise (MIT)',
      engine: 'webgl',
      maxDpr: 2,
      staticTime: 4.0,
    },
  ];

  const VERT_SRC = `
    attribute vec2 a_pos;
    void main() {
      gl_Position = vec4(a_pos, 0.0, 1.0);
    }
  `;

  const COMMON_GLSL = `
    precision highp float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_center;

    const vec3 C_BG   = vec3(0.9647, 0.9569, 0.9373); // #f6f4ef
    const vec3 C_SURF = vec3(0.9922, 0.9922, 0.9843); // #fdfdfb
    const vec3 C_SOFT = vec3(0.8941, 0.9216, 0.8941); // #e4ebe4
    const vec3 C_SAGE = vec3(0.7961, 0.8588, 0.8039); // #cbdbcd
    const vec3 C_MINT = vec3(0.7373, 0.8667, 0.7451); // #bcddbe
    const vec3 C_DEEP = vec3(0.3961, 0.4902, 0.4392); // #657d70
    const vec3 C_WARM = vec3(0.9216, 0.9020, 0.8588); // #ebe6db

    // Interleaved Gradient Noise (Jorge Jimenez, 2014) — убирает 8-битный бандинг
    float ign(vec2 p) {
      vec3 m = vec3(0.06711056, 0.00583715, 52.9829189);
      return fract(m.z * fract(dot(p, m.xy)));
    }

    vec3 applyDither(vec3 col, vec2 fc) {
      float d = (ign(fc) + ign(fc + 17.3) - 1.0) * 0.5;
      return clamp(col + d / 255.0, 0.0, 1.0);
    }

    // 2D Simplex Noise — Ashima Arts / Ian McEwan (MIT)
    vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
    vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

    float snoise(vec2 v) {
      const vec4 C = vec4(
        0.211324865405187,
        0.366025403784439,
       -0.577350269189626,
        0.024390243902439
      );
      vec2 i  = floor(v + dot(v, C.yy));
      vec2 x0 = v - i + dot(i, C.xx);
      vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
      vec4 x12 = x0.xyxy + C.xxzz;
      x12.xy -= i1;
      i = mod289(i);
      vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
      vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
      m = m * m;
      m = m * m;
      vec3 x = 2.0 * fract(p * C.www) - 1.0;
      vec3 h = abs(x) - 0.5;
      vec3 ox = floor(x + 0.5);
      vec3 a0 = x - ox;
      m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
      vec3 g;
      g.x  = a0.x * x0.x + h.x * x0.y;
      g.yz = a0.yz * x12.xz + h.yz * x12.yw;
      return 130.0 * dot(m, g);
    }

    float fbm(vec2 p) {
      float v = 0.0;
      float a = 0.5;
      mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
      for (int i = 0; i < 4; i++) {
        v += a * snoise(p);
        p = rot * p * 2.02;
        a *= 0.5;
      }
      return v;
    }
  `;

  const FRAG_SHADERS = {
    // 1. Круги от капли — концентрические мягкие волны с аналитической светотенью
    1: COMMON_GLSL + `
      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = (uv - u_center) * vec2(aspect, 1.0);
        float r = length(p);
        vec2 dir = p / max(r, 0.0005);

        float t = u_time;
        // Чёткие, но шелковистые концентрические волны от капли
        float k1 = 31.0;
        float w1 = 1.9;
        float env1 = exp(-r * 1.55) * smoothstep(0.0, 0.07, r);
        float ph1 = r * k1 - t * w1;
        float h1 = sin(ph1) * env1;
        float dh1 = (cos(ph1) * k1 - sin(ph1) * 1.55) * env1;

        // Вторая медленная гармоника для глубины
        float k2 = 17.5;
        float w2 = 1.1;
        float env2 = exp(-r * 1.15) * smoothstep(0.0, 0.10, r);
        float ph2 = r * k2 - t * w2 + 1.2;
        float h2 = sin(ph2) * env2 * 0.45;
        float dh2 = (cos(ph2) * k2 - sin(ph2) * 1.15) * env2 * 0.45;

        // Мягкий периодический импульс новой капли
        float pulseT = fract(t * 0.105);
        float pulseR = pulseT * 1.20;
        float dPulse = r - pulseR;
        float pulseEnv = exp(-dPulse * dPulse * 55.0) * sin(pulseT * 3.14159265) * (1.0 - smoothstep(0.75, 1.22, r));
        float h3 = cos(dPulse * 24.0) * pulseEnv * 0.72;
        float dh3 = (-sin(dPulse * 24.0) * 24.0 - cos(dPulse * 24.0) * dPulse * 110.0) * pulseEnv * 0.72;

        float height = h1 + h2 + h3;
        vec2 grad = dir * (dh1 + dh2 + dh3) * 0.036;

        // Освещение поверхности воды мягким верхне-левым светом
        vec2 lightDir = normalize(vec2(-0.62, 0.78));
        float shade = clamp(dot(grad, lightDir), -1.0, 1.0);

        float halo = exp(-r * r * 1.9);
        vec3 col = mix(C_BG, C_SOFT, halo * 0.50);

        // Тень на дальнем склоне гребня и светлый блик на освещённом
        col = mix(col, C_SAGE, smoothstep(0.0, 0.78, -shade) * 0.58);
        col = mix(col, C_DEEP, smoothstep(0.12, 0.95, -shade) * 0.14);
        col = mix(col, C_SURF, smoothstep(0.0, 0.75, shade) * 0.76);
        col = mix(col, C_SOFT, smoothstep(-0.5, 0.85, height) * 0.16);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 2. Капли на воде — 5 независимых капель с интерференцией и расчётом нормали
    2: COMMON_GLSL + `
      void addDrop(vec2 p, vec2 pos, float t, float period, float phase, inout float H, inout vec2 G) {
        float age = mod(t + phase, period);
        float normAge = age / period;
        float life = smoothstep(0.0, 0.06, normAge) * (1.0 - smoothstep(0.45, 0.96, normAge));
        vec2 d = p - pos;
        float r = length(d);
        vec2 dir = d / max(r, 0.0005);

        float radius = age * 0.16;
        float diff = r - radius;
        float packet = exp(-diff * diff * 46.0) * life * exp(-r * 1.1);
        float freq = 28.0;
        float ph = diff * freq;

        float h = cos(ph) * packet;
        float dh = (-sin(ph) * freq - cos(ph) * diff * 92.0) * packet;

        H += h;
        G += dir * dh * 0.032;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = uv * vec2(aspect, 1.0);
        vec2 c = u_center * vec2(aspect, 1.0);

        float H = 0.0;
        vec2 G = vec2(0.0);

        addDrop(p, c + vec2(-0.02, 0.04),  u_time, 8.2,  0.4, H, G);
        addDrop(p, c + vec2(-0.48, 0.24),  u_time, 9.6,  3.1, H, G);
        addDrop(p, c + vec2( 0.24, -0.22), u_time, 10.4, 6.2, H, G);
        addDrop(p, c + vec2(-0.78, -0.26), u_time, 11.2, 1.9, H, G);
        addDrop(p, c + vec2( 0.12, 0.30),  u_time, 8.9,  5.0, H, G);

        vec2 lightDir = normalize(vec2(-0.55, 0.83));
        float shade = clamp(dot(G, lightDir), -1.0, 1.0);

        float rCenter = length(p - c);
        vec3 col = mix(C_BG, C_SOFT, exp(-rCenter * rCenter * 1.8) * 0.42);
        col = mix(col, C_SAGE, smoothstep(0.0, 0.85, -shade) * 0.48);
        col = mix(col, C_DEEP, smoothstep(0.2, 1.0, -shade) * 0.11);
        col = mix(col, C_SURF, smoothstep(0.0, 0.8, shade) * 0.66);
        col = mix(col, C_MINT, smoothstep(0.1, 0.9, H) * 0.10);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 3. Свет сквозь воду — мягкая водная каустика и рефракция
    3: COMMON_GLSL + `
      // Органическая водная каустика: суперпозиция искривлённых волновых гребней (refraction web)
      float waveRidge(vec2 p, float t) {
        vec2 w = p + 0.35 * vec2(
          snoise(p * 0.75 + vec2(t * 0.18, -t * 0.12)),
          snoise(p * 0.75 + vec2(-t * 0.14, t * 0.16) + 5.2)
        );
        float a = sin(w.x * 2.4 + w.y * 1.1 + t * 0.55);
        float b = sin(w.x * -1.3 + w.y * 2.5 - t * 0.48);
        float c = sin(w.x * 1.7 - w.y * 1.9 + t * 0.41);
        float v = (a + b + c) / 3.0;
        // Тонкий световой гребень на пересечениях фаз (эффект фокусировки лучей)
        return pow(1.0 - abs(v), 3.4);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.6;

        float t = u_time * 0.65;
        float r1 = waveRidge(p, t);
        float r2 = waveRidge(p * 1.38 + vec2(2.1, -1.4), t * 0.8 + 1.7);
        float caust = smoothstep(0.18, 0.95, r1 * 0.62 + r2 * 0.38);

        float rM = length((uv - u_center) * vec2(aspect, 1.0));
        float focus = mix(0.45, 1.0, exp(-rM * rM * 0.70));

        vec3 col = mix(C_BG, C_SOFT, 0.46 * focus);
        col = mix(col, C_SAGE, (1.0 - caust) * 0.34 * focus);
        col = mix(col, C_SURF, caust * 0.78 * focus);
        col = mix(col, C_MINT, smoothstep(0.60, 0.98, caust) * 0.14 * focus);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 4. Шёлковый градиент — mesh-градиент в стиле Stripe в палитре Недумай
    4: COMMON_GLSL + `
      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = uv * vec2(aspect, 1.0);
        float t = u_time * 0.11;

        float n1 = snoise(p * 0.95 + vec2(t * 0.7, -t * 0.45));
        float n2 = snoise(p * 1.35 + vec2(-t * 0.55, t * 0.65) + n1 * 0.42);
        float n3 = snoise(p * 0.75 + vec2(t * 0.35, t * 0.5) - n2 * 0.35);

        float wSoft = smoothstep(-0.35, 0.65, n1 * 0.65 + (uv.x - 0.35) * 0.7);
        float wSage = smoothstep(-0.15, 0.78, n2 * 0.7 + (0.65 - uv.y) * 0.35);
        float wMint = smoothstep(0.10, 0.85, n3 * 0.8 + (uv.x - 0.45) * 0.4);
        float wWarm = smoothstep(-0.25, 0.70, -n1 * 0.6 + (0.55 - uv.x) * 0.5);

        vec3 col = C_BG;
        col = mix(col, C_SOFT, wSoft * 0.68);
        col = mix(col, C_SAGE, wSage * 0.44);
        col = mix(col, C_MINT, wMint * 0.24);
        col = mix(col, C_WARM, wWarm * 0.45);
        col = mix(col, C_SURF, smoothstep(0.35, 0.95, n1 * 0.5 - n2 * 0.5 + 0.3) * 0.42);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 5. Утренняя аврора — светлые шёлковые вуали
    5: COMMON_GLSL + `
      float ribbon(vec2 uv, float centerX, float tilt, float width, float freq, float speed, float t) {
        float wave = snoise(vec2(uv.y * freq + t * speed, centerX * 3.0 + t * 0.08)) * 0.16;
        wave += snoise(vec2(uv.y * freq * 2.1 - t * speed * 0.7, centerX * 7.0)) * 0.06;
        float x = uv.x + (uv.y - 0.5) * tilt - (centerX + wave);
        float band = exp(-(x * x) / (width * width));
        float vert = smoothstep(-0.05, 0.35, uv.y) * (1.0 - smoothstep(0.72, 1.08, uv.y));
        return band * mix(0.45, 1.0, vert);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float t = u_time * 0.42;

        float r1 = ribbon(uv, 0.74, -0.26, 0.24, 1.4, 0.14, t);
        float r2 = ribbon(uv, 0.52, -0.18, 0.28, 1.1, 0.11, t + 4.0);
        float r3 = ribbon(uv, 0.88, -0.32, 0.20, 1.7, 0.16, t + 8.5);

        vec3 col = C_BG;
        col = mix(col, C_SOFT, clamp(r2 * 0.65, 0.0, 1.0));
        col = mix(col, C_SAGE, clamp(r1 * 0.52, 0.0, 1.0));
        col = mix(col, C_MINT, clamp(r3 * 0.36 + r1 * r2 * 0.35, 0.0, 1.0));
        col = mix(col, C_SURF, smoothstep(0.55, 1.0, r1 * 0.6 + r3 * 0.4) * 0.36);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 6. Тихое течение — domain-warped simplex noise (спокойные туманные потоки)
    6: COMMON_GLSL + `
      float fbm3(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 3; i++) {
          v += a * snoise(p);
          p = rot * p * 1.95;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = uv * vec2(aspect, 1.0) * 0.78;
        float t = u_time * 0.075;

        vec2 q = vec2(
          fbm3(p + vec2(t * 0.55, -t * 0.28)),
          fbm3(p + vec2(4.2, 1.7) + vec2(-t * 0.35, t * 0.42))
        );
        float f = fbm3(p + 1.15 * q + vec2(t * 0.3, -t * 0.2));

        float flow = smoothstep(-0.62, 0.68, f);
        float mist = smoothstep(0.05, 0.85, length(q));

        // Мягкое ослабление контраста за текстом слева
        float calm = mix(0.62, 1.0, smoothstep(0.05, 0.65, uv.x));

        vec3 col = mix(C_BG, C_SOFT, flow * 0.68 * calm);
        col = mix(col, C_SAGE, smoothstep(0.38, 0.92, flow) * 0.34 * calm);
        col = mix(col, C_WARM, (1.0 - flow) * 0.28 * calm);
        col = mix(col, C_SURF, mist * 0.24 * calm);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 8. Дыхание света — спокойная пульсация ореола вокруг монаха (цикл 10 с: 5 с вдох / 5 с выдох)
    8: COMMON_GLSL + `
      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 d = (uv - u_center) * vec2(aspect, 1.0);
        float r = length(d);

        // 10-секундный цикл дыхания с естественной мягкой паузой на пиках
        float phase = u_time * (6.2831853 / 10.0);
        float raw = 0.5 - 0.5 * cos(phase);
        float breath = smoothstep(0.0, 1.0, raw);

        float innerRadius = mix(0.24, 0.38, breath);
        float outerRadius = mix(0.56, 0.86, breath);

        float core  = exp(-(r * r) / (innerRadius * innerRadius));
        float aura  = exp(-(r * r) / (outerRadius * outerRadius));
        float ringR = mix(0.32, 0.50, breath);
        float softRing = exp(-pow((r - ringR) / 0.14, 2.0)) * mix(0.25, 0.55, breath);

        vec3 col = C_BG;
        col = mix(col, C_SOFT, aura * mix(0.55, 0.88, breath));
        col = mix(col, C_MINT, softRing * 0.32);
        col = mix(col, C_SAGE, (aura - core) * 0.28);
        col = mix(col, C_SURF, core * mix(0.45, 0.78, breath));

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 9. Живая бумага — тонкое органическое зерно + медленный перелив света
    9: COMMON_GLSL + `
      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = uv * vec2(aspect, 1.0);
        float t = u_time * 0.14;

        // Медленно скользящее утреннее освещение по бумаге
        vec2 lightPos = vec2(
          u_center.x * aspect + 0.18 * sin(t * 0.9),
          u_center.y + 0.14 * cos(t * 0.7)
        );
        float dLight = length(p - lightPos);
        float wash1 = exp(-dLight * dLight * 1.45);
        float wash2 = smoothstep(-0.6, 0.8, snoise(p * 0.85 + vec2(t * 0.35, -t * 0.22)));

        vec3 col = mix(C_BG, C_WARM, (1.0 - wash2) * 0.38);
        col = mix(col, C_SOFT, wash2 * 0.62);
        col = mix(col, C_SAGE, wash1 * 0.24);
        col = mix(col, C_SURF, wash1 * 0.38);

        // Двухмасштабная тактильная фактура бумаги с едва заметным дрейфом
        vec2 gp = floor(gl_FragCoord.xy * 0.75);
        float gFine = hash21(gp + floor(t * 3.0) * 0.001) - 0.5;
        float gPaper = snoise(gl_FragCoord.xy * 0.045 + vec2(t * 0.3, -t * 0.2)) * 0.5;
        float grain = gFine * 0.032 + gPaper * 0.016;

        col = clamp(col + vec3(grain * 0.95, grain, grain * 0.92), 0.0, 1.0);
        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,

    // 10. Сад камней — плавные топографические изолинии с аналитическим AA
    10: COMMON_GLSL + `
      float field(vec2 p, float t) {
        vec2 q = p * 1.15;
        float n = snoise(q + vec2(t * 0.08, -t * 0.05));
        n += 0.42 * snoise(q * 2.05 - vec2(t * 0.06, t * 0.07));
        // Лёгкое притяжение линий вокруг позиции монаха
        float dM = length(p - u_center * vec2(u_res.x / u_res.y, 1.0));
        n += 0.38 * exp(-dM * dM * 2.4);
        return n;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / u_res;
        float aspect = u_res.x / u_res.y;
        vec2 p = uv * vec2(aspect, 1.0);
        float t = u_time;

        float eps = 1.5 / min(u_res.x, u_res.y);
        float h  = field(p, t);
        float hx = field(p + vec2(eps, 0.0), t);
        float hy = field(p + vec2(0.0, eps), t);
        float gradLen = max(length(vec2(hx - h, hy - h)) / eps, 0.0001);

        // 11 плавных уровней изолиний с точным субпиксельным сглаживанием
        float levels = 11.0;
        float v = h * levels;
        float distToLine = abs(fract(v + 0.5) - 0.5);
        float pixelWidth = gradLen * levels / min(u_res.x, u_res.y);
        float line = 1.0 - smoothstep(pixelWidth * 0.75, pixelWidth * 2.1, distToLine);

        // Мягкое ослабление линий за заголовком слева, чтобы текст дышал
        float rightBias = smoothstep(0.08, 0.62, uv.x);
        float vis = mix(0.28, 0.95, rightBias);

        vec3 col = mix(C_BG, C_SOFT, smoothstep(-0.4, 0.8, h) * 0.52);
        col = mix(col, C_DEEP, line * 0.16 * vis);

        gl_FragColor = vec4(applyDither(col, gl_FragCoord.xy), 1.0);
      }
    `,
  };

  function compileShader(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile error: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vertSrc, fragSrc) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link error: ' + log);
    }
    return {
      prog,
      aPos: gl.getAttribLocation(prog, 'a_pos'),
      uRes: gl.getUniformLocation(prog, 'u_res'),
      uTime: gl.getUniformLocation(prog, 'u_time'),
      uCenter: gl.getUniformLocation(prog, 'u_center'),
    };
  }

  class BackgroundEngine {
    constructor(container, canvas) {
      this.container = container;
      this.canvas = canvas;
      this.gl = null;
      this.ctx2d = null;
      this.programs = new Map();
      this.quadBuf = null;
      this.variant = VARIANTS[0];
      this.rafId = 0;
      this.startTime = performance.now();
      this.elapsed = 0;
      this.manualTime = null;
      this.isVisible = true;
      this.isDocHidden = document.hidden;
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.webglAvailable = false;
      this.center = { x: 0.73, y: 0.50 };

      this._initContexts();
      this._bindLifecycle();
    }

    _initContexts() {
      // Два отдельных canvas не нужны, но WebGL и 2D нельзя получить на одном canvas,
      // поэтому для варианта 7 (Canvas 2D) создаём отдельный canvas рядом.
      this.canvas2d = document.createElement('canvas');
      this.canvas2d.className = 'hero-bg__canvas';
      this.canvas2d.style.display = 'none';
      this.container.appendChild(this.canvas2d);
      this.ctx2d = this.canvas2d.getContext('2d', { alpha: false });

      try {
        const gl = this.canvas.getContext('webgl', {
          alpha: false,
          antialias: false,
          depth: false,
          stencil: false,
          powerPreference: 'low-power',
          preserveDrawingBuffer: false,
        });
        if (gl) {
          this.gl = gl;
          this.webglAvailable = true;
          this.quadBuf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 3, -1, -1, 3]),
            gl.STATIC_DRAW
          );
        }
      } catch (_err) {
        this.webglAvailable = false;
      }
    }

    _bindLifecycle() {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      const onMotionChange = (e) => {
        this.reducedMotion = e.matches;
        this._syncLoop();
      };
      if (mql.addEventListener) mql.addEventListener('change', onMotionChange);

      document.addEventListener('visibilitychange', () => {
        this.isDocHidden = document.hidden;
        if (!this.isDocHidden) {
          this.startTime = performance.now() - this.elapsed * 1000;
        }
        this._syncLoop();
      });

      const hero = document.querySelector('.hero');
      if (hero && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver(
          (entries) => {
            this.isVisible = entries.some((e) => e.isIntersecting);
            if (this.isVisible) {
              this.startTime = performance.now() - this.elapsed * 1000;
            }
            this._syncLoop();
          },
          { threshold: 0.01 }
        );
        io.observe(hero);
      }

      window.addEventListener('resize', () => {
        this.resize();
        this.renderOnce(this._currentTime());
      });
    }

    _updateMonkCenter() {
      const monk = document.getElementById('hero-monk');
      const w = window.innerWidth || 1440;
      const h = window.innerHeight || 900;
      if (monk) {
        const rect = monk.getBoundingClientRect();
        if (rect.width > 10 && rect.height > 10) {
          const cx = (rect.left + rect.width * 0.5) / w;
          const cyTop = (rect.top + rect.height * 0.48) / h;
          this.center = {
            x: Math.max(0.15, Math.min(0.88, cx)),
            y: Math.max(0.12, Math.min(0.88, 1.0 - cyTop)),
          };
          return;
        }
      }
      this.center = w <= 820 ? { x: 0.50, y: 0.24 } : { x: 0.73, y: 0.50 };
    }

    resize() {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, this.variant.maxDpr || 2);
      const pw = Math.round(w * dpr);
      const ph = Math.round(h * dpr);

      if (this.variant.engine === 'canvas2d') {
        if (this.canvas2d.width !== pw || this.canvas2d.height !== ph) {
          this.canvas2d.width = pw;
          this.canvas2d.height = ph;
        }
        this.dpr2d = dpr;
      } else if (this.gl) {
        if (this.canvas.width !== pw || this.canvas.height !== ph) {
          this.canvas.width = pw;
          this.canvas.height = ph;
        }
        this.gl.viewport(0, 0, pw, ph);
      }
      this._updateMonkCenter();
    }

    setVariant(id) {
      const found = VARIANTS.find((v) => v.id === Number(id)) || VARIANTS[0];
      this.variant = found;

      const use2d = found.engine === 'canvas2d';
      if (use2d) {
        this.canvas.style.display = 'none';
        this.canvas2d.style.display = 'block';
      } else if (this.webglAvailable) {
        this.canvas2d.style.display = 'none';
        this.canvas.style.display = 'block';
      } else {
        // Фолбэк без WebGL: статичный CSS-градиент в .hero-bg
        this.canvas.style.display = 'none';
        this.canvas2d.style.display = 'none';
      }

      this.resize();
      this.renderOnce(this._currentTime());
      this._syncLoop();
      return found;
    }

    setTime(seconds) {
      if (typeof seconds === 'number' && Number.isFinite(seconds)) {
        this.manualTime = seconds;
        this._stopLoop();
        this.renderOnce(seconds);
      } else {
        this.manualTime = null;
        this.startTime = performance.now() - this.elapsed * 1000;
        this._syncLoop();
      }
    }

    _currentTime() {
      if (this.manualTime !== null) return this.manualTime;
      if (this.reducedMotion) return this.variant.staticTime;
      return (performance.now() - this.startTime) * 0.001;
    }

    _getProgram(id) {
      if (!this.gl) return null;
      if (this.programs.has(id)) return this.programs.get(id);
      const frag = FRAG_SHADERS[id];
      if (!frag) return null;
      const p = createProgram(this.gl, VERT_SRC, frag);
      this.programs.set(id, p);
      return p;
    }

    _render2dDots(t) {
      const ctx = this.ctx2d;
      if (!ctx) return;
      const dpr = this.dpr2d || 1;
      const w = this.canvas2d.width / dpr;
      const h = this.canvas2d.height / dpr;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Базовый светлый фон + мягкий радиальный ореол за монахом
      ctx.fillStyle = '#f6f4ef';
      ctx.fillRect(0, 0, w, h);

      const cx = this.center.x * w;
      const cy = (1.0 - this.center.y) * h;
      const maxR = Math.hypot(w, h) * 0.65;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, maxR);
      grad.addColorStop(0, 'rgba(228, 235, 228, 0.72)');
      grad.addColorStop(0.55, 'rgba(237, 241, 236, 0.28)');
      grad.addColorStop(1, 'rgba(246, 244, 239, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Сетка дышащих точек с шагом 32px
      const step = 32;
      const cols = Math.ceil(w / step) + 1;
      const rows = Math.ceil(h / step) + 1;
      const offsetX = (w - (cols - 1) * step) * 0.5;
      const offsetY = (h - (rows - 1) * step) * 0.5;
      const twoPi = Math.PI * 2;

      for (let row = 0; row < rows; row++) {
        const y = offsetY + row * step;
        for (let col = 0; col < cols; col++) {
          const x = offsetX + col * step;
          const dx = x - cx;
          const dy = y - cy;
          const dist = Math.hypot(dx, dy);

          // Плавная волна дыхания от монаха + лёгкий диагональный дрейф
          const wave = 0.5 + 0.5 * Math.sin(dist * 0.011 - t * 0.85 + (x + y) * 0.0022);
          const breath = 0.5 + 0.5 * Math.sin(t * (twoPi / 8.0));
          const focus = Math.exp(-(dist * dist) / (maxR * maxR * 0.48));
          const leftSoft = Math.min(1, Math.max(0.28, (x / w - 0.05) / 0.55));

          const radius = 0.95 + (wave * 0.85 + breath * 0.35) * (0.45 + 0.75 * focus);
          const alpha = (0.08 + wave * 0.14 + focus * 0.14) * leftSoft;

          ctx.fillStyle = 'rgba(101, 125, 112, ' + alpha.toFixed(3) + ')';
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, twoPi);
          ctx.fill();
        }
      }

      ctx.restore();
    }

    renderOnce(t) {
      this.elapsed = t;
      if (this.variant.engine === 'canvas2d') {
        this._render2dDots(t);
        return;
      }
      if (!this.gl || !this.webglAvailable) return;

      const progInfo = this._getProgram(this.variant.id);
      if (!progInfo) return;
      const gl = this.gl;

      gl.useProgram(progInfo.prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
      gl.enableVertexAttribArray(progInfo.aPos);
      gl.vertexAttribPointer(progInfo.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(progInfo.uRes, this.canvas.width, this.canvas.height);
      gl.uniform1f(progInfo.uTime, t);
      gl.uniform2f(progInfo.uCenter, this.center.x, this.center.y);

      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    _stopLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = 0;
      }
    }

    _syncLoop() {
      const shouldRun =
        this.manualTime === null &&
        !this.reducedMotion &&
        this.isVisible &&
        !this.isDocHidden &&
        (this.variant.engine === 'canvas2d' || this.webglAvailable);

      if (!shouldRun) {
        this._stopLoop();
        this.renderOnce(this._currentTime());
        return;
      }

      if (!this.rafId) {
        const tick = (now) => {
          this.rafId = 0;
          if (this.manualTime !== null || this.reducedMotion || this.isDocHidden || !this.isVisible) {
            return;
          }
          const t = (now - this.startTime) * 0.001;
          this.renderOnce(t);
          this.rafId = requestAnimationFrame(tick);
        };
        this.rafId = requestAnimationFrame(tick);
      }
    }
  }

  window.NedumayBackgrounds = {
    VARIANTS,
    BackgroundEngine,
  };
})();
