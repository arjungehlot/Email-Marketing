import { useCallback, useLayoutEffect, useRef, useState } from 'react';

/**
 * Liquid glass helpers.
 *  - useLiquidPill: measures the active element inside a container so a glass pill can slide behind it.
 *  - LiquidPill: the pill itself. The edge that leads the move is fast and springy, the trailing edge lags,
 *    so the pill stretches like a drop of liquid and then settles.
 *  - GlassSlider: pointer/keyboard slider with a glass thumb that squishes while dragged.
 */
export function useLiquidPill(containerRef, { axis = 'y', selector = '[aria-current="page"],[data-active="true"]', deps = [] } = {}) {
  const [box, setBox] = useState(null);
  const last = useRef(null);

  const measure = useCallback(() => {
    const c = containerRef.current;
    if (!c) return;
    const el = c.querySelector(selector);
    if (!el) { last.current = null; setBox(null); return; }
    const a = axis === 'y' ? el.offsetTop : el.offsetLeft;
    const b = a + (axis === 'y' ? el.offsetHeight : el.offsetWidth);
    const total = axis === 'y' ? c.clientHeight : c.clientWidth;
    const prev = last.current;
    if (prev && prev.a === a && prev.b === b && prev.total === total) return;
    const moved = !prev || prev.a !== a || prev.b !== b;
    const next = { a, b, total, dir: !prev || a >= prev.a ? 1 : -1, animate: !!prev, id: (prev?.id || 0) + (moved && prev && prev.total === total ? 1 : 0) };
    last.current = next;
    setBox(next);
  }, [containerRef, axis, selector]);

  useLayoutEffect(() => {
    measure();
    const c = containerRef.current;
    if (!c || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(measure);
    ro.observe(c);
    document.fonts?.ready?.then(measure);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure, ...deps]);

  return box;
}

const LEAD = '460ms cubic-bezier(.3,1.5,.5,1)';
const TRAIL = '820ms cubic-bezier(.16,1,.3,1) 70ms';

export function LiquidPill({ box, axis = 'y', inset = 0, tone = 'light', className = '' }) {
  if (!box) return null;
  const fwd = box.dir === 1;
  const [startT, endT] = box.animate ? (fwd ? [TRAIL, LEAD] : [LEAD, TRAIL]) : ['none', 'none'];
  const style = axis === 'y'
    ? { top: box.a, bottom: box.total - box.b, left: inset, right: inset, transition: `top ${startT}, bottom ${endT}, opacity .2s` }
    : { left: box.a, right: box.total - box.b, top: inset, bottom: inset, transition: `left ${startT}, right ${endT}, opacity .2s` };
  return (
    <span aria-hidden="true" style={style} className="pointer-events-none absolute z-0">
      <span key={box.id} className={`${tone === 'blue' ? 'mf-glass-pill-blue' : 'mf-glass-pill'} ${box.animate ? `mf-pill-move-${axis}` : ''} absolute inset-0 overflow-hidden rounded-xl ${className}`}>
        {box.animate && <span className="mf-sheen" />}
      </span>
    </span>
  );
}

export function GlassSlider({ value, onChange, min = 0, max = 100, step = 1, format = (v) => v, ariaLabel, className = '' }) {
  const track = useRef(null);
  const [drag, setDrag] = useState(false);
  const [hover, setHover] = useState(false);
  const clamp = (v) => Math.min(max, Math.max(min, v));
  const pct = max === min ? 0 : ((clamp(+value || 0) - min) / (max - min)) * 100;

  const fromEvent = (e) => {
    const r = track.current.getBoundingClientRect();
    const raw = min + ((e.clientX - r.left) / r.width) * (max - min);
    const snapped = Math.round((raw - min) / step) * step + min;
    onChange(clamp(+snapped.toFixed(6)));
  };
  const key = (e) => {
    const big = (max - min) / 10;
    const map = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step, PageUp: big, PageDown: -big };
    if (e.key === 'Home') { e.preventDefault(); onChange(min); } else if (e.key === 'End') { e.preventDefault(); onChange(max); } else if (map[e.key]) { e.preventDefault(); onChange(clamp((+value || 0) + map[e.key])); }
  };

  return (
    <div className={`relative h-9 select-none touch-none ${className}`}
      onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDrag(true); fromEvent(e); }}
      onPointerMove={(e) => drag && fromEvent(e)}
      onPointerUp={() => setDrag(false)} onPointerCancel={() => setDrag(false)}>
      <div ref={track} className="absolute left-[11px] right-[11px] top-1/2 -translate-y-1/2 h-2.5 rounded-full border mf-track">
        <div className="h-full rounded-full bg-[linear-gradient(90deg,#60A5FA,#2563EB)] shadow-[0_0_12px_rgba(37,99,235,.45)]" style={{ width: `${pct}%`, transition: drag ? 'none' : 'width .25s cubic-bezier(.22,1,.36,1)' }} />
        <div role="slider" tabIndex={0} aria-label={ariaLabel} aria-valuemin={min} aria-valuemax={max} aria-valuenow={+value || 0} aria-valuetext={String(format(+value || 0))} onKeyDown={key}
          className="mf-glass-thumb absolute top-1/2 h-[22px] w-[22px] rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          style={{ left: `${pct}%`, transform: `translate(-50%,-50%) scale(${drag ? '1.35,.92' : hover ? '1.12' : '1'})`, transition: `${drag ? 'none' : 'left .25s cubic-bezier(.22,1,.36,1), '}transform .3s cubic-bezier(.34,1.56,.64,1)` }}>
          <span className={`absolute -top-9 left-1/2 -translate-x-1/2 rounded-lg bg-white/80 backdrop-blur border border-white shadow-lg px-2 py-0.5 text-[11px] font-semibold text-primary whitespace-nowrap transition-all duration-200 ${drag || hover ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'}`}>{format(+value || 0)}</span>
        </div>
      </div>
    </div>
  );
}
