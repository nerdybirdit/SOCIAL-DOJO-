import { useEffect, useId, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/* Descending dot-arrow: rows of 4 / 3 / 2 / 1 dots, right aligned. */
const DOTS = [
  [14, 14], [38, 14], [62, 14], [86, 14],
  [38, 38], [62, 38], [86, 38],
  [62, 62], [86, 62],
  [86, 86],
];

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(String(hex || "").trim());
  if (!m) return { r: 255, g: 198, b: 26 };
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function easeOut(t) {
  return 1 - Math.pow(1 - t, 3);
}

/**
 * KPI card: title + dot-arrow accent on top, big count-up number + detail
 * pairs below, over a tinted charcoal surface with a grain overlay.
 */
export default function StudioStatCard({
  title,
  value = 0,
  prefix = "",
  suffix = "",
  decimals = 0,
  details = [],
  accent = "#FFC61A",
  className,
  onClick,
}) {
  const sectionRef = useRef(null);
  const [current, setCurrent] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const rawId = useId();
  const grainId = useMemo(() => `grain-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`, [rawId]);
  const accentRgb = useMemo(() => hexToRgb(accent), [accent]);
  const target = Number(value) || 0;

  const finalLabel = useMemo(
    () =>
      prefix +
      target.toLocaleString(undefined, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
      }),
    [prefix, target, decimals]
  );

  const numberStyle = useMemo(() => {
    const len = Math.max(finalLabel.length, 1);
    const cqw = Math.round(150 / len);
    let cap = 2.9;
    if (len <= 2) cap = 3.2;
    else if (len <= 3) cap = 2.9;
    else if (len <= 5) cap = 2.4;
    else if (len <= 7) cap = 2.05;
    else cap = 1.75;
    return { fontSize: `clamp(1.6rem, ${cqw}cqi, ${cap}rem)` };
  }, [finalLabel]);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let started = false;

    const run = () => {
      if (started) return;
      started = true;
      setRevealed(true);
      if (reduced || target === 0) {
        setCurrent(target);
        return;
      }
      const duration = 1100;
      const start = performance.now();
      const tick = (now) => {
        const progress = Math.min((now - start) / duration, 1);
        setCurrent(easeOut(progress) * target);
        if (progress < 1) frame = requestAnimationFrame(tick);
        else setCurrent(target);
      };
      frame = requestAnimationFrame(tick);
    };

    if (!("IntersectionObserver" in window)) {
      run();
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && (run(), observer.disconnect())),
      { threshold: 0.25 }
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [target]);

  const shown =
    prefix +
    current.toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });

  return (
    <div
      ref={sectionRef}
      onClick={onClick}
      style={{
        containerType: "inline-size",
        backgroundColor: "#131316",
        backgroundImage: `radial-gradient(125% 125% at 100% 0%, rgba(${accentRgb.r},${accentRgb.g},${accentRgb.b},0.30) 0%, rgba(${accentRgb.r},${accentRgb.g},${accentRgb.b},0.10) 32%, rgba(${accentRgb.r},${accentRgb.g},${accentRgb.b},0) 64%)`,
      }}
      className={cn(
        "group relative flex flex-col justify-between gap-6 overflow-hidden rounded-2xl border border-border p-5 transition-colors",
        onClick && "cursor-pointer hover:border-primary/40",
        className
      )}
    >
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full opacity-40 mix-blend-overlay"
        style={{
          maskImage: "radial-gradient(125% 125% at 100% 0%, black 0%, black 22%, transparent 72%)",
          WebkitMaskImage:
            "radial-gradient(125% 125% at 100% 0%, black 0%, black 22%, transparent 72%)",
        }}
      >
        <filter id={grainId}>
          <feTurbulence type="fractalNoise" baseFrequency="1.1" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="1.25" intercept="-0.12" />
            <feFuncG type="linear" slope="1.25" intercept="-0.12" />
            <feFuncB type="linear" slope="1.25" intercept="-0.12" />
          </feComponentTransfer>
        </filter>
        <rect width="100%" height="100%" filter={`url(#${grainId})`} />
      </svg>

      <div className="relative flex items-start justify-between gap-3">
        <p className="label-xs leading-relaxed text-muted-foreground">{title}</p>
        <svg
          aria-hidden="true"
          viewBox="0 0 100 100"
          className="h-8 w-8 shrink-0"
          style={{ fill: accent }}
        >
          {DOTS.map(([cx, cy], i) => (
            <circle
              key={i}
              cx={cx}
              cy={cy}
              r="9"
              style={{
                transformBox: "fill-box",
                transformOrigin: "center",
                opacity: revealed ? 1 : 0.28,
                transform: revealed ? "scale(1)" : "scale(0.82)",
                transition: `opacity .45s cubic-bezier(0.22,1,0.36,1) ${(cx + cy) / 400}s, transform .45s cubic-bezier(0.22,1,0.36,1) ${(cx + cy) / 400}s`,
              }}
            />
          ))}
        </svg>
      </div>

      <div className="relative flex flex-wrap items-end justify-between gap-3">
        <div
          className="font-heading font-bold leading-none tracking-tight tabular-nums text-foreground"
          style={numberStyle}
        >
          {shown}
          {suffix && <span className="ml-1 align-top text-[0.42em] text-muted-foreground">{suffix}</span>}
        </div>
        {details.length > 0 && (
          <dl className="flex flex-wrap gap-x-5 gap-y-2">
            {details.map((d) => (
              <div key={d.label}>
                <dt className="text-[11px] text-muted-foreground">{d.label}</dt>
                <dd className="text-[13px] font-medium text-foreground">{d.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </div>
  );
}