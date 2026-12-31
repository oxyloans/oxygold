import React, { useEffect, useRef } from 'react';

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
  twinkle: boolean;
}

interface Shell {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

interface BokehOrb {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
  warm: boolean;
}

const GOLD_PALETTES = [
  ['#FFF7CC', '#FDE047', '#F59E0B', '#D4AF37'],
  ['#FFFFFF', '#FEF08A', '#FBBF24', '#B45309'],
  ['#FFF1D6', '#FCD34D', '#FB923C', '#EAB308'],
  ['#F5F3FF', '#DDD6FE', '#FDE047', '#D4AF37'],
];

/**
 * Renders a realistic, atmospheric New Year 2027 wishes banner with
 * physics-based canvas fireworks, golden bokeh depth-of-field, and metallic gold typography.
 */
const NewYearWishesBanner: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = container.clientWidth || 800;
    let height = container.clientHeight || 220;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!container || !canvas) return;
      width = Math.max(container.clientWidth, 300);
      height = Math.max(container.clientHeight, 160);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const bokehOrbs: BokehOrb[] = Array.from({ length: 26 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 2 + Math.random() * 14,
      vx: (Math.random() - 0.5) * 0.18,
      vy: -0.08 - Math.random() * 0.18,
      alpha: 0.08 + Math.random() * 0.24,
      phase: i * 0.7,
      warm: i % 4 !== 0,
    }));

    const stars = Array.from({ length: 42 }, (_, i) => ({
      x: Math.random() * width,
      y: Math.random() * height * 0.85,
      r: 0.5 + Math.random() * 1.1,
      phase: i * 0.53,
      speed: 0.015 + Math.random() * 0.025,
    }));

    const shells: Shell[] = [];
    const sparks: Spark[] = [];

    const spawnBurst = (cx: number, cy: number, scale = 1) => {
      const palette = GOLD_PALETTES[Math.floor(Math.random() * GOLD_PALETTES.length)];
      const count = Math.floor((34 + Math.random() * 22) * scale);
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
        const speed = (1.1 + Math.random() * 2.8) * scale;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.012,
          size: 1.1 + Math.random() * 1.6,
          color: palette[Math.floor(Math.random() * palette.length)],
          trail: [],
          twinkle: Math.random() > 0.45,
        });
      }
      // Inner secondary gold ring
      const innerCount = Math.floor(14 * scale);
      for (let i = 0; i < innerCount; i++) {
        const angle = (Math.PI * 2 * i) / innerCount + Math.random() * 0.2;
        const speed = (0.5 + Math.random() * 1.1) * scale;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          alpha: 0.95,
          decay: 0.016 + Math.random() * 0.01,
          size: 1.2 + Math.random() * 1.1,
          color: '#FFFBEB',
          trail: [],
          twinkle: true,
        });
      }
    };

    const launchShell = () => {
      // Favor left and right flanks so center text remains crisp and readable
      const onLeft = Math.random() > 0.5;
      const x = onLeft
        ? width * (0.08 + Math.random() * 0.24)
        : width * (0.68 + Math.random() * 0.24);
      const targetY = height * (0.18 + Math.random() * 0.36);
      shells.push({
        x,
        y: height + 6,
        vx: (Math.random() - 0.5) * 0.9,
        vy: -(3.2 + Math.random() * 1.4),
        targetY,
        color: '#FDE047',
        trail: [],
      });
    };

    const drawStaticAtmosphere = (tick: number) => {
      ctx.clearRect(0, 0, width, height);

      // Subtle twinkling starlight
      for (const s of stars) {
        const twinkle = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(tick * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(254, 240, 138, ${twinkle * 0.55})`;
        ctx.fill();
      }

      // Soft golden bokeh orbs
      for (const orb of bokehOrbs) {
        const pulse = 0.8 + 0.2 * Math.sin(tick * 0.02 + orb.phase);
        const grad = ctx.createRadialGradient(orb.x, orb.y, 0, orb.x, orb.y, orb.r);
        const rgb = orb.warm ? '251, 191, 36' : '233, 213, 255';
        grad.addColorStop(0, `rgba(${rgb}, ${orb.alpha * pulse})`);
        grad.addColorStop(0.55, `rgba(${rgb}, ${orb.alpha * 0.35 * pulse})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.beginPath();
        ctx.arc(orb.x, orb.y, orb.r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      drawStaticAtmosphere(0);
      spawnBurst(width * 0.14, height * 0.34, 0.85);
      spawnBurst(width * 0.86, height * 0.32, 0.85);
      for (const sp of sparks) {
        ctx.beginPath();
        ctx.arc(sp.x + sp.vx * 14, sp.y + sp.vy * 14, sp.size, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = 0.45;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return;
    }

    // Seed two gentle opening bursts on mount
    spawnBurst(width * 0.16, height * 0.36, 0.85);
    spawnBurst(width * 0.84, height * 0.3, 0.9);

    let rafId = 0;
    let tick = 0;
    let isVisible = true;
    let nextLaunchTick = 32;

    const frame = () => {
      if (!isVisible || document.hidden) {
        rafId = 0;
        return;
      }

      tick += 1;
      drawStaticAtmosphere(tick);

      // Move bokeh
      for (const orb of bokehOrbs) {
        orb.x += orb.vx;
        orb.y += orb.vy;
        if (orb.y < -orb.r) {
          orb.y = height + orb.r;
          orb.x = Math.random() * width;
        }
        if (orb.x < -orb.r) orb.x = width + orb.r;
        if (orb.x > width + orb.r) orb.x = -orb.r;
      }

      if (tick >= nextLaunchTick && shells.length < 3) {
        launchShell();
        nextLaunchTick = tick + 42 + Math.floor(Math.random() * 48);
      }

      // Update rising shells
      for (let i = shells.length - 1; i >= 0; i--) {
        const sh = shells[i];
        sh.trail.push({ x: sh.x, y: sh.y });
        if (sh.trail.length > 7) sh.trail.shift();

        sh.x += sh.vx;
        sh.y += sh.vy;
        sh.vy += 0.025;

        // Draw rising trail
        for (let t = 0; t < sh.trail.length; t++) {
          const pt = sh.trail[t];
          const frac = (t + 1) / sh.trail.length;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 1.4 * frac, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(253, 224, 71, ${frac * 0.65})`;
          ctx.fill();
        }

        if (sh.y <= sh.targetY || sh.vy >= -0.4) {
          spawnBurst(sh.x, sh.y, width < 640 ? 0.72 : 0.95);
          shells.splice(i, 1);
        }
      }

      // Update burst sparks with realistic gravity & drag
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        sp.trail.push({ x: sp.x, y: sp.y });
        if (sp.trail.length > 6) sp.trail.shift();

        sp.vx *= 0.968;
        sp.vy = sp.vy * 0.968 + 0.032; // gravity
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.alpha -= sp.decay;

        if (sp.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const flicker = sp.twinkle && Math.random() > 0.72 ? 0.45 : 1;
        const drawAlpha = sp.alpha * flicker;

        // Draw tapered luminous trail
        if (sp.trail.length > 1) {
          ctx.beginPath();
          ctx.moveTo(sp.trail[0].x, sp.trail[0].y);
          for (let t = 1; t < sp.trail.length; t++) {
            ctx.lineTo(sp.trail[t].x, sp.trail[t].y);
          }
          ctx.lineTo(sp.x, sp.y);
          ctx.strokeStyle = sp.color;
          ctx.globalAlpha = drawAlpha * 0.42;
          ctx.lineWidth = sp.size * 0.85;
          ctx.stroke();
        }

        // Bright ember head
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = drawAlpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };

    const startLoop = () => {
      if (!rafId && isVisible && !document.hidden) {
        rafId = window.requestAnimationFrame(frame);
      }
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(container);

    const io = new IntersectionObserver(
      ([entry]) => {
        isVisible = Boolean(entry?.isIntersecting);
        if (isVisible) startLoop();
      },
      { threshold: 0.05 }
    );
    io.observe(container);

    const onVisibility = () => {
      if (!document.hidden) startLoop();
    };
    document.addEventListener('visibilitychange', onVisibility);

    startLoop();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="banner"
      aria-label="Happy New Year 2027 from OXYGOLD.AI"
      className="relative mb-4 overflow-hidden rounded-2xl border border-[#D4AF37]/45 bg-[#12042B] shadow-[0_20px_60px_rgba(6,1,18,0.65),inset_0_1px_0_rgba(255,243,176,0.28)] sm:mb-5 sm:rounded-3xl"
    >
      {/* Night-sky velvet & warm golden horizon backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 75% 95% at 50% 105%, rgba(212,175,55,0.22) 0%, rgba(120,53,15,0.08) 38%, transparent 70%), radial-gradient(ellipse 90% 80% at 50% 0%, rgba(88,28,135,0.52) 0%, rgba(22,6,52,0.92) 65%, #0E0322 100%)',
        }}
      />

      {/* Realistic animated fireworks & golden bokeh canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Subtle top metallic gold hairline shimmer */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] opacity-80"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(212,175,55,0.25) 18%, #FFF3B0 50%, rgba(212,175,55,0.25) 82%, transparent 100%)',
        }}
      />

      {/* Foreground editorial content */}
      <div className="relative z-10 flex flex-col items-center px-5 py-6 text-center sm:px-10 sm:py-8">
        {/* Ornamental eyebrow */}
        <div className="mb-2 flex items-center gap-3">
          <span className="h-[1px] w-8 bg-gradient-to-r from-transparent to-[#FDE047]/80 sm:w-14" />
          <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[#FDE047]/95 sm:text-[11px]">
            OXYGOLD.AI Wishes You
          </span>
          <span className="h-[1px] w-8 bg-gradient-to-l from-transparent to-[#FDE047]/80 sm:w-14" />
        </div>

        {/* Sculpted 24K Gold Headline + 2027 */}
        <div className="flex flex-col items-center justify-center gap-1 sm:flex-row sm:gap-4">
          <h2 className="font-playfair text-2xl font-black tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.65)] sm:text-4xl">
            Happy New Year
          </h2>
          <span
            className="font-playfair bg-clip-text text-4xl font-black leading-none tracking-wider text-transparent drop-shadow-[0_4px_24px_rgba(251,191,36,0.38)] sm:text-5xl"
            style={{
              backgroundImage:
                'linear-gradient(120deg, #B45309 0%, #FDE047 26%, #FFFBEB 48%, #F59E0B 72%, #D4AF37 100%)',
              backgroundSize: '200% auto',
              animation: 'shimmer 6s linear infinite',
            }}
          >
            2027
          </span>
        </div>

        {/* Warm heartfelt wish */}
        <p className="mt-2.5 max-w-2xl text-xs leading-relaxed text-[#F5EFE0]/90 sm:text-sm">
          May this new year bring pure prosperity, timeless wealth, and golden moments to you and your family.
        </p>

        {/* Subtle luminous divider tying into the live campaign below */}
        <div className="mt-4 flex items-center gap-2 text-[11px] font-medium tracking-wide text-[#FDE047]/90 sm:text-xs">
          <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#FDE047] shadow-[0_0_8px_#FDE047]" />
          <span>Begin 2027 with pure 24K Gold &amp; 999 Silver — our Live Lucky Draw awaits below</span>
        </div>
      </div>

      {/* Subtle bottom warm golden horizon glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px]"
        style={{
          background:
            'linear-gradient(90deg, transparent 0%, rgba(212,175,55,0.45) 50%, transparent 100%)',
        }}
      />
    </div>
  );
};

export default NewYearWishesBanner;
