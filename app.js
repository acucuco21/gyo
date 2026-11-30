(() => {
  'use strict';

  const introOverlay = document.getElementById('introOverlay');
  const introVideo = document.getElementById('introVideo');
  const seedStage = document.getElementById('seedStage');
  const seedBtn = document.getElementById('seedBtn');
  const skipIntroBtn = document.getElementById('skipIntroBtn');
  const replayIntroBtn = document.getElementById('replayIntroBtn');
  const whiteFlashOverlay = document.getElementById('whiteFlashOverlay');
  const posterVideoIntro = document.getElementById('posterVideoIntro');
  const posterVideoLoop = document.getElementById('posterVideoLoop');

  let state = 'waiting'; // 'waiting' | 'playing' | 'flashing' | 'done'
  let riseTimer = null;
  let flashTimer = null;
  let fadeOutTimer = null;
  let fallbackTimer = null;
  let posterSwitchedToLoop = false;

  function clearAllTimers() {
    if (riseTimer) clearTimeout(riseTimer);
    if (flashTimer) clearTimeout(flashTimer);
    if (fadeOutTimer) clearTimeout(fadeOutTimer);
    if (fallbackTimer) clearTimeout(fallbackTimer);
    riseTimer = flashTimer = fadeOutTimer = fallbackTimer = null;
  }

  function playMutedVideo(videoEl) {
    if (!videoEl) return;
    videoEl.muted = true;
    const p = videoEl.play();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  }

  function startPosterSequence() {
    posterSwitchedToLoop = false;
    posterVideoIntro.classList.remove('is-done');
    posterVideoIntro.currentTime = 0;
    posterVideoLoop.currentTime = 0;
    posterVideoLoop.loop = true;

    playMutedVideo(posterVideoIntro);
    // 루프 영상도 미리 준비해 두었다가 write-on 종료 시 즉시 전환
    posterVideoLoop.load();
  }

  function switchToLoopPoster() {
    if (posterSwitchedToLoop) return;
    posterSwitchedToLoop = true;
    playMutedVideo(posterVideoLoop);
    posterVideoIntro.classList.add('is-done');
  }

  posterVideoIntro.addEventListener('ended', switchToLoopPoster);
  posterVideoLoop.addEventListener('ended', () => {
    posterVideoLoop.currentTime = 0;
    playMutedVideo(posterVideoLoop);
  });

  /* 1. 초기 진입: 2번 배경만 보이다가 잠시 후 아래에서 1번 도토리 씨앗이 올라옴 */
  function startSeedWaiting() {
    clearAllTimers();
    state = 'waiting';

    introOverlay.classList.remove('is-hidden');
    document.body.classList.add('intro-active');

    seedStage.classList.remove('is-hidden', 'is-risen');
    introVideo.classList.remove('is-playing');
    introVideo.pause();
    introVideo.currentTime = 0;

    posterVideoIntro.pause();
    posterVideoLoop.pause();

    whiteFlashOverlay.classList.remove('is-bright', 'is-fading');

    // 잠시 후(0.65초) 아래에서 1번 이미지가 올라오며 둥실둥실 떠있는 효과 시작
    riseTimer = setTimeout(() => {
      if (state === 'waiting') {
        seedStage.classList.add('is-risen');
      }
    }, 650);
  }

  /* 2. 씨앗 클릭 → 3번 영상(intro-transition.mp4) 천천히 재생 */
  function triggerSeedClick() {
    if (state !== 'waiting') return;
    state = 'playing';
    clearAllTimers();

    seedStage.classList.add('is-hidden');
    introVideo.currentTime = 0;
    introVideo.playbackRate = 0.65; // 천천히 재생
    introVideo.classList.add('is-playing');

    const playPromise = introVideo.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        startWhiteFlashTransition();
      });
    }

    // 4번 영상 미리 버퍼링
    posterVideoIntro.load();

    // 안전장치: 3번 영상 이벤트 누락 시에도 5.5초 이내 전환 보장
    fallbackTimer = setTimeout(() => {
      if (state === 'playing') {
        startWhiteFlashTransition();
      }
    }, 5500);
  }

  /* 3번 영상 재생 중 후반부(흰 빛 구간)에 도달하면 흰 빛 오버레이로 전환 시작 */
  introVideo.addEventListener('timeupdate', () => {
    if (state !== 'playing') return;
    if (introVideo.duration && introVideo.currentTime >= introVideo.duration * 0.72) {
      startWhiteFlashTransition();
    }
  });

  introVideo.addEventListener('ended', () => {
    if (state === 'playing') {
      startWhiteFlashTransition();
    }
  });

  /* 3. 흰 빛이 화면을 덮으면 → 4번 영상 재생 시작 → 빛이 점점 옅어짐 → 이후 5번 루프 영상 무한 반복 */
  function startWhiteFlashTransition() {
    if (state === 'flashing' || state === 'done') return;
    state = 'flashing';
    clearAllTimers();

    whiteFlashOverlay.classList.remove('is-fading');
    whiteFlashOverlay.classList.add('is-bright');

    // 흰 빛이 화면을 완전히 덮은 순간(880ms 후) 뒤편을 4번 영상으로 전환하고 빛을 서서히 거둠
    flashTimer = setTimeout(() => {
      introVideo.pause();
      introOverlay.classList.add('is-hidden');
      document.body.classList.remove('intro-active');

      startPosterSequence();

      whiteFlashOverlay.classList.remove('is-bright');
      whiteFlashOverlay.classList.add('is-fading');

      fadeOutTimer = setTimeout(() => {
        whiteFlashOverlay.classList.remove('is-fading');
        state = 'done';
      }, 1550);
    }, 880);
  }

  /* 건너뛰기: 즉시 루프 포스터 영상으로 이동 */
  function finishIntroImmediately() {
    clearAllTimers();
    state = 'done';
    introVideo.pause();
    introOverlay.classList.add('is-hidden');
    whiteFlashOverlay.classList.remove('is-bright', 'is-fading');
    document.body.classList.remove('intro-active');
    switchToLoopPoster();
  }

  seedBtn.addEventListener('click', triggerSeedClick);
  skipIntroBtn.addEventListener('click', finishIntroImmediately);
  replayIntroBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    startSeedWaiting();
  });

  /* 초기화 */
  startSeedWaiting();
})();
