import React, { useEffect, useRef } from "react";

const FIREWORK_PALETTES_DARK = [
    ["#FFF7D6", "#F5D36C", "#F59E0B", "#D97706"], // Champagne Gold
    ["#FEF08A", "#FB7185", "#F43F5E", "#F5D36C"], // Ruby & Gold
    ["#D1FAE5", "#34D399", "#FDE68A", "#10B981"], // Emerald Sparkler
    ["#FFEDD5", "#FB923C", "#FBBF24", "#EA580C"], // Warm Amber Cracker
    ["#E0F2FE", "#38BDF8", "#C4B5FD", "#FEF08A"], // Sapphire & Ivory
];

const FIREWORK_PALETTES_LIGHT = [
    ["#B45309", "#D97706", "#F59E0B", "#CA8A04"], // Rich Festive Gold
    ["#BE123C", "#E11D48", "#F43F5E", "#D97706"], // Crimson & Gold
    ["#047857", "#059669", "#10B981", "#D97706"], // Deep Emerald Spark
    ["#C2410C", "#EA580C", "#F97316", "#D97706"], // Warm Amber Cracker
    ["#6D28D9", "#7C3AED", "#0284C7", "#DB2777"], // Royal Violet & Sapphire
];

interface SparkParticle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    color: string;
    size: number;
    flicker: boolean;
    trail: Array<{ x: number; y: number }>;
}

interface FireworkRocket {
    x: number;
    y: number;
    vx: number;
    vy: number;
    targetY: number;
    color: string;
    palette: string[];
    trail: Array<{ x: number; y: number }>;
}

interface BurstFlash {
    x: number;
    y: number;
    radius: number;
    alpha: number;
    color: string;
}

export const NaturalFireworks: React.FC<{
    variant: "card" | "screen";
    className?: string;
}> = ({ variant, className }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (!ctx) return;

        const isScreen = variant === "screen";
        const palettes = isScreen ? FIREWORK_PALETTES_LIGHT : FIREWORK_PALETTES_DARK;

        let width = 0;
        let height = 0;
        let rafId = 0;
        let lastLaunch = 0;
        const rockets: FireworkRocket[] = [];
        const particles: SparkParticle[] = [];
        const flashes: BurstFlash[] = [];

        const resize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            width = Math.max(1, rect.width);
            height = Math.max(1, rect.height);
            canvas.width = Math.round(width * dpr);
            canvas.height = Math.round(height * dpr);
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const explode = (x: number, y: number, palette: string[]) => {
            flashes.push({
                x,
                y,
                radius: isScreen ? 46 + Math.random() * 26 : 26 + Math.random() * 18,
                alpha: isScreen ? 0.34 : 0.72,
                color: palette[0],
            });
            const count = isScreen
                ? 46 + Math.floor(Math.random() * 22)
                : 34 + Math.floor(Math.random() * 16);
            for (let i = 0; i < count; i++) {
                const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
                const baseSpeed = isScreen ? 2.4 + Math.random() * 3.8 : 1.1 + Math.random() * 2.1;
                const speed = baseSpeed * (Math.random() < 0.22 ? 0.55 : 1);
                const maxLife = isScreen
                    ? 56 + Math.floor(Math.random() * 44)
                    : 44 + Math.floor(Math.random() * 34);
                particles.push({
                    x,
                    y,
                    vx: Math.cos(angle) * speed,
                    vy: Math.sin(angle) * speed - (isScreen ? 0.5 : 0.25),
                    life: maxLife,
                    maxLife,
                    color: palette[Math.floor(Math.random() * palette.length)],
                    size: isScreen ? 1.8 + Math.random() * 1.9 : 1.2 + Math.random() * 1.4,
                    flicker: Math.random() < 0.45,
                    trail: [{ x, y }],
                });
            }
        };

        const launchRocket = (preferredX?: number, preferredTargetY?: number) => {
            const palette = palettes[Math.floor(Math.random() * palettes.length)];
            let startX: number;
            let targetY: number;

            if (isScreen) {
                if (preferredX !== undefined) {
                    startX = preferredX;
                } else {
                    const roll = Math.random();
                    startX =
                        roll < 0.45
                            ? width * (0.06 + Math.random() * 0.23)
                            : roll < 0.9
                                ? width * (0.71 + Math.random() * 0.23)
                                : width * (0.34 + Math.random() * 0.32);
                }
                targetY =
                    preferredTargetY !== undefined
                        ? preferredTargetY
                        : startX > width * 0.31 && startX < width * 0.69
                            ? height * (0.1 + Math.random() * 0.1)
                            : height * (0.18 + Math.random() * 0.42);
            } else {
                const onRight = Math.random() < 0.65;
                startX =
                    preferredX !== undefined
                        ? preferredX
                        : onRight
                            ? width * (0.76 + Math.random() * 0.18)
                            : width * (0.06 + Math.random() * 0.16);
                targetY =
                    preferredTargetY !== undefined
                        ? preferredTargetY
                        : height * (0.22 + Math.random() * 0.36);
            }

            rockets.push({
                x: startX,
                y: height + 4,
                vx: (Math.random() - 0.5) * (isScreen ? 1.1 : 0.55),
                vy: -(isScreen ? 7.2 + Math.random() * 3.2 : 2.6 + Math.random() * 0.9),
                targetY,
                color: palette[0],
                palette,
                trail: [{ x: startX, y: height + 4 }],
            });
        };

        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(canvas);

        if (isScreen) {
            explode(width * 0.17, height * 0.34, palettes[0]);
            explode(width * 0.83, height * 0.3, palettes[1]);
            explode(width * 0.22, height * 0.66, palettes[2]);
            explode(width * 0.79, height * 0.64, palettes[4]);
            launchRocket(width * 0.13, height * 0.26);
            launchRocket(width * 0.87, height * 0.28);
        } else {
            explode(width * 0.88, height * 0.38, palettes[0]);
            explode(width * 0.11, height * 0.32, palettes[2]);
            launchRocket(width * 0.8);
        }

        const maxRockets = isScreen ? 4 : 3;
        const launchMinMs = isScreen ? 520 : 720;
        const launchJitterMs = isScreen ? 480 : 520;
        const trailMaxLen = isScreen ? 9 : 6;
        const drag = isScreen ? 0.962 : 0.958;
        const gravity = isScreen ? 0.062 : 0.042;

        const step = (now: number) => {
            ctx.globalCompositeOperation = "source-over";
            ctx.clearRect(0, 0, width, height);

            if (now - lastLaunch > launchMinMs + Math.random() * launchJitterMs && rockets.length < maxRockets) {
                launchRocket();
                lastLaunch = now;
            }

            ctx.globalCompositeOperation = isScreen ? "source-over" : "lighter";

            for (let i = flashes.length - 1; i >= 0; i--) {
                const f = flashes[i];
                const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
                grad.addColorStop(0, f.color);
                grad.addColorStop(1, "rgba(0,0,0,0)");
                ctx.globalAlpha = Math.max(0, f.alpha);
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
                ctx.fill();
                f.alpha *= 0.85;
                f.radius += isScreen ? 2.6 : 1.4;
                if (f.alpha < 0.025) flashes.splice(i, 1);
            }

            for (let i = rockets.length - 1; i >= 0; i--) {
                const r = rockets[i];
                r.x += r.vx;
                r.y += r.vy;
                r.vy += isScreen ? 0.095 : 0.025;
                r.trail.push({ x: r.x, y: r.y });
                if (r.trail.length > (isScreen ? 10 : 7)) r.trail.shift();

                if (r.trail.length > 1) {
                    ctx.beginPath();
                    ctx.moveTo(r.trail[0].x, r.trail[0].y);
                    for (let j = 1; j < r.trail.length; j++) {
                        ctx.lineTo(r.trail[j].x, r.trail[j].y);
                    }
                    ctx.strokeStyle = r.color;
                    ctx.globalAlpha = isScreen ? 0.58 : 0.65;
                    ctx.lineWidth = isScreen ? 2.2 : 1.6;
                    ctx.lineCap = "round";
                    ctx.stroke();
                }

                ctx.globalAlpha = 0.95;
                ctx.fillStyle = isScreen ? r.color : "#FFF7D6";
                ctx.beginPath();
                ctx.arc(r.x, r.y, isScreen ? 2.4 : 1.8, 0, Math.PI * 2);
                ctx.fill();

                if (r.y <= r.targetY || r.vy >= -0.35) {
                    explode(r.x, r.y, r.palette);
                    rockets.splice(i, 1);
                }
            }

            for (let i = particles.length - 1; i >= 0; i--) {
                const p = particles[i];
                p.life -= 1;
                if (p.life <= 0) {
                    particles.splice(i, 1);
                    continue;
                }

                p.vx *= drag;
                p.vy *= drag;
                p.vy += gravity;
                p.x += p.vx;
                p.y += p.vy;
                p.trail.push({ x: p.x, y: p.y });
                if (p.trail.length > trailMaxLen) p.trail.shift();

                const t = p.life / p.maxLife;
                const crackle = p.flicker && t < 0.45 ? (Math.random() > 0.38 ? 1 : 0.25) : 1;
                const alpha = Math.min(1, t * (isScreen ? 1.25 : 1.35)) * crackle;

                if (p.trail.length > 1) {
                    ctx.beginPath();
                    ctx.moveTo(p.trail[0].x, p.trail[0].y);
                    for (let j = 1; j < p.trail.length; j++) {
                        ctx.lineTo(p.trail[j].x, p.trail[j].y);
                    }
                    ctx.strokeStyle = p.color;
                    ctx.globalAlpha = alpha * (isScreen ? 0.72 : 0.65);
                    ctx.lineWidth = Math.max(isScreen ? 1.0 : 0.7, p.size * t);
                    ctx.lineCap = "round";
                    ctx.stroke();
                }

                ctx.globalAlpha = alpha;
                ctx.fillStyle = !isScreen && t > 0.65 ? "#FFFBEB" : p.color;
                ctx.beginPath();
                ctx.arc(p.x, p.y, Math.max(isScreen ? 1.1 : 0.75, p.size * (0.5 + t * 0.55)), 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.globalAlpha = 1;
            rafId = requestAnimationFrame(step);
        };

        rafId = requestAnimationFrame(step);

        return () => {
            cancelAnimationFrame(rafId);
            ro.disconnect();
        };
    }, [variant]);

    return (
        <canvas
            ref={canvasRef}
            className={
                className ??
                (variant === "screen"
                    ? "pointer-events-none fixed inset-0 h-full w-full z-0"
                    : "pointer-events-none absolute inset-0 h-full w-full")
            }
            aria-hidden="true"
        />
    );
};
