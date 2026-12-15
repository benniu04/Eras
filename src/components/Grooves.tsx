"use client";

import { useEffect, useRef } from "react";

const SPACING = 9; // px between grooves
const TRACK_EVERY = 22; // grooves per "song"; a gap between songs, as on a real record
const REACH = 230; // px around the cursor that the stylus disturbs
const BASE_ALPHA = 0.085;

/**
 * The surface of a record, drawn as hairline grooves on black. Moving the pointer drags a
 * stylus through them: nearby grooves ripple outward from it and light up in the accent
 * color, then settle when the pointer leaves. Static when reduced motion is preferred.
 */
export function Grooves({ accent, className = "" }: { accent: string; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let cx = 0;
    let cy = 0;
    let label = 0;
    let rings: number[] = [];
    const base = document.createElement("canvas");
    const bctx = base.getContext("2d")!;

    // The stylus: where the pointer is, where the drawing has eased to, and how hard it presses.
    const target = { x: 0, y: 0, inside: false };
    const pos = { x: 0, y: 0 };
    let press = 0;
    let speed = 0;
    let raf = 0;
    let t = 0;

    function layout() {
      const rect = canvas!.getBoundingClientRect();
      w = rect.width;
      h = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      for (const c of [canvas!, base]) {
        c.width = Math.round(w * dpr);
        c.height = Math.round(h * dpr);
      }
      const wide = w >= 768;
      cx = w * (wide ? 0.76 : 0.82);
      cy = h * (wide ? 0.52 : 0.3);
      label = Math.min(w, h) * (wide ? 0.065 : 0.08);
      const far = Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy));
      rings = [];
      for (let r = label * 2.2, i = 0; r < far; r += SPACING, i++) {
        if (i % TRACK_EVERY === TRACK_EVERY - 1) r += SPACING * 1.6; // the gap between songs
        rings.push(r);
      }
      bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bctx.clearRect(0, 0, w, h);
      bctx.lineWidth = 1;
      rings.forEach((r, i) => {
        bctx.strokeStyle = `rgba(255,255,255,${i % 5 === 0 ? BASE_ALPHA * 1.6 : BASE_ALPHA})`;
        bctx.beginPath();
        bctx.arc(cx, cy, r, 0, Math.PI * 2);
        bctx.stroke();
      });
    }

    function drawLabel() {
      ctx!.fillStyle = accent;
      ctx!.beginPath();
      ctx!.arc(cx, cy, label, 0, Math.PI * 2);
      ctx!.fill();
      ctx!.fillStyle = "#000";
      ctx!.beginPath();
      ctx!.arc(cx, cy, Math.max(3, label * 0.07), 0, Math.PI * 2);
      ctx!.fill();
    }

    function frame() {
      t += 1 / 60;
      pos.x += (target.x - pos.x) * 0.14;
      pos.y += (target.y - pos.y) * 0.14;
      press += ((target.inside ? 1 : 0) - press) * 0.06;
      speed *= 0.94;

      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      ctx!.drawImage(base, 0, 0, w, h);

      if (press > 0.01) {
        // Lift the still grooves out from under the stylus, then draw them disturbed.
        const fade = ctx!.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, REACH);
        fade.addColorStop(0, `rgba(0,0,0,${press})`);
        fade.addColorStop(0.7, `rgba(0,0,0,${press * 0.6})`);
        fade.addColorStop(1, "rgba(0,0,0,0)");
        ctx!.globalCompositeOperation = "destination-out";
        ctx!.fillStyle = fade;
        ctx!.fillRect(pos.x - REACH, pos.y - REACH, REACH * 2, REACH * 2);
        ctx!.globalCompositeOperation = "source-over";

        const glow = ctx!.createRadialGradient(pos.x, pos.y, 0, pos.x, pos.y, REACH);
        glow.addColorStop(0, accent);
        glow.addColorStop(0.45, `${accent}73`); // the accent at 45% opacity (accent is always #rrggbb)
        glow.addColorStop(1, `rgba(255,255,255,${BASE_ALPHA})`);
        ctx!.strokeStyle = glow;
        ctx!.globalAlpha = Math.min(1, press);
        ctx!.lineWidth = 1.25;

        const d0 = Math.hypot(pos.x - cx, pos.y - cy);
        const a0 = Math.atan2(pos.y - cy, pos.x - cx);
        const amp = (5 + Math.min(speed, 40) * 0.45) * press;
        const sigma2 = 2 * (REACH / 2.4) ** 2;
        for (const r of rings) {
          if (Math.abs(r - d0) > REACH) continue;
          const half = r > REACH ? Math.asin(Math.min(1, REACH / r)) : Math.PI;
          const step = Math.max(0.003, 2.5 / r);
          ctx!.beginPath();
          for (let a = a0 - half, first = true; a <= a0 + half; a += step) {
            const px = cx + r * Math.cos(a);
            const py = cy + r * Math.sin(a);
            const dd = Math.hypot(px - pos.x, py - pos.y);
            const fall = Math.exp(-(dd * dd) / sigma2);
            // A ripple running outward from the stylus, like a waveform pressed into the groove.
            const rr = r + amp * fall * Math.sin(dd * 0.09 - t * 7);
            const x = cx + rr * Math.cos(a);
            const y = cy + rr * Math.sin(a);
            if (first) {
              ctx!.moveTo(x, y);
              first = false;
            } else ctx!.lineTo(x, y);
          }
          ctx!.stroke();
        }
        ctx!.globalAlpha = 1;
      }
      drawLabel();

      if (press > 0.01 || target.inside) raf = requestAnimationFrame(frame);
      else raf = 0;
    }

    function wake() {
      if (!raf && !still) raf = requestAnimationFrame(frame);
    }

    function onMove(e: PointerEvent) {
      const rect = canvas!.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      speed = Math.max(speed, Math.hypot(x - target.x, y - target.y));
      if (!target.inside && press < 0.02) {
        pos.x = x;
        pos.y = y;
      }
      target.x = x;
      target.y = y;
      target.inside = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;
      wake();
    }
    function onLeave() {
      target.inside = false;
    }

    function paintStill() {
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx!.clearRect(0, 0, w, h);
      ctx!.drawImage(base, 0, 0, w, h);
      drawLabel();
    }

    layout();
    paintStill();
    const resize = new ResizeObserver(() => {
      layout();
      paintStill();
    });
    resize.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    window.addEventListener("blur", onLeave);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      window.removeEventListener("pointermove", onMove);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("blur", onLeave);
    };
  }, [accent]);

  return <canvas ref={ref} aria-hidden="true" className={`pointer-events-none ${className}`} />;
}
