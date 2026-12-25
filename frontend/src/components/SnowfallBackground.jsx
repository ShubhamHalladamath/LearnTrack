import React, { useEffect, useRef } from 'react';
import { useTheme } from '../hooks/useTheme';

/**
 * Theme-aware parallax snowfall with gentle breeze interaction,
 * soft glowing dust motes, and occasional rotating 6-point crystal flakes.
 */
export default function SnowfallBackground() {
  const canvasRef = useRef(null);
  const { isDark } = useTheme();
  const isDarkRef = useRef(isDark);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return undefined;

    const ctx = canvas.getContext('2d');
    if (!ctx) return undefined;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let animId = null;

    let targetWind = 0;
    let currentWind = 0;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const createFlake = (randomY = true) => {
      const layer = Math.random(); // <0.55 far, <0.88 mid, else near/crystal
      const isCrystal = layer > 0.90;
      const isAccent = Math.random() < 0.16; // rare emerald / botanical sparkle
      const radius = isCrystal
        ? 4.2 + Math.random() * 3.8
        : layer < 0.55
        ? 1.0 + Math.random() * 1.1
        : layer < 0.88
        ? 1.8 + Math.random() * 1.8
        : 2.8 + Math.random() * 2.0;

      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -12 - Math.random() * 40,
        radius,
        speedY: isCrystal
          ? 0.45 + Math.random() * 0.45
          : layer < 0.55
          ? 0.35 + Math.random() * 0.45
          : 0.7 + Math.random() * 0.95,
        swayAmp: 0.25 + Math.random() * 0.65,
        swayFreq: 0.008 + Math.random() * 0.015,
        phase: Math.random() * Math.PI * 2,
        opacity: isCrystal
          ? 0.42 + Math.random() * 0.32
          : layer < 0.55
          ? 0.22 + Math.random() * 0.28
          : 0.38 + Math.random() * 0.42,
        angle: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.014,
        isCrystal,
        isAccent,
        twinklePhase: Math.random() * Math.PI * 2,
        twinkleSpeed: 0.018 + Math.random() * 0.028,
        driftFactor: 0.35 + layer * 0.95,
      };
    };

    resize();
    const flakeCount = Math.min(115, Math.max(48, Math.floor((width * height) / 14500)));
    const flakes = Array.from({ length: flakeCount }, () => createFlake(true));

    const drawCrystal = (x, y, r, angle, color, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.strokeStyle = color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 1.05;
      ctx.lineCap = 'round';

      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -r);
        // Tiny side branches for delicate snowflake silhouette
        ctx.moveTo(0, -r * 0.55);
        ctx.lineTo(-r * 0.28, -r * 0.8);
        ctx.moveTo(0, -r * 0.55);
        ctx.lineTo(r * 0.28, -r * 0.8);
        ctx.stroke();
        ctx.rotate(Math.PI / 3);
      }
      ctx.restore();
    };

    let tick = 0;
    const animate = () => {
      tick += 1;
      ctx.clearRect(0, 0, width, height);

      // Smoothly damp wind towards mouse-driven horizontal breeze
      currentWind += (targetWind - currentWind) * 0.025;
      const dark = isDarkRef.current;

      for (let i = 0; i < flakes.length; i += 1) {
        const f = flakes[i];
        f.y += f.speedY;
        f.x += Math.sin(tick * f.swayFreq + f.phase) * f.swayAmp + currentWind * f.driftFactor;
        f.angle += f.spin;

        // Subtle twinkle on accent and crystal flakes
        const twinkle =
          f.isAccent || f.isCrystal
            ? 0.72 + 0.28 * Math.sin(tick * f.twinkleSpeed + f.twinklePhase)
            : 1;
        const alpha = f.opacity * twinkle;

        // Wrap horizontally and recycle vertically
        if (f.x > width + 18) f.x = -18;
        else if (f.x < -18) f.x = width + 18;
        if (f.y > height + 20) {
          flakes[i] = createFlake(false);
          continue;
        }

        if (f.isCrystal) {
          const crystalColor = dark
            ? f.isAccent
              ? '#7FCA98'
              : '#E3E3E3'
            : f.isAccent
            ? '#48734C'
            : '#FFFFFF';
          drawCrystal(f.x, f.y, f.radius, f.angle, crystalColor, alpha * (dark ? 0.85 : 0.72));
        } else {
          ctx.save();
          ctx.globalAlpha = alpha;
          if (f.isAccent) {
            ctx.fillStyle = dark ? '#33C463' : '#48734C';
            if (dark) {
              ctx.shadowColor = '#009532';
              ctx.shadowBlur = 7;
            }
          } else {
            ctx.fillStyle = dark ? '#E8ECE9' : '#FFFFFF';
            if (!dark) {
              ctx.shadowColor = 'rgba(49, 84, 60, 0.22)';
              ctx.shadowBlur = 3;
            }
          }
          ctx.beginPath();
          ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      animId = window.requestAnimationFrame(animate);
    };

    const handleMouseMove = (event) => {
      const normalized = (event.clientX / Math.max(width, 1)) * 2 - 1; // -1 .. 1
      targetWind = normalized * 0.9;
    };

    const handleMouseLeave = () => {
      targetWind = 0;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave);

    animId = window.requestAnimationFrame(animate);

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
}
