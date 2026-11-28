// Scroll-linked hero animation rendered from the extracted/interpolated frame sequence.
// The original 80-frame WebP sequence is 50 fps (~1.58 s); only late frames are translated, never rescaled.
const TOTAL_FRAMES = 80;
const PLAYBACK_DURATION_MS = 1600;
const FIRST_ADJUSTED_FRAME_INDEX = 53;
const TOP_CLEARANCE_PX = 5;
const INTERMEDIATE_TOP_OFFSETS = [6, 9, 15, 17, 22] as const;

const getFrameTopOffset = (index: number) => {
  if (index < FIRST_ADJUSTED_FRAME_INDEX) return 1;
  return INTERMEDIATE_TOP_OFFSETS[index - FIRST_ADJUSTED_FRAME_INDEX] ?? TOP_CLEARANCE_PX;
};

export function startBurgerScrub(): () => void {
  const canvas = document.getElementById("burger-canvas") as HTMLCanvasElement | null;
  const scrollWrapper = document.getElementById("hero-scroll-wrapper");
  if (!canvas || !scrollWrapper) return () => {};
  const burgerVisual = canvas.closest(".hero-burger") as HTMLElement | null;

  const context = canvas.getContext("2d", { alpha: false });
  if (!context) return () => {};

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = window.matchMedia("(max-width: 760px)").matches;
  const framePrefix = canvas.dataset["framePrefix"] || "/hero-frames/frames/padrinhos_";
  const images: (HTMLImageElement | undefined)[] = new Array(TOTAL_FRAMES);
  const states = new Uint8Array(TOTAL_FRAMES); // 0 idle, 1 loading, 2 ready, 3 failed
  let settledFrames = 0;
  let targetFrame = 0;
  let drawnFrame = -1;
  let animationFrameId = 0;
  let isCleanedUp = false;
  let mobilePlaybackStarted = false;
  let mobilePlaybackRequested = false;

  const drawFrame = (index: number) => {
    const image = images[index];
    if (!image || states[index] !== 2 || isCleanedUp) return false;
    if (drawnFrame !== index) {
      // Frames 59–80 include a 20 px image inset; this offset preserves their displayed position.
      context.fillStyle = "#ed72a8";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, getFrameTopOffset(index));
      drawnFrame = index;
      if (isMobile) burgerVisual?.classList.toggle("has-layer-callouts", index === TOTAL_FRAMES - 1);
    }
    return true;
  };

  const startMobilePlayback = () => {
    if (!mobilePlaybackRequested || mobilePlaybackStarted || isCleanedUp || prefersReducedMotion) return;
    mobilePlaybackStarted = true;
    burgerVisual?.classList.add("has-mobile-playback-requested");
    let startedAt = 0;

    const tick = (now: number) => {
      if (isCleanedUp) return;
      if (!startedAt) startedAt = now;
      const progress = Math.min(1, (now - startedAt) / PLAYBACK_DURATION_MS);
      showFrame(Math.round(progress * (TOTAL_FRAMES - 1)));
      if (progress < 1) animationFrameId = requestAnimationFrame(tick);
    };

    animationFrameId = requestAnimationFrame(tick);
  };

  const maybeStartMobilePlayback = () => {
    if (mobilePlaybackRequested && settledFrames === TOTAL_FRAMES) startMobilePlayback();
  };

  const onFirstMobileTouch = () => {
    mobilePlaybackRequested = true;
    window.removeEventListener("pointerdown", onFirstMobileTouch, true);
    maybeStartMobilePlayback();
  };

  const loadFrame = (index: number) => {
    if (states[index] !== 0) return images[index];
    states[index] = 1;
    const image = new Image();
    image.decoding = "async";
    images[index] = image;
    image.onload = () => {
      states[index] = 2;
      settledFrames += 1;
      if (targetFrame === index || drawnFrame === -1) drawFrame(index);
      if (isMobile && !prefersReducedMotion && settledFrames === TOTAL_FRAMES)
        maybeStartMobilePlayback();
    };
    image.onerror = () => {
      states[index] = 3;
      settledFrames += 1;
      if (isMobile && !prefersReducedMotion && settledFrames === TOTAL_FRAMES)
        maybeStartMobilePlayback();
    };
    const paddedIndex = String(index + 1).padStart(4, "0");
    image.src = `${framePrefix}${paddedIndex}.webp`;
    return image;
  };

  const showFrame = (requestedIndex: number) => {
    targetFrame = Math.max(0, Math.min(TOTAL_FRAMES - 1, requestedIndex));
    const target = loadFrame(targetFrame);
    if (target && states[targetFrame] === 2) {
      drawFrame(targetFrame);
      return;
    }

    // Show the closest decoded neighbor while a fast scroll target is loading.
    for (let offset = 1; offset < TOTAL_FRAMES; offset += 1) {
      const before = targetFrame - offset;
      const after = targetFrame + offset;
      if (before >= 0 && states[before] === 2 && drawFrame(before)) return;
      if (after < TOTAL_FRAMES && states[after] === 2 && drawFrame(after)) return;
    }
  };

  const clampProgress = (value: number) => Math.max(0, Math.min(1, value));
  const desktopCalloutItems = Array.from(
    document.querySelectorAll<SVGGElement>(".ingredient-callouts__item"),
  );
  const desktopSideText = document.querySelector(".hero-side") as HTMLElement | null;

  const updateDesktopCallouts = (scrollOffset: number, scrollDistance: number) => {
    const burgerScrollDistance = Math.max(1, window.innerHeight);
    const phraseFadeStart = burgerScrollDistance * 0.92;
    const phraseFadeProgress = clampProgress(
      (scrollOffset - phraseFadeStart) / (burgerScrollDistance - phraseFadeStart),
    );
    if (desktopSideText) {
      desktopSideText.style.opacity = String(1 - phraseFadeProgress);
      desktopSideText.style.visibility = phraseFadeProgress >= 1 ? "hidden" : "visible";
    }

    const calloutDistance = Math.max(1, scrollDistance - burgerScrollDistance);
    const calloutProgress = clampProgress((scrollOffset - burgerScrollDistance) / calloutDistance);
    const revealedItems = calloutProgress * desktopCalloutItems.length;

    desktopCalloutItems.forEach((item, index) => {
      const itemProgress = clampProgress(revealedItems - index);
      const line = item.querySelector<SVGPathElement>(".ingredient-callouts__line");
      const target = item.querySelector<SVGCircleElement>(".ingredient-callouts__target");
      const endpoint = item.querySelector<SVGCircleElement>(".ingredient-callouts__endpoint");
      const label = item.querySelector<SVGTextElement>(".ingredient-callouts__label");
      const secondary = item.querySelector<SVGTextElement>(".ingredient-callouts__secondary");

      if (line) line.style.strokeDashoffset = String(1 - itemProgress);
      if (target) target.style.opacity = String(clampProgress(itemProgress * 4));
      if (endpoint) endpoint.style.opacity = String(clampProgress((itemProgress - 0.8) * 5));
      if (label) label.style.opacity = String(clampProgress((itemProgress - 0.55) / 0.45));
      if (secondary) secondary.style.opacity = String(clampProgress((itemProgress - 0.55) / 0.45));
    });
  };

  loadFrame(0);
  if (prefersReducedMotion) {
    return () => {
      isCleanedUp = true;
    };
  }

  for (let index = 1; index < TOTAL_FRAMES; index += 1) loadFrame(index);

  if (isMobile) {
    window.addEventListener("pointerdown", onFirstMobileTouch, {
      once: true,
      passive: true,
      capture: true,
    });
    return () => {
      isCleanedUp = true;
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      window.removeEventListener("pointerdown", onFirstMobileTouch, true);
      burgerVisual?.classList.remove("has-layer-callouts");
      burgerVisual?.classList.remove("has-mobile-playback-requested");
    };
  }

  const updateFromScroll = () => {
    animationFrameId = 0;
    if (isCleanedUp) return;
    const rect = scrollWrapper.getBoundingClientRect();
    const scrollDistance = Math.max(0, rect.height - window.innerHeight);
    const scrollOffset = -rect.top;
    const burgerProgress = clampProgress(scrollOffset / Math.max(1, window.innerHeight));
    showFrame(Math.round(burgerProgress * (TOTAL_FRAMES - 1)));
    updateDesktopCallouts(scrollOffset, scrollDistance);
  };

  const onScroll = () => {
    if (!animationFrameId) animationFrameId = requestAnimationFrame(updateFromScroll);
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll, { passive: true });
  onScroll();

  return () => {
    isCleanedUp = true;
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
  };
}
