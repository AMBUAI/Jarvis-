import { useEffect, useRef, useState } from 'react';
import type { ReactorState } from '../types/jarvis';

interface HudBackgroundFieldProps {
  reactorState: ReactorState;
  audioLevel: number;
}

interface BgParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  phase: number;
  isBright: boolean;
}

interface FloatingGlyph {
  x: number;
  y: number;
  vy: number;
  text: string;
  alpha: number;
}

const SYMBOLS = ['01', '10', 'F8', 'A3', '7C', '00', '9E', '4B', 'X1', 'C2'];

export function HudBackgroundField({
  reactorState,
  audioLevel,
}: HudBackgroundFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isHidden, setIsHidden] = useState(() =>
    typeof document !== 'undefined' ? document.hidden : false
  );
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false
  );

  const liveRef = useRef({ reactorState, audioLevel });
  liveRef.current = { reactorState, audioLevel };

  useEffect(() => {
    const onVis = () => setIsHidden(document.hidden);
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || reducedMotion || isHidden) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let W = window.innerWidth;
    let H = window.innerHeight;
    const resize = () => {
      W = window.innerWidth;
      H = window.innerHeight;
      canvas.width = W;
      canvas.height = H;
    };
    resize();
    window.addEventListener('resize', resize);

    const particleCount = W < 768 ? 36 : 64;
    const particles: BgParticle[] = Array.from({ length: particleCount }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vx: (Math.random() - 0.5) * 0.35,
      vy: -(0.14 + Math.random() * 0.35),
      r: 0.9 + Math.random() * 1.7,
      alpha: 0.16 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
      isBright: i % 4 === 0,
    }));

    const glyphCount = W < 768 ? 10 : 18;
    const glyphs: FloatingGlyph[] = Array.from({ length: glyphCount }, (_, i) => ({
      x: Math.random() * W,
      y: Math.random() * H,
      vy: -(0.12 + Math.random() * 0.22),
      text: SYMBOLS[i % SYMBOLS.length],
      alpha: 0.06 + Math.random() * 0.09,
    }));

    let rafId = 0;
    let lastDraw = 0;

    const tick = (now: number) => {
      if (now - lastDraw >= 34) {
        lastDraw = now;
        ctx.clearRect(0, 0, W, H);

        const { reactorState: curState, audioLevel: lvl } = liveRef.current;
        const speed =
          curState === 'thinking'
            ? 2.1
            : curState === 'speaking'
            ? 1.4 + lvl * 1.2
            : curState === 'listening'
            ? 1.45
            : 0.85;

        const rgb =
          curState === 'error'
            ? '248, 113, 113'
            : curState === 'offline'
            ? '148, 163, 184'
            : '34, 211, 238';

        // Moving subtle blue/cyan particles
        for (const p of particles) {
          p.x += p.vx * speed;
          p.y += p.vy * speed;
          p.phase += 0.04;

          if (p.y < -10) {
            p.y = H + 10;
            p.x = Math.random() * W;
          }
          if (p.x < -10) p.x = W + 10;
          if (p.x > W + 10) p.x = -10;

          const twinkle = 0.5 + 0.5 * Math.sin(p.phase);
          const a = Math.min(0.8, p.alpha * twinkle * (curState === 'speaking' ? 1.25 : 1));
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${p.isBright ? '224, 247, 255' : rgb}, ${a.toFixed(3)})`;
          ctx.fill();
        }

        // Floating small digital telemetry glyphs
        ctx.font = '10px "JetBrains Mono", monospace';
        for (const g of glyphs) {
          g.y += g.vy * speed;
          if (g.y < -14) {
            g.y = H + 14;
            g.x = Math.random() * W;
          }
          ctx.fillStyle = `rgba(${rgb}, ${g.alpha.toFixed(3)})`;
          ctx.fillText(g.text, g.x, g.y);
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isHidden, reducedMotion]);

  const isError = reactorState === 'error';

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black ${
        isHidden ? 'hud-paused' : ''
      }`}
    >
      {/* Engineering Grid Layer */}
      <div className="absolute -inset-8 hud-grid-bg animate-hud-grid-drift opacity-90" />

      {/* Subtle Holographic Scanlines */}
      <div className="absolute inset-0 stark-scanlines opacity-65" />

      {/* GPU Canvas Particles + Floating Digital Symbols */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />

      {/* Vertical Scanning Beam */}
      <div className="animate-viewport-scan absolute inset-x-0 top-0 h-16 opacity-35">
        <div
          className="w-full h-[1px]"
          style={{
            background: isError
              ? 'linear-gradient(90deg, transparent, rgba(248,113,113,0.9), transparent)'
              : 'linear-gradient(90deg, transparent, rgba(56,189,248,0.85), rgba(224,247,255,0.95), rgba(34,211,238,0.85), transparent)',
            boxShadow: isError
              ? '0 0 12px rgba(248,113,113,0.65)'
              : '0 0 12px rgba(34,211,238,0.65)',
          }}
        />
      </div>

      {/* Horizontal Scanning Laser */}
      <div className="animate-horizontal-laser absolute inset-y-0 left-0 w-16 opacity-25">
        <div
          className="h-full w-[1px]"
          style={{
            background:
              'linear-gradient(180deg, transparent, rgba(56,189,248,0.75), transparent)',
          }}
        />
      </div>

      {/* Moving Metallic Light Reflection Sweep */}
      <div className="animate-reflect-shimmer absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-cyan-300/10 to-transparent" />

      {/* Corner Structural HUD Brackets + Tiny Telemetry Dots */}
      <div className="absolute inset-2 sm:inset-3 animate-hud-border">
        <div className="absolute top-0 left-0 w-6 h-6 border-t border-l border-cyan-400/50" />
        <div className="absolute top-0 right-0 w-6 h-6 border-t border-r border-cyan-400/50" />
        <div className="absolute bottom-0 left-0 w-6 h-6 border-b border-l border-cyan-400/50" />
        <div className="absolute bottom-0 right-0 w-6 h-6 border-b border-r border-cyan-400/50" />
      </div>
    </div>
  );
}
