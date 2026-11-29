(() => {
  'use strict';

  const introOverlay = document.getElementById('introOverlay');
  const introCanvas = document.getElementById('introCanvas');
  const seedStage = document.getElementById('seedStage');
  const seedBtn = document.getElementById('seedBtn');
  const skipIntroBtn = document.getElementById('skipIntroBtn');
  const replayIntroBtn = document.getElementById('replayIntroBtn');
  const posterVideo = document.getElementById('posterVideo');

  const ctx = introCanvas.getContext('2d');

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  /* =========================================================
     무한 루프 영상 끊김 없는 재생 보장
     ========================================================= */
  function ensurePosterLoopPlaying() {
    if (!posterVideo) return;
    posterVideo.muted = true;
    posterVideo.loop = true;
    const p = posterVideo.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  }

  posterVideo.addEventListener('ended', () => {
    posterVideo.currentTime = 0;
    ensurePosterLoopPlaying();
  });

  /* =========================================================
     1번 이미지(모래·목탄 수묵) 질감 입자 및 애니메이션 데이터
     ========================================================= */
  // 흙바닥 알갱이 (1번 이미지의 모래/목탄 거친 질감 재현)
  const soilGrains = Array.from({ length: 240 }, () => ({
    x: Math.random(),
    y: 0.68 + Math.random() * 0.32,
    r: 0.7 + Math.random() * 2.2,
    a: 0.12 + Math.random() * 0.28
  }));

  // 바람에 날리는 모래/안개 입자
  const windDust = Array.from({ length: 48 }, (_, i) => ({
    x: Math.random(),
    y: Math.random(),
    r: 1 + Math.random() * 2.2,
    speed: 0.15 + Math.random() * 0.25,
    phase: i * 0.8
  }));

  // 흙 튀김 입자 (씨앗이 흙바닥에 심길 때)
  const soilSplash = Array.from({ length: 18 }, (_, i) => {
    const angle = -Math.PI * (0.15 + 0.7 * (i / 17));
    return {
      vx: Math.cos(angle) * (22 + Math.random() * 44),
      vy: Math.sin(angle) * (26 + Math.random() * 48),
      r: 1.5 + Math.random() * 2.5
    };
  });

  // 화면을 전부 가리면서 스쳐 지나가는 잎사귀 커튼
  const sweepLeaves = Array.from({ length: 145 }, (_, i) => {
    const isRich = i % 3 !== 0;
    const colors = isRich
      ? ['#244d2b', '#336634', '#4d823b', '#7da649', '#b8943e']
      : ['#545046', '#706a5c', '#3c5c36'];
    return {
      offset: (i / 145) * 0.62 + (Math.random() - 0.5) * 0.08,
      y: (i / 145) * 1.12 - 0.06 + (Math.random() - 0.5) * 0.1,
      size: Math.max(44, 68 + Math.random() * 98),
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 4.5,
      vy: (Math.random() - 0.5) * 0.1,
      color: colors[i % colors.length]
    };
  });

  // 거목 주변을 덮어가는 풀잎 데이터 (중앙에서 바깥으로 퍼짐)
  const grassTufts = Array.from({ length: 170 }, () => {
    const dist = Math.random(); // 0: 나무 바로 아래, 1: 좌우 끝
    const dir = Math.random() < 0.5 ? -1 : 1;
    return {
      nx: 0.5 + dir * Math.pow(dist, 0.85) * 0.52,
      dist,
      yOffset: Math.random() * 0.24,
      h: 10 + Math.random() * 20,
      lean: (Math.random() - 0.5) * 0.5,
      phase: Math.random() * Math.PI * 2,
      shade: Math.random()
    };
  });

  let introRaf = null;
  let animState = 'waiting'; // 'waiting' | 'playing' | 'done'
  let playStartTime = 0;
  let revealedPoster = false;
  const TOTAL_PLAY_MS = 11800; // 성장과 화면 전환이 여유롭게 진행되도록 11.8초

  function getViewportSize() {
    return {
      w: document.documentElement.clientWidth || window.innerWidth,
      h: document.documentElement.clientHeight || window.innerHeight
    };
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const { w, h } = getViewportSize();
    introCanvas.width = Math.max(1, Math.floor(w * dpr));
    introCanvas.height = Math.max(1, Math.floor(h * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /* 1번 이미지 그림체의 안개 낀 하늘 + 마른 흙바닥 배경 */
  function drawDrySoilScene(w, h, timeSec, opacity) {
    if (opacity <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = opacity;

    // 상단: 1번 이미지의 뽀얀 안개/수묵 하늘
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.74);
    skyGrad.addColorStop(0, '#f3f1ec');
    skyGrad.addColorStop(0.62, '#eae6dd');
    skyGrad.addColorStop(1, '#cfc8ba');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    // 완만한 언덕 능선 (1번 이미지처럼 부드럽게 흐려진 언덕)
    const groundY = h * 0.74;
    const hillGrad = ctx.createLinearGradient(0, groundY - h * 0.08, 0, h);
    hillGrad.addColorStop(0, '#b5ada0');
    hillGrad.addColorStop(0.25, '#7c7365');
    hillGrad.addColorStop(0.65, '#4b443a');
    hillGrad.addColorStop(1, '#2f2a23');

    ctx.fillStyle = hillGrad;
    ctx.beginPath();
    ctx.moveTo(0, groundY + Math.sin(0.3) * 8);
    for (let i = 1; i <= 32; i++) {
      const nx = i / 32;
      const ny = groundY + Math.sin(nx * 4.2 + 0.5) * 10 - nx * h * 0.03;
      ctx.lineTo(nx * w, ny);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 1번 이미지의 거친 모래/목탄 흙바닥 입자 결
    soilGrains.forEach((g) => {
      ctx.fillStyle = `rgba(34, 28, 22, ${g.a})`;
      ctx.beginPath();
      ctx.arc(g.x * w, g.y * h, g.r, 0, Math.PI * 2);
      ctx.fill();
    });

    // 마른 흙바닥의 작은 갈라짐/모래 결 선
    ctx.strokeStyle = 'rgba(42, 35, 28, 0.25)';
    ctx.lineWidth = 1.1;
    for (let i = 0; i < 12; i++) {
      const sx = (i / 11) * w * 0.9 + w * 0.05;
      const sy = h * (0.76 + (i % 3) * 0.06);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 22, sy + 4);
      ctx.lineTo(sx + 38, sy - 2);
      ctx.stroke();
    }

    // 바람에 날리는 모래·안개 입자
    windDust.forEach((d) => {
      const px = ((d.x + timeSec * d.speed * 0.25) % 1) * w;
      const py = ((d.y + Math.sin(timeSec * 1.4 + d.phase) * 0.015 + 1) % 1) * h;
      ctx.fillStyle = 'rgba(92, 84, 72, 0.26)';
      ctx.beginPath();
      ctx.arc(px, py, d.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  /* 떨어지는 씨앗 그리기 */
  function drawFallingSeed(x, y, scale, rot, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.scale(scale, scale);

    ctx.fillStyle = '#4a3e31';
    ctx.beginPath();
    ctx.ellipse(0, 4, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#272018';
    ctx.beginPath();
    ctx.ellipse(0, -4, 9.5, 5, 0, Math.PI, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  /* 새싹 → 바람에 나부끼는 거목 재귀/다단 드로잉 */
  function drawTreeGrowth(cx, cy, growth, timeSec, w, h) {
    if (growth <= 0.005) return;

    const windSway = Math.sin(timeSec * 3.1) * 0.08 + Math.sin(timeSec * 5.7) * 0.03;

    // 1) 초기 새싹 단계 (growth < 0.22)
    if (growth < 0.22) {
      const sp = growth / 0.22;
      const stemH = lerp(4, h * 0.11, sp);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(windSway * 1.4);

      ctx.strokeStyle = '#5c6b3a';
      ctx.lineWidth = lerp(2.2, 4, sp);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(4, -stemH * 0.5, 0, -stemH);
      ctx.stroke();

      const leafSize = lerp(3, 14, sp);
      ctx.fillStyle = '#6c8744';
      ctx.beginPath();
      ctx.ellipse(-leafSize * 0.65, -stemH, leafSize * 0.75, leafSize * 0.4, -0.45 + windSway, 0, Math.PI * 2);
      ctx.ellipse(leafSize * 0.65, -stemH, leafSize * 0.75, leafSize * 0.4, 0.45 + windSway, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // 2) 어린 나무 → 거목 단계 (growth: 0.22 ~ 1.0)
    const t = (growth - 0.22) / 0.78;
    const maxTrunkH = h * 0.54;
    const trunkH = lerp(h * 0.11, maxTrunkH, Math.pow(t, 0.85));
    const trunkW = lerp(4.5, Math.min(w, h) * 0.068, Math.pow(t, 1.1));
    const greenMix = smoothstep(0.15, 0.85, t);

    const barkColor = `rgb(${Math.round(lerp(72, 68, greenMix))}, ${Math.round(lerp(64, 52, greenMix))}, ${Math.round(lerp(54, 34, greenMix))})`;
    const leafDark = `rgb(${Math.round(lerp(76, 26, greenMix))}, ${Math.round(lerp(74, 68, greenMix))}, ${Math.round(lerp(64, 32, greenMix))})`;
    const leafMid = `rgb(${Math.round(lerp(98, 52, greenMix))}, ${Math.round(lerp(95, 108, greenMix))}, ${Math.round(lerp(82, 44, greenMix))})`;
    const leafLight = `rgb(${Math.round(lerp(122, 128, greenMix))}, ${Math.round(lerp(118, 166, greenMix))}, ${Math.round(lerp(100, 62, greenMix))})`;

    ctx.save();
    ctx.translate(cx, cy);

    // 굵은 기둥
    ctx.strokeStyle = barkColor;
    ctx.lineWidth = trunkW;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-trunkW * 0.35 + windSway * 16, -trunkH * 0.45, windSway * 24, -trunkH * 0.82);
    ctx.stroke();

    // 가지 뻗기
    const topX = windSway * 24;
    const topY = -trunkH * 0.82;
    const branches = [
      { ang: -0.68, len: trunkH * 0.42 },
      { ang: 0.62, len: trunkH * 0.40 },
      { ang: -0.32, len: trunkH * 0.36 },
      { ang: 0.28, len: trunkH * 0.35 }
    ];

    ctx.lineWidth = Math.max(2.5, trunkW * 0.38);
    branches.forEach((b) => {
      const bx = topX + Math.sin(b.ang + windSway * 0.8) * b.len;
      const by = topY - Math.cos(b.ang + windSway * 0.8) * b.len * 0.85;
      ctx.beginPath();
      ctx.moveTo(topX, topY + trunkH * 0.14);
      ctx.lineTo(bx, by);
      ctx.stroke();
    });

    // 풍성한 거목 수관 (바람에 흔들리는 잎사귀 덩어리)
    const canopyR = trunkH * lerp(0.32, 0.56, t);
    const clusters = [
      { dx: -canopyR * 0.62, dy: topY - canopyR * 0.1, r: canopyR * 0.64, c: leafDark },
      { dx: canopyR * 0.64, dy: topY - canopyR * 0.08, r: canopyR * 0.62, c: leafDark },
      { dx: -canopyR * 0.24, dy: topY - canopyR * 0.48, r: canopyR * 0.72, c: leafMid },
      { dx: canopyR * 0.28, dy: topY - canopyR * 0.42, r: canopyR * 0.68, c: leafMid },
      { dx: 0, dy: topY - canopyR * 0.22, r: canopyR * 0.78, c: leafMid },
      { dx: -canopyR * 0.36, dy: topY - canopyR * 0.62, r: canopyR * 0.46, c: leafLight },
      { dx: canopyR * 0.18, dy: topY - canopyR * 0.56, r: canopyR * 0.42, c: leafLight }
    ];

    clusters.forEach((cl, idx) => {
      const swayX = windSway * (28 + idx * 4);
      ctx.fillStyle = cl.c;
      ctx.beginPath();
      ctx.arc(cl.dx + swayX, cl.dy, cl.r, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.restore();
  }

  /* 나무 주변 마른 흙바닥을 덮어가는 초록 풀밭과 풀잎 */
  function drawGrassCover(w, h, spread, timeSec, opacity) {
    if (spread <= 0.01 || opacity <= 0.01) return;

    const groundY = h * 0.74;
    const windSway = Math.sin(timeSec * 2.8) * 0.14;

    ctx.save();
    ctx.globalAlpha = opacity;

    // 1) 나무 아래에서 좌우로 퍼져나가는 부드러운 초록 풀밭 지면
    const radiusX = w * 0.65 * spread;
    const meadowGrad = ctx.createRadialGradient(
      w * 0.5, groundY + h * 0.06, 8,
      w * 0.5, groundY + h * 0.08, Math.max(20, radiusX)
    );
    meadowGrad.addColorStop(0, 'rgba(72, 118, 48, 0.92)');
    meadowGrad.addColorStop(0.55, 'rgba(96, 134, 52, 0.74)');
    meadowGrad.addColorStop(1, 'rgba(96, 134, 52, 0)');

    ctx.fillStyle = meadowGrad;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    for (let i = 1; i <= 32; i++) {
      const nx = i / 32;
      const ny = groundY + Math.sin(nx * 4.2 + 0.5) * 10 - nx * h * 0.03;
      ctx.lineTo(nx * w, ny);
    }
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    // 2) 바람에 살랑이는 개별 풀잎들
    grassTufts.forEach((g) => {
      const localGrow = clamp((spread - g.dist * 0.68) / 0.32, 0, 1);
      if (localGrow <= 0.02) return;

      const baseY = groundY + Math.sin(g.nx * 4.2 + 0.5) * 10 - g.nx * h * 0.03 + g.yOffset * h;
      const gx = g.nx * w;
      const bladeH = g.h * localGrow * clamp(h / 760, 0.85, 1.3);
      const sway = (windSway + Math.sin(timeSec * 3.4 + g.phase) * 0.08) * bladeH;

      const r = Math.round(lerp(56, 118, g.shade));
      const gr = Math.round(lerp(102, 158, g.shade));
      const b = Math.round(lerp(36, 56, g.shade));

      ctx.strokeStyle = `rgb(${r}, ${gr}, ${b})`;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx, baseY);
      ctx.quadraticCurveTo(gx + g.lean * 6 + sway * 0.5, baseY - bladeH * 0.55, gx + g.lean * 12 + sway, baseY - bladeH);
      ctx.stroke();
    });

    ctx.restore();
  }

  /* 잎사귀 한 장 그리기 */
  function drawLeafShape(x, y, size, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.55);
    ctx.quadraticCurveTo(size * 0.48, -size * 0.15, 0, size * 0.55);
    ctx.quadraticCurveTo(-size * 0.48, -size * 0.15, 0, -size * 0.55);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255, 245, 210, 0.22)';
    ctx.lineWidth = Math.max(1, size * 0.03);
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.lineTo(0, size * 0.44);
    ctx.stroke();
    ctx.restore();
  }

  function renderFrame(now) {
    const { w, h } = getViewportSize();
    const timeSec = now * 0.001;

    ctx.clearRect(0, 0, w, h);

    if (animState === 'waiting') {
      drawDrySoilScene(w, h, timeSec, 1);
      introRaf = requestAnimationFrame(renderFrame);
      return;
    }

    if (animState === 'playing') {
      const elapsed = now - playStartTime;
      const p = clamp(elapsed / TOTAL_PLAY_MS, 0, 1);

      // 잎사귀 커튼이 화면을 완전히 가리는 순간(p >= 0.84) 뒷 배경을 2번 영상으로 전환!
      const leafSweepT = smoothstep(0.68, 1.0, p);
      if (p >= 0.84 && !revealedPoster) {
        revealedPoster = true;
        introOverlay.classList.add('reveal-stage');
        document.body.classList.remove('intro-active');
        ensurePosterLoopPlaying();
      }

      // 잎사귀가 화면을 덮기 전까지는 1번 이미지 톤 마른 흙바닥 + 풀밭 + 씨앗 + 새싹 + 거목 표시
      const sceneOpacity = 1 - smoothstep(0.82, 0.88, p);
      if (sceneOpacity > 0.01) {
        drawDrySoilScene(w, h, timeSec, sceneOpacity);

        // 거목으로 자라며 나무 주변이 초록 풀로 덮이는 과정 (0.38 ~ 0.74)
        const grassSpread = smoothstep(0.38, 0.74, p);
        drawGrassCover(w, h, grassSpread, timeSec, sceneOpacity);

        const groundCenterX = w * 0.5;
        const groundCenterY = h * 0.74;

        // 1) 씨앗 낙하 & 심김 (0.00 ~ 0.12)
        if (p < 0.14) {
          const dropT = smoothstep(0.0, 0.10, p);
          const seedY = lerp(h * 0.48, groundCenterY + 2, dropT * dropT);
          const seedAlpha = 1 - smoothstep(0.09, 0.13, p);
          drawFallingSeed(groundCenterX, seedY, lerp(1.6, 0.75, dropT), dropT * 0.6, seedAlpha);

          // 흙먼지 튀김 (0.09 ~ 0.16)
          if (p >= 0.09) {
            const spT = (p - 0.09) / 0.07;
            ctx.save();
            ctx.globalAlpha = (1 - spT) * 0.7;
            ctx.fillStyle = '#4a4236';
            soilSplash.forEach((s) => {
              ctx.beginPath();
              ctx.arc(
                groundCenterX + s.vx * spT,
                groundCenterY + s.vy * spT + 35 * spT * spT,
                s.r,
                0,
                Math.PI * 2
              );
              ctx.fill();
            });
            ctx.restore();
          }
        }

        // 2) 새싹 → 거목 성장 (0.12 ~ 0.72 — 더 길고 여유롭게 성장)
        if (p >= 0.12) {
          const treeGrowth = smoothstep(0.12, 0.68, p);
          ctx.save();
          ctx.globalAlpha = sceneOpacity;
          drawTreeGrowth(groundCenterX, groundCenterY + 6, treeGrowth, timeSec, w, h);
          ctx.restore();
        }
      }

      // 3) 잎사귀가 날아와 화면을 전부 가리면서 스쳐 지나감 (0.68 ~ 1.00 — 조금 더 느리게 전환)
      if (leafSweepT > 0) {
        const curtainAlpha = Math.sin(clamp((p - 0.71) / 0.27, 0, 1) * Math.PI);
        if (curtainAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha = curtainAlpha * 0.88;
          ctx.fillStyle = '#244629';
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        }

        const scaleFactor = Math.max(w, h) / 720;
        sweepLeaves.forEach((lf) => {
          const xNorm = lerp(1.38 + lf.offset, -0.48 - (0.62 - lf.offset), leafSweepT);
          const yNorm = lf.y + lf.vy * leafSweepT;
          drawLeafShape(
            xNorm * w,
            yNorm * h,
            lf.size * scaleFactor,
            lf.rot + lf.spin * leafSweepT,
            lf.color
          );
        });
      }

      if (p >= 1) {
        finishIntro();
        return;
      }

      introRaf = requestAnimationFrame(renderFrame);
    }
  }

  function startSeedWaiting() {
    animState = 'waiting';
    revealedPoster = false;
    introOverlay.classList.remove('is-hidden', 'reveal-stage');
    seedStage.classList.remove('is-hidden');
    document.body.classList.add('intro-active');
    resizeCanvas();
    if (introRaf) cancelAnimationFrame(introRaf);
    introRaf = requestAnimationFrame(renderFrame);
  }

  function triggerPlantAnimation() {
    if (animState !== 'waiting') return;
    animState = 'playing';
    playStartTime = performance.now();
    seedStage.classList.add('is-hidden');
    ensurePosterLoopPlaying();
  }

  function finishIntro() {
    animState = 'done';
    if (introRaf) cancelAnimationFrame(introRaf);
    introOverlay.classList.add('is-hidden');
    document.body.classList.remove('intro-active');
    ensurePosterLoopPlaying();
  }

  seedBtn.addEventListener('click', triggerPlantAnimation);
  skipIntroBtn.addEventListener('click', finishIntro);
  replayIntroBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    startSeedWaiting();
  });

  window.addEventListener('resize', () => {
    if (animState !== 'done') resizeCanvas();
  });

  /* 초기화: 모바일 절전/동작 줄이기 설정과 무관하게 항상 인트로 씨앗 화면부터 시작 */
  startSeedWaiting();
})();
