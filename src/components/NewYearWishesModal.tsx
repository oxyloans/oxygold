import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Sparkles, X } from 'lucide-react';

interface NewYearWishesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface Spark3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  alpha: number;
  decay: number;
  size: number;
  color: string;
  trail: Array<{ x: number; y: number; z: number }>;
  twinkle: boolean;
  willow: boolean;
}

interface Shell3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  targetY: number;
  scale: number;
  willow: boolean;
  trail: Array<{ x: number; y: number; z: number }>;
}

interface Shockwave3D {
  x: number;
  y: number;
  z: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface Bokeh3D {
  x: number;
  y: number;
  z: number;
  r: number;
  vx: number;
  vy: number;
  vz: number;
  alpha: number;
  phase: number;
}

const FOCAL_LENGTH = 520;

const GOLD_SPARK_COLORS = [
  '#FFFFFF',
  '#FFFDF0',
  '#FEF08A',
  '#FDE047',
  '#F59E0B',
  '#D4AF37',
];

const WILLOW_COLORS = ['#FFF3B0', '#FDE047', '#F59E0B', '#D97706', '#B45309'];

const metallicGoldTextStyle: React.CSSProperties = {
  fontFamily: "'Playfair Display', Georgia, 'Times New Roman', serif",
  backgroundImage:
    'linear-gradient(115deg, #9A6B16 0%, #D4AF37 18%, #FFFDF0 36%, #FDE047 52%, #B45309 70%, #FFF3B0 86%, #D4AF37 100%)',
  backgroundSize: '220% auto',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
  animation: 'shimmer 5s linear infinite',
};

/**
 * Imperial 24K Gold Medallion & Royal Arch New Year 2027 Modal:
 * - Royal obsidian-gold arch silhouette with glowing 3D spinning 24K Gold Crest
 * - 60fps 3D spherical & willow-gold fireworks framed around the sky perimeter
 * - Interactive tap-anywhere-for-fireworks + 60fps 3D camera parallax rig
 * - Smoked-gold glassmorphic wish plaque & brushed-24K-gold primary CTA
 */
const NewYearWishesModal: React.FC<NewYearWishesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pointerTargetRef = useRef<{ rx: number; ry: number }>({ rx: 0, ry: 0 });
  const pointerActiveRef = useRef<boolean>(false);
  const burstTriggerRef = useRef<((clientX: number, clientY: number) => void) | null>(
    null
  );
  const [phase, setPhase] = useState<number>(0);
  const [secondsLeft, setSecondsLeft] = useState<number>(10);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Auto-close after 10 seconds with live countdown
  useEffect(() => {
    if (!isOpen) {
      setSecondsLeft(10);
      return;
    }

    setSecondsLeft(10);
    const closeTimer = window.setTimeout(() => {
      onCloseRef.current();
    }, 10000);
    const tickTimer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);

    return () => {
      window.clearTimeout(closeTimer);
      window.clearInterval(tickTimer);
    };
  }, [isOpen]);

  // Close on Escape key & lock background scroll while open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  // Choreographed reveal timeline
  useEffect(() => {
    if (!isOpen) {
      setPhase(0);
      return;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setPhase(5);
      return;
    }

    setPhase(0);
    const timers = [
      window.setTimeout(() => setPhase(2), 350),  // HAPPY / NEW YEAR / 2027 emerges smoothly in 3D
      window.setTimeout(() => setPhase(4), 1050), // Sovereign 24K Medallion & OXYGOLD.AI appear
      window.setTimeout(() => setPhase(5), 1600), // Glassmorphic wish plaque & brushed gold CTA
    ];

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [isOpen]);

  // 60fps 3D Canvas Fireworks + 3D Camera Parallax Rig
  useEffect(() => {
    if (!isOpen) return;
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let width = stage.clientWidth || 430;
    let height = stage.clientHeight || 650;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      if (!stage || !canvas) return;
      width = Math.max(stage.clientWidth, 280);
      height = Math.max(stage.clientHeight, 440);
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();

    const project = (x: number, y: number, z: number) => {
      const safeZ = Math.max(z, -FOCAL_LENGTH + 60);
      const scale = FOCAL_LENGTH / (FOCAL_LENGTH + safeZ);
      return {
        px: width * 0.5 + x * scale,
        py: height * 0.5 + y * scale,
        scale,
      };
    };

    const bokehDots: Bokeh3D[] = Array.from({ length: 78 }, (_, i) => ({
      x: (Math.random() - 0.5) * width * 1.25,
      y: (Math.random() - 0.5) * height * 1.25,
      z: -120 + Math.random() * 520,
      r: 0.8 + Math.random() * 2.3,
      vx: (Math.random() - 0.5) * 0.14,
      vy: -0.07 - Math.random() * 0.18,
      vz: -0.16 - Math.random() * 0.2,
      alpha: 0.14 + Math.random() * 0.44,
      phase: i * 0.62,
    }));

    const shells: Shell3D[] = [];
    const sparks: Spark3D[] = [];
    const shockwaves: Shockwave3D[] = [];

    const spawnBurst3D = (
      cx: number,
      cy: number,
      cz: number,
      scale = 1,
      willow = false
    ) => {
      shockwaves.push({
        x: cx,
        y: cy,
        z: cz,
        radius: 2,
        maxRadius: (willow ? 78 : 64) * scale,
        alpha: 0.55,
      });

      const rayCount = Math.floor((willow ? 70 : 88) * scale);
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const palette = willow ? WILLOW_COLORS : GOLD_SPARK_COLORS;

      for (let i = 0; i < rayCount; i++) {
        const yNorm = 1 - (i / Math.max(rayCount - 1, 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - yNorm * yNorm));
        const theta = goldenAngle * i + (Math.random() - 0.5) * 0.16;
        const speed = ((willow ? 1.85 : 2.2) + Math.random() * 2.8) * scale;

        sparks.push({
          x: cx,
          y: cy,
          z: cz,
          vx: Math.cos(theta) * radiusAtY * speed,
          vy: yNorm * speed,
          vz: Math.sin(theta) * radiusAtY * speed,
          alpha: 1,
          decay: willow
            ? 0.0068 + Math.random() * 0.0055
            : 0.0095 + Math.random() * 0.009,
          size: (willow ? 1.2 : 1.0) + Math.random() * 1.3,
          color: palette[Math.floor(Math.random() * palette.length)],
          trail: [],
          twinkle: Math.random() > 0.28,
          willow,
        });
      }

      const coreCount = Math.floor(20 * scale);
      for (let i = 0; i < coreCount; i++) {
        const phi = Math.random() * Math.PI * 2;
        const cosTheta = Math.random() * 2 - 1;
        const sinTheta = Math.sqrt(Math.max(0, 1 - cosTheta * cosTheta));
        const speed = (0.4 + Math.random() * 1.1) * scale;
        sparks.push({
          x: cx,
          y: cy,
          z: cz,
          vx: sinTheta * Math.cos(phi) * speed,
          vy: cosTheta * speed,
          vz: sinTheta * Math.sin(phi) * speed,
          alpha: 1,
          decay: 0.017 + Math.random() * 0.012,
          size: 1.1 + Math.random() * 0.9,
          color: '#FFFDF5',
          trail: [],
          twinkle: true,
          willow: false,
        });
      }
    };

    const launchShell3D = (
      xRatio?: number,
      targetYRatio?: number,
      zDepth?: number,
      scale = 1,
      willow = false
    ) => {
      const x =
        xRatio !== undefined
          ? (xRatio - 0.5) * width
          : (Math.random() - 0.5) * width * 0.78;
      const targetY =
        targetYRatio !== undefined
          ? (targetYRatio - 0.5) * height
          : (Math.random() - 0.5) * height * 0.72;
      const z = zDepth !== undefined ? zDepth : 20 + Math.random() * 220;

      shells.push({
        x,
        y: height * 0.56,
        z,
        vx: (Math.random() - 0.5) * 0.4,
        vy: -(6.2 + Math.random() * 2.1),
        vz: (Math.random() - 0.5) * 0.5,
        targetY,
        scale,
        willow,
        trail: [],
      });
    };

    burstTriggerRef.current = (clientX: number, clientY: number) => {
      if (prefersReducedMotion) return;
      const rect = stage.getBoundingClientRect();
      const x = clientX - rect.left - width * 0.5;
      const y = clientY - rect.top - height * 0.5;
      spawnBurst3D(x, y, 20, 0.95, Math.random() > 0.45);
    };

    const drawBokeh3D = (timeSec: number) => {
      for (const dot of bokehDots) {
        const { px, py, scale } = project(dot.x, dot.y, dot.z);
        if (px < -40 || px > width + 40 || py < -40 || py > height + 40) {
          continue;
        }
        const r = Math.max(0.6, dot.r * scale * 2.3);
        const pulse = 0.55 + 0.45 * Math.sin(timeSec * 2.2 + dot.phase);
        const depthAlpha = Math.min(1, Math.max(0.18, scale));
        const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
        grad.addColorStop(
          0,
          `rgba(254, 240, 138, ${dot.alpha * pulse * depthAlpha})`
        );
        grad.addColorStop(
          0.5,
          `rgba(212, 175, 55, ${dot.alpha * 0.42 * pulse * depthAlpha})`
        );
        grad.addColorStop(1, 'rgba(212, 175, 55, 0)');
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
      }
    };

    if (prefersReducedMotion) {
      ctx.clearRect(0, 0, width, height);
      drawBokeh3D(0);
      spawnBurst3D(-width * 0.34, -height * 0.36, 40, 0.85, false);
      spawnBurst3D(width * 0.34, height * 0.34, 20, 0.9, true);
      for (const sp of sparks) {
        const p1 = project(sp.x, sp.y, sp.z);
        const p2 = project(
          sp.x + sp.vx * 15,
          sp.y + sp.vy * 15,
          sp.z + sp.vz * 15
        );
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.strokeStyle = sp.color;
        ctx.globalAlpha = 0.42;
        ctx.lineWidth = sp.size * p2.scale;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }

    // Perimeter bursts so center typography stays razor-sharp
    launchShell3D(0.14, 0.14, 50, 0.92, false);

    let rafId = 0;
    let lastTime = performance.now();
    let elapsedFrames = 0;
    let camRx = 0;
    let camRy = 0;

    const scheduled = [
      {
        at: 18,
        fired: false,
        fn: () => launchShell3D(0.86, 0.14, 80, 0.85, true),
      },
      {
        at: 40,
        fired: false,
        fn: () => launchShell3D(0.14, 0.84, 10, 0.88, false),
      },
      {
        at: 78,
        fired: false,
        fn: () => launchShell3D(0.86, 0.82, 30, 0.96, true),
      },
      {
        at: 114,
        fired: false,
        fn: () => launchShell3D(0.18, 0.18, 70, 0.88, false),
      },
    ];
    let nextAutoFrame = 148;

    const frame = (now: number) => {
      const dt = Math.min(Math.max((now - lastTime) / 16.6667, 0.25), 2.5);
      lastTime = now;
      elapsedFrames += dt;
      const timeSec = now * 0.001;

      const targetRx = pointerActiveRef.current
        ? pointerTargetRef.current.rx
        : Math.sin(timeSec * 0.65) * 4.5;
      const targetRy = pointerActiveRef.current
        ? pointerTargetRef.current.ry
        : Math.cos(timeSec * 0.52) * 5.5;

      const lerpFactor = 1 - Math.pow(0.88, dt);
      camRx += (targetRx - camRx) * lerpFactor;
      camRy += (targetRy - camRy) * lerpFactor;

      if (rigRef.current) {
        rigRef.current.style.transform = `rotateX(${camRx.toFixed(
          2
        )}deg) rotateY(${camRy.toFixed(2)}deg)`;
      }

      ctx.clearRect(0, 0, width, height);

      for (const dot of bokehDots) {
        dot.x += dot.vx * dt;
        dot.y += dot.vy * dt;
        dot.z += dot.vz * dt;
        if (dot.z < -160) {
          dot.z = 420;
          dot.x = (Math.random() - 0.5) * width * 1.25;
          dot.y = (Math.random() - 0.5) * height * 1.25;
        }
        if (dot.y < -height * 0.65) dot.y = height * 0.65;
      }
      drawBokeh3D(timeSec);

      for (const item of scheduled) {
        if (!item.fired && elapsedFrames >= item.at) {
          item.fired = true;
          item.fn();
        }
      }

      if (elapsedFrames >= nextAutoFrame && shells.length < 3) {
        // Keep bursts in outer corners & top/bottom margins
        const cornerChoices = [
          { x: 0.1 + Math.random() * 0.14, y: 0.08 + Math.random() * 0.12 },
          { x: 0.76 + Math.random() * 0.14, y: 0.08 + Math.random() * 0.12 },
          { x: 0.1 + Math.random() * 0.14, y: 0.78 + Math.random() * 0.12 },
          { x: 0.76 + Math.random() * 0.14, y: 0.78 + Math.random() * 0.12 },
        ];
        const pick =
          cornerChoices[Math.floor(Math.random() * cornerChoices.length)];
        launchShell3D(
          pick.x,
          pick.y,
          10 + Math.random() * 190,
          0.78 + Math.random() * 0.28,
          Math.random() > 0.5
        );
        nextAutoFrame = elapsedFrames + 40 + Math.random() * 34;
      }

      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += 2.2 * dt;
        sw.alpha -= 0.022 * dt;
        if (sw.alpha <= 0.01 || sw.radius >= sw.maxRadius) {
          shockwaves.splice(i, 1);
          continue;
        }
        const { px, py, scale } = project(sw.x, sw.y, sw.z);
        ctx.beginPath();
        ctx.arc(px, py, sw.radius * scale, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(253, 224, 71, ${sw.alpha})`;
        ctx.lineWidth = 1.3 * scale;
        ctx.stroke();
      }

      for (let i = shells.length - 1; i >= 0; i--) {
        const sh = shells[i];
        sh.trail.push({ x: sh.x, y: sh.y, z: sh.z });
        if (sh.trail.length > 14) sh.trail.shift();

        sh.x += sh.vx * dt;
        sh.y += sh.vy * dt;
        sh.z += sh.vz * dt;
        sh.vy += 0.048 * dt;

        if (sh.trail.length > 1) {
          for (let t = 1; t < sh.trail.length; t++) {
            const p0 = project(
              sh.trail[t - 1].x,
              sh.trail[t - 1].y,
              sh.trail[t - 1].z
            );
            const p1 = project(sh.trail[t].x, sh.trail[t].y, sh.trail[t].z);
            const frac = t / sh.trail.length;
            ctx.beginPath();
            ctx.moveTo(p0.px, p0.py);
            ctx.lineTo(p1.px, p1.py);
            ctx.strokeStyle = `rgba(255, 243, 196, ${frac * 0.9})`;
            ctx.lineWidth = 1.8 * frac * p1.scale;
            ctx.stroke();
          }
        }

        const head = project(sh.x, sh.y, sh.z);
        ctx.beginPath();
        ctx.arc(head.px, head.py, 2 * head.scale, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();

        if (sh.y <= sh.targetY || sh.vy >= -0.4) {
          spawnBurst3D(sh.x, sh.y, sh.z, sh.scale, sh.willow);
          shells.splice(i, 1);
        }
      }

      const drag = Math.pow(0.964, dt);
      for (let i = sparks.length - 1; i >= 0; i--) {
        const sp = sparks[i];
        const maxTrail = sp.willow ? 14 : 9;
        sp.trail.push({ x: sp.x, y: sp.y, z: sp.z });
        if (sp.trail.length > maxTrail) sp.trail.shift();

        sp.vx *= drag;
        sp.vy = sp.vy * drag + (sp.willow ? 0.042 : 0.028) * dt;
        sp.vz *= drag;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.z += sp.vz * dt;
        sp.alpha -= sp.decay * dt;

        if (sp.alpha <= 0.02) {
          sparks.splice(i, 1);
          continue;
        }

        const head = project(sp.x, sp.y, sp.z);
        const flicker = sp.twinkle && Math.random() > 0.74 ? 0.44 : 1;
        const drawAlpha = sp.alpha * flicker;

        if (sp.trail.length > 1) {
          ctx.beginPath();
          const first = project(sp.trail[0].x, sp.trail[0].y, sp.trail[0].z);
          ctx.moveTo(first.px, first.py);
          for (let t = 1; t < sp.trail.length; t++) {
            const pt = project(sp.trail[t].x, sp.trail[t].y, sp.trail[t].z);
            ctx.lineTo(pt.px, pt.py);
          }
          ctx.lineTo(head.px, head.py);
          ctx.strokeStyle = sp.color;
          ctx.globalAlpha = drawAlpha * (sp.willow ? 0.74 : 0.64);
          ctx.lineWidth = Math.max(0.5, sp.size * 0.88 * head.scale);
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(
          head.px,
          head.py,
          Math.max(0.5, sp.size * head.scale),
          0,
          Math.PI * 2
        );
        ctx.fillStyle = sp.color;
        ctx.globalAlpha = drawAlpha;
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      rafId = window.requestAnimationFrame(frame);
    };

    const ro = new ResizeObserver(() => resize());
    ro.observe(stage);
    rafId = window.requestAnimationFrame(frame);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      ro.disconnect();
      burstTriggerRef.current = null;
    };
  }, [isOpen]);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    pointerActiveRef.current = true;
    pointerTargetRef.current = {
      rx: -ny * 11,
      ry: nx * 13,
    };
  };

  const handlePointerLeave = () => {
    pointerActiveRef.current = false;
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    e.stopPropagation();
    burstTriggerRef.current?.(e.clientX, e.clientY);
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Happy New Year 2027 from OXYGOLD.AI"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-3 backdrop-blur-md sm:p-5"
      onClick={onClose}
    >
      <div
        ref={stageRef}
        onClick={handleStageClick}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative flex w-full max-w-[405px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[26px] border border-[#D4AF37]/55 bg-[#07030A] shadow-[0_34px_115px_rgba(0,0,0,0.95),0_0_70px_rgba(212,175,55,0.24)] sm:max-w-[450px] sm:rounded-[30px]"
        style={{
          minHeight: 'min(655px, 90vh)',
          perspective: '1000px',
        }}
      >
        {/* Royal obsidian-violet & warm 24K amber radial backdrop */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 80% 55% at 50% 42%, rgba(168, 108, 22, 0.34) 0%, rgba(54, 18, 84, 0.24) 48%, #050208 100%)',
          }}
        />

        {/* Cathedral / Imperial Golden Arch frame */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-3.5 rounded-t-[180px] rounded-b-2xl border border-[#D4AF37]/28 sm:inset-4 sm:rounded-t-[200px]"
          style={{
            boxShadow: 'inset 0 1px 28px rgba(253, 224, 71, 0.08)',
          }}
        />

        {/* 60fps 3D-projected fireworks & bokeh canvas */}
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {/* Skip button with auto-close countdown */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Skip New Year greeting"
          className="absolute left-4 top-4 z-30 inline-flex h-8 items-center gap-1.5 rounded-full border border-[#D4AF37]/50 bg-black/75 px-3 text-[11px] font-semibold tracking-wide text-[#FDE047] transition hover:border-[#FDE047] hover:bg-black"
        >
          <span>Skip</span>
          <span className="text-[#FAF6EC]/75">({secondsLeft}s)</span>
        </button>

        {/* Close button */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Close New Year greeting"
          className="absolute right-4 top-4 z-30 flex h-8 w-8 items-center justify-center rounded-full border border-[#D4AF37]/50 bg-black/75 text-[#FDE047] transition hover:border-[#FDE047] hover:bg-black"
        >
          <X size={16} />
        </button>

        {/* 3D Parallax Rig */}
        <div
          ref={rigRef}
          className="relative z-10 flex w-full flex-col items-center px-6 py-9 text-center will-change-transform"
          style={{
            transformStyle: 'preserve-3d',
          }}
        >
          {/* Sovereign 24K Gold Sunburst Medallion Crest */}
          <div
            className="mb-3 flex flex-col items-center transition-all duration-700 ease-out"
            style={{
              opacity: phase >= 4 ? 1 : 0,
              transform:
                phase >= 4
                  ? 'translate3d(0, 0, 32px) scale(1)'
                  : 'translate3d(0, -10px, 0px) scale(0.85)',
            }}
          >
            <div className="relative flex h-12 w-12 items-center justify-center rounded-full border border-[#FDE047]/70 bg-gradient-to-br from-[#FFF3B0] via-[#D4AF37] to-[#7C4A08] shadow-[0_0_24px_rgba(253,224,71,0.45),inset_0_1px_2px_rgba(255,255,255,0.85)]">
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#5C3A06]/45 bg-[#1B0D02]/90">
                <Sparkles size={17} className="text-[#FDE047]" />
              </div>
            </div>

            <div className="mt-2.5 flex items-center gap-2.5">
              <span className="h-[1px] w-7 bg-gradient-to-r from-transparent to-[#FDE047]/80" />
              <span
                className="text-base font-bold uppercase tracking-[0.26em] sm:text-lg"
                style={{
                  ...metallicGoldTextStyle,
                  filter: 'drop-shadow(0 2px 10px rgba(212, 175, 55, 0.45))',
                }}
              >
                OXYGOLD.AI
              </span>
              <span className="h-[1px] w-7 bg-gradient-to-l from-transparent to-[#FDE047]/80" />
            </div>
          </div>

          {/* HAPPY / NEW YEAR / 2027 — smooth 3D depth emergence */}
          <div
            className="flex flex-col items-center transition-all duration-700 ease-out"
            style={{
              opacity: phase >= 2 ? 1 : 0,
              transform:
                phase >= 2
                  ? 'translate3d(0, 0, 0) scale(1)'
                  : 'translate3d(0, 18px, -60px) scale(0.88)',
              filter: phase >= 2 ? 'blur(0px)' : 'blur(6px)',
              transformStyle: 'preserve-3d',
            }}
          >
            <span
              className="text-[32px] font-black uppercase leading-[1.06] tracking-[0.07em] sm:text-[38px]"
              style={{
                ...metallicGoldTextStyle,
                transform: 'translateZ(24px)',
                filter: 'drop-shadow(0 3px 12px rgba(212, 175, 55, 0.42))',
              }}
            >
              HAPPY
            </span>
            <span
              className="mt-0.5 text-[28px] font-black uppercase leading-[1.08] tracking-[0.07em] sm:text-[34px]"
              style={{
                ...metallicGoldTextStyle,
                transform: 'translateZ(28px)',
                filter: 'drop-shadow(0 3px 12px rgba(212, 175, 55, 0.42))',
              }}
            >
              NEW YEAR
            </span>

            {/* 3D Extruded "2027" */}
            <div
              className="relative mt-1 select-none"
              style={{
                transformStyle: 'preserve-3d',
                transform: 'translateZ(50px)',
              }}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 text-[72px] font-black leading-[0.94] tracking-[0.04em] text-[#5C3A06] sm:text-[84px]"
                style={{
                  fontFamily:
                    "'Playfair Display', Georgia, 'Times New Roman', serif",
                  transform: 'translate3d(0px, 3px, -12px)',
                  textShadow:
                    '0 1px 0 #7C500C, 0 2px 0 #5C3A06, 0 3px 0 #3E2503, 0 12px 26px rgba(0, 0, 0, 0.94)',
                }}
              >
                2027
              </span>
              <span
                className="relative block text-[72px] font-black leading-[0.94] tracking-[0.04em] sm:text-[84px]"
                style={{
                  ...metallicGoldTextStyle,
                  filter:
                    'drop-shadow(0 4px 22px rgba(212, 175, 55, 0.56))',
                }}
              >
                2027
              </span>
            </div>
          </div>

          {/* Smoked-gold glassmorphic wish plaque */}
          <div
            className="mt-5 w-full max-w-[320px] rounded-2xl border border-[#D4AF37]/30 bg-black/45 px-4 py-3.5 backdrop-blur-sm transition-all duration-700 ease-out"
            style={{
              opacity: phase >= 5 ? 1 : 0,
              transform:
                phase >= 5
                  ? 'translate3d(0, 0, 32px)'
                  : 'translate3d(0, 12px, 0px)',
              boxShadow:
                'inset 0 1px 0 rgba(255, 243, 176, 0.22), 0 10px 28px rgba(0, 0, 0, 0.55)',
            }}
          >
            <div className="space-y-0.5 text-[14px] font-normal leading-snug tracking-wide text-[#FAF6EC] sm:text-[15.5px]">
              <p>Wishing You a Golden Year</p>
              <p>Filled with Prosperity,</p>
              <p className="text-[#FDE047]/95">Health &amp; Happiness.</p>
            </div>
          </div>

          {/* Brushed 24K Gold Primary CTA */}
          <div
            className="mt-5 flex flex-col items-center gap-2 transition-all duration-700 ease-out"
            style={{
              opacity: phase >= 5 ? 1 : 0,
              transform:
                phase >= 5
                  ? 'translate3d(0, 0, 38px)'
                  : 'translate3d(0, 14px, 0px)',
            }}
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onClose();
              }}
              className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#D4AF37] via-[#FDE047] to-[#D4AF37] px-6 py-2.5 text-xs font-extrabold uppercase tracking-wider text-[#1A1000] shadow-[0_8px_28px_rgba(212,175,55,0.42),inset_0_1px_1px_rgba(255,255,255,0.8)] transition hover:scale-[1.03] hover:brightness-105"
            >
              <span>Explore Live Lucky Draw</span>
              <ArrowRight
                size={14}
                className="transition-transform group-hover:translate-x-0.5"
              />
            </button>
            <span className="text-[10px] tracking-wider text-[#D4AF37]/75">
              Tap anywhere in the sky for fireworks
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default NewYearWishesModal;
