/* eslint-disable @typescript-eslint/no-explicit-any, no-useless-assignment, react-hooks/exhaustive-deps, react-hooks/immutability, react-hooks/preserve-manual-memoization, react-hooks/purity, react-hooks/set-state-in-effect */
import { useState, useEffect, useRef, useCallback } from 'react';
import { db } from './db';

type View = 'dashboard' | 'schedule' | 'subjects' | 'stats' | 'settings' | 'pomodoro' | 'timetable' | 'grades';

const C = {
  bg: '#0c0c0e',
  surface: '#18181b',
  surfaceHover: '#1f1f23',
  border: '#27272a',
  text: '#fafafa',
  textSecondary: '#a1a1aa',
  muted: '#52525b',
  blue: '#3b82f6',
  green: '#22c55e',
  amber: '#f59e0b',
  red: '#ef4444',
  purple: '#a855f7',
};

function fmtTimer(ms: number) {
  const t = Math.floor(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  return `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

function fmtDur(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function weekDates(offset: number) {
  const now = new Date();
  const day = now.getDay();
  const diff = now.getDate() - day + (day === 0 ? -6 : 1) + offset * 7;
  const mon = new Date(now); mon.setDate(diff); mon.setHours(0,0,0,0);
  return Array.from({ length: 7 }, (_, i) => { const d = new Date(mon); d.setDate(mon.getDate() + i); return d; });
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function dayLabel(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-US', { weekday: 'short' });
}

// --- Pomodoro ---

type PomoPhase = 'WORK' | 'SHORT_BREAK' | 'LONG_BREAK';
type PomoState = 'IDLE' | 'RUNNING' | 'PAUSED';
type MascotMood = 'idle' | 'focus' | 'panic' | 'paused' | 'chill' | 'vacation';

function fmtPomo(ms: number) {
  const t = Math.floor(ms / 1000);
  const m = Math.floor(t / 60);
  const s = t % 60;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

function pomoDurationMs(phase: PomoPhase, settings: any) {
  const workMin = settings?.pomodoroWorkMin ?? 25;
  const shortMin = settings?.pomodoroShortBreakMin ?? 5;
  const longMin = settings?.pomodoroLongBreakMin ?? 15;
  const map: Record<PomoPhase, number> = { WORK: workMin, SHORT_BREAK: shortMin, LONG_BREAK: longMin };
  return map[phase] * 60000;
}

const POMO_QUOTES: Record<PomoPhase, string[]> = {
  WORK: [
    "Focus mode: engaged. Snacks: forbidden.",
    "Somewhere, a deadline just stopped crying.",
    "You vs. that one tab you want to open. Fight.",
    "Channeling productive tomato energy.",
    "This is fine. Everything is fine. Keep typing.",
    "Shhh. The tomato is thinking.",
  ],
  SHORT_BREAK: [
    "5 minutes of freedom. Spend wisely.",
    "Stretch like nobody's watching.",
    "Hydrate or diedrate.",
    "Go stare at something that isn't a screen.",
    "Blink. You've forgotten how.",
  ],
  LONG_BREAK: [
    "You earned this. Feel that? That's pride.",
    "Go outside. Apparently the sun still exists.",
    "Nap window now open.",
    "Tell your legs they're allowed to move now.",
    "Achievement unlocked: Four Tomatoes Survived.",
  ],
};

function randomQuote(phase: PomoPhase) {
  const list = POMO_QUOTES[phase];
  return list[Math.floor(Math.random() * list.length)];
}

function getAudioCtx(ref: React.MutableRefObject<AudioContext | null>) {
  if (!ref.current) {
    const Ctor = window.AudioContext || (window as any).webkitAudioContext;
    ref.current = new Ctor();
  }
  return ref.current;
}

function beep(ctx: AudioContext, freq: number, startAt: number, dur: number, type: OscillatorType = 'square', peakGain = 0.15) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(peakGain, startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, startAt + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(startAt);
  osc.stop(startAt + dur + 0.02);
}

function TomatoMascot({ mood, size = 100 }: { mood: MascotMood; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120">
      <path d="M60 25c-20 0-38 16-38 42s18 40 38 40 38-14 38-40S80 25 60 25Z" fill={C.red} />
      <ellipse cx="45" cy="55" rx="10" ry="14" fill="#ffffff" opacity="0.15" />
      <path d="M60 10 L60 24" stroke={C.green} strokeWidth="4" strokeLinecap="round" />
      <path d="M60 16c-10-8-22-6-26 2 8 4 18 2 26-2Z" fill={C.green} />
      <path d="M60 16c10-8 22-6 26 2-8 4-18 2-26-2Z" fill={C.green} />

      {mood === 'idle' && (
        <g>
          <path d="M42 58q6 6 12 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M66 58q6 6 12 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M52 80q8 5 16 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <text x="92" y="30" fontSize="14" fill={C.textSecondary} style={{ animation: 'pomoFloat 2.2s ease-in infinite' }}>z</text>
          <text x="102" y="18" fontSize="10" fill={C.textSecondary} style={{ animation: 'pomoFloat 2.2s ease-in infinite 0.5s' }}>Z</text>
        </g>
      )}

      {mood === 'focus' && (
        <g>
          <circle cx="48" cy="58" r="6" fill="#1a1a1a" />
          <circle cx="72" cy="58" r="6" fill="#1a1a1a" />
          <path d="M40 48q8-6 16 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M64 48q8-6 16 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M52 82q8 3 16 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M86 50c4 4 4 10 0 14" stroke="#60a5fa" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      )}

      {mood === 'panic' && (
        <g>
          <circle cx="48" cy="58" r="9" fill="#fff" />
          <circle cx="72" cy="58" r="9" fill="#fff" />
          <circle cx="48" cy="58" r="4" fill="#1a1a1a" />
          <circle cx="72" cy="58" r="4" fill="#1a1a1a" />
          <path d="M38 44q10-10 20-2" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M62 42q10-8 20 2" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="60" cy="82" rx="9" ry="7" fill="#1a1a1a" />
          <path d="M28 52c-4 4-4 10 0 14" stroke="#60a5fa" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M92 52c4 4 4 10 0 14" stroke="#60a5fa" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M60 28c4 4 4 10 0 14" stroke="#60a5fa" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      )}

      {mood === 'paused' && (
        <g>
          <line x1="42" y1="58" x2="54" y2="58" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" />
          <line x1="66" y1="58" x2="78" y2="58" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" />
          <line x1="52" y1="80" x2="68" y2="80" stroke="#1a1a1a" strokeWidth="3" strokeLinecap="round" />
          <text x="48" y="104" fontSize="12" fill={C.textSecondary}>...</text>
        </g>
      )}

      {mood === 'chill' && (
        <g>
          <path d="M42 58q6-6 12 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M66 58q6-6 12 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M50 78q10 8 20 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
          <rect x="90" y="70" width="10" height="16" rx="2" fill="#fbbf24" opacity="0.9" />
          <line x1="95" y1="60" x2="95" y2="70" stroke="#fbbf24" strokeWidth="2" />
        </g>
      )}

      {mood === 'vacation' && (
        <g>
          <rect x="36" y="52" width="20" height="12" rx="6" fill="#1a1a1a" />
          <rect x="64" y="52" width="20" height="12" rx="6" fill="#1a1a1a" />
          <line x1="56" y1="58" x2="64" y2="58" stroke="#1a1a1a" strokeWidth="3" />
          <path d="M50 82q10 6 20 0" stroke="#1a1a1a" strokeWidth="3" fill="none" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}

function ProgressRing({ value, max, size = 120, stroke = 10, color = C.green }: { value: number; max: number; size?: number; stroke?: number; color?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = Math.min(value / max, 1);
  return (
    <div style={{ position: 'relative', width: size, height: size }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={C.border} strokeWidth={stroke} />
        <circle cx={size/2} cy={size/2} r={r} fill="none" stroke={color} strokeWidth={stroke}
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)} strokeLinecap="round" style={{ transition: 'stroke-dashoffset 0.5s' }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <span style={{ fontSize: 20, fontWeight: 800, color: C.text }}>{Math.round(pct * 100)}%</span>
        <span style={{ fontSize: 10, color: C.textSecondary }}>of goal</span>
      </div>
    </div>
  );
}

function round2(n: number) {
  return Math.round(n * 100) / 100;
}

function moduleGrade(m: any) {
  const ex = m.examGrade ?? 0;
  const ct = m.contGrade ?? 0;
  if (m.hasExam && m.contType !== 'none') {
    const w = (m.examWeight || 60) / 100;
    return round2(ex * w + ct * (1 - w));
  }
  if (m.hasExam) return round2(ex);
  return round2(ct);
}

function Card({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return <div style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, ...style }}>{children}</div>;
}

function minutesToClock(totalMin: number) {
  const hh = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

// --- Color math for the custom picker (HSV <-> hex) ---

function hsvToRgb(h: number, s: number, v: number): [number, number, number] {
  s /= 100; v /= 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) { r = c; g = x; b = 0; }
  else if (h < 120) { r = x; g = c; b = 0; }
  else if (h < 180) { r = 0; g = c; b = x; }
  else if (h < 240) { r = 0; g = x; b = c; }
  else if (h < 300) { r = x; g = 0; b = c; }
  else { r = c; g = 0; b = x; }
  return [Math.round((r + m) * 255), Math.round((g + m) * 255), Math.round((b + m) * 255)];
}

function rgbToHex(r: number, g: number, b: number) {
  return '#' + [r, g, b].map(x => Math.max(0, Math.min(255, x)).toString(16).padStart(2, '0')).join('');
}

function hsvToHex(h: number, s: number, v: number) {
  const [r, g, b] = hsvToRgb(h, s, v);
  return rgbToHex(r, g, b);
}

function hexToRgb(hex: string): [number, number, number] {
  let clean = hex.replace('#', '');
  if (clean.length === 3) clean = clean.split('').map(c => c + c).join('');
  const int = parseInt(clean, 16) || 0;
  return [(int >> 16) & 255, (int >> 8) & 255, int & 255];
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  return [h, max === 0 ? 0 : (d / max) * 100, max * 100];
}

function hexToHsv(hex: string) {
  const [r, g, b] = hexToRgb(hex);
  return rgbToHsv(r, g, b);
}

function ColorPickerModal({ initialColor, onCancel, onConfirm }: { initialColor: string; onCancel: () => void; onConfirm: (color: string) => void }) {
  const initial = hexToHsv(initialColor);
  const [hue, setHue] = useState(initial[0]);
  const [sat, setSat] = useState(initial[1]);
  const [val, setVal] = useState(initial[2]);
  const [hexInput, setHexInput] = useState(initialColor);
  const svRef = useRef<HTMLDivElement>(null);
  const hueRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef<'sv' | 'hue' | null>(null);

  const currentHex = hsvToHex(hue, sat, val);

  useEffect(() => { setHexInput(currentHex); }, [hue, sat, val]);

  const updateFromSV = (clientX: number, clientY: number) => {
    const el = svRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), rect.width);
    const y = Math.min(Math.max(clientY - rect.top, 0), rect.height);
    setSat((x / rect.width) * 100);
    setVal(100 - (y / rect.height) * 100);
  };

  const updateFromHue = (clientX: number) => {
    const el = hueRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), rect.width);
    setHue((x / rect.width) * 360);
  };

  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      if (draggingRef.current === 'sv') updateFromSV(e.clientX, e.clientY);
      else if (draggingRef.current === 'hue') updateFromHue(e.clientX);
    };
    const onUp = () => { draggingRef.current = null; };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, []);

  const applyHex = (value: string) => {
    setHexInput(value);
    if (/^#[0-9a-fA-F]{6}$/.test(value)) {
      const [hh, ss, vv] = hexToHsv(value);
      setHue(hh); setSat(ss); setVal(vv);
    }
  };

  return (
    <div onClick={onCancel} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 130 }}>
      <div onClick={e => e.stopPropagation()} style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, padding: 24, width: 280, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
        <h3 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 700, color: C.text }}>Pick a color</h3>

        <div
          ref={svRef}
          onMouseDown={e => { draggingRef.current = 'sv'; updateFromSV(e.clientX, e.clientY); }}
          style={{
            position: 'relative', width: '100%', height: 160, borderRadius: 10, cursor: 'crosshair',
            background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hue},100%,50%))`,
            marginBottom: 14, userSelect: 'none',
          }}
        >
          <div style={{
            position: 'absolute', left: `${sat}%`, top: `${100 - val}%`, width: 14, height: 14,
            borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 0 0 1px rgba(0,0,0,0.4)',
            transform: 'translate(-50%, -50%)', pointerEvents: 'none', background: currentHex,
          }} />
        </div>

        <div
          ref={hueRef}
          onMouseDown={e => { draggingRef.current = 'hue'; updateFromHue(e.clientX); }}
          style={{
            position: 'relative', width: '100%', height: 14, borderRadius: 7, cursor: 'pointer', marginBottom: 16, userSelect: 'none',
            background: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
          }}
        >
          <div style={{
            position: 'absolute', left: `${(hue / 360) * 100}%`, top: '50%', width: 16, height: 16,
            borderRadius: '50%', border: '2px solid #fff', boxShadow: '0 0 0 1px rgba(0,0,0,0.4)',
            transform: 'translate(-50%, -50%)', pointerEvents: 'none', background: `hsl(${hue},100%,50%)`,
          }} />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
          <div style={{ width: 32, height: 32, borderRadius: 8, background: currentHex, border: `1px solid ${C.border}`, flexShrink: 0 }} />
          <input value={hexInput} onChange={e => applyHex(e.target.value)}
            style={{ flex: 1, padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, fontFamily: 'monospace' }} />
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
            Cancel
          </button>
          <button onClick={() => onConfirm(currentHex)}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
            OK
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Sidebar icons ---

function IconTimer({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="10" y1="2" x2="14" y2="2" />
      <line x1="12" y1="2" x2="12" y2="5" />
      <circle cx="12" cy="14" r="8" />
      <line x1="12" y1="14" x2="12" y2="10" />
      <line x1="12" y1="14" x2="15" y2="15.5" />
    </svg>
  );
}

function IconCalendar({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="16" rx="3" />
      <line x1="8" y1="3" x2="8" y2="7" />
      <line x1="16" y1="3" x2="16" y2="7" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="7" y1="14" x2="7" y2="14" />
      <line x1="12" y1="14" x2="12" y2="14" />
      <line x1="17" y1="14" x2="17" y2="14" />
      <line x1="7" y1="17" x2="7" y2="17" />
      <line x1="12" y1="17" x2="12" y2="17" />
    </svg>
  );
}

function IconBook({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 5.5c3-1.2 6.5-.6 9 1 2.5-1.6 6-2.2 9-1V18c-3-1.2-6.5-.6-9 1-2.5-1.6-6-2.2-9-1V5.5Z" />
      <line x1="12" y1="6.5" x2="12" y2="19" />
    </svg>
  );
}

function IconChart({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <line x1="6" y1="20" x2="6" y2="12" />
      <line x1="12" y1="20" x2="12" y2="5" />
      <line x1="18" y1="20" x2="18" y2="14" />
    </svg>
  );
}

function IconCalculator({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="5" y="3" width="14" height="18" rx="2.5" />
      <line x1="8.5" y1="7" x2="15.5" y2="7" />
      <line x1="8.5" y1="11" x2="8.5" y2="11" />
      <line x1="12" y1="11" x2="12" y2="11" />
      <line x1="15.5" y1="11" x2="15.5" y2="11" />
      <line x1="8.5" y1="14.5" x2="8.5" y2="14.5" />
      <line x1="12" y1="14.5" x2="12" y2="14.5" />
      <line x1="15.5" y1="14.5" x2="15.5" y2="14.5" />
      <line x1="8.5" y1="18" x2="8.5" y2="18" />
      <line x1="12" y1="18" x2="12" y2="18" />
      <line x1="15.5" y1="18" x2="15.5" y2="18" />
    </svg>
  );
}

function IconSettings({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="3.2" />
      <circle cx="12" cy="12" r="8.5" strokeOpacity="0.4" />
      <line x1="12" y1="3" x2="12" y2="5.4" />
      <line x1="12" y1="18.6" x2="12" y2="21" />
      <line x1="3" y1="12" x2="5.4" y2="12" />
      <line x1="18.6" y1="12" x2="21" y2="12" />
    </svg>
  );
}

function IconTomato({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 4v2" />
      <path d="M9 5.5c1-1.5 5-1.5 6 0" />
      <circle cx="12" cy="14" r="8" />
    </svg>
  );
}

function IconGrid({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <line x1="9" y1="4" x2="9" y2="20" />
      <line x1="15" y1="4" x2="15" y2="20" />
    </svg>
  );
}

function IconDownload({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M4 19h16" />
    </svg>
  );
}

function IconUpload({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21V9" />
      <path d="M7 14l5-5 5 5" />
      <path d="M4 3h16" />
    </svg>
  );
}

// --- Custom confirm dialog ---

function ConfirmDialog({ open, title, message, confirmLabel = 'Delete', onConfirm, onCancel }: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div
      onClick={onCancel}
      style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}
    >
      <div
        onClick={e => e.stopPropagation()}
        style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, padding: 28, width: 360, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}
      >
        <h3 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 700, color: C.text }}>{title}</h3>
        <p style={{ fontSize: 14, color: C.textSecondary, marginBottom: 22, lineHeight: 1.5 }}>{message}</p>
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onCancel}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
            Cancel
          </button>
          <button onClick={onConfirm}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.red, color: '#fff', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// --- Crash recovery dialog ---

function RecoveryDialog({ session, subjectName, onDiscard, onSave }: {
  session: any;
  subjectName: string;
  onDiscard: () => void;
  onSave: (minutes: number) => void;
}) {
  const elapsedMin = Math.max(1, Math.round((Date.now() - new Date(session.startTime).getTime()) / 60000));
  const [minutes, setMinutes] = useState(String(Math.min(elapsedMin, 180)));

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
      <div style={{ background: C.surface, borderRadius: 14, border: `1px solid ${C.border}`, padding: 28, width: 380, boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
        <h3 style={{ margin: '0 0 10px', fontSize: 17, fontWeight: 700, color: C.text }}>Unsaved session found</h3>
        <p style={{ fontSize: 14, color: C.textSecondary, marginBottom: 18, lineHeight: 1.5 }}>
          A <strong style={{ color: C.text }}>{subjectName}</strong> session was still running when the app last closed, started{' '}
          {new Date(session.startTime).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}.
        </p>
        <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8 }}>
          Minutes to log
        </label>
        <input type="number" min={1} value={minutes} onChange={e => setMinutes(e.target.value)}
          style={{ padding: '10px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 15, width: '100%', marginBottom: 22, boxSizing: 'border-box' }} />
        <div style={{ display: 'flex', gap: 10 }}>
          <button onClick={onDiscard}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600, fontSize: 14 }}>
            Discard
          </button>
          <button onClick={() => onSave(Math.max(1, Number(minutes) || 1))}
            style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.green, color: '#000', cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
            Save Session
          </button>
        </div>
      </div>
    </div>
  );
}

const navLabels: Record<View, string> = {
  dashboard: 'Dashboard',
  schedule: 'Schedule',
  subjects: 'Subjects',
  stats: 'Stats',
  grades: 'Grades',
  settings: 'Settings',
  pomodoro: 'Pomodoro',
  timetable: 'Timetable',
};

export default function App() {
  const [view, setView] = useState<View>('dashboard');
  const [subjects, setSubjects] = useState<any[]>([]);
  const [todaysSessions, setTodaysSessions] = useState<any[]>([]);
  const [todaysPlanned, setTodaysPlanned] = useState<any[]>([]);
  const [planned, setPlanned] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);

  // Grades
  const [gradeYears, setGradeYears] = useState<any[]>([]);
  const [gradeModules, setGradeModules] = useState<any[]>([]);
  const [activeGradeYearId, setActiveGradeYearId] = useState<number | null>(null);
  const [gradeYearModal, setGradeYearModal] = useState(false);
  const [gradeYearName, setGradeYearName] = useState('');
  const [moduleModal, setModuleModal] = useState<{ semester: number } | null>(null);
  const [moduleForm, setModuleForm] = useState({ subjectId: '', coef: '1', hasExam: true, contType: 'none', examWeight: '60', examGrade: '', contGrade: '' });
  const [confirmState, setConfirmState] = useState<{ title: string; message: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const [orphanedQueue, setOrphanedQueue] = useState<any[]>([]);
  const [colorPickerTarget, setColorPickerTarget] = useState<{ color: string; onConfirm: (c: string) => void } | null>(null);
  const [exportStatus, setExportStatus] = useState<{ ok: boolean; message: string } | null>(null);

  // Timer
  const [selectedSubject, setSelectedSubject] = useState<number | null>(null);
  const [timerState, setTimerState] = useState<'idle' | 'running' | 'paused'>('idle');
  const [elapsed, setElapsed] = useState(0);
  const [sessionId, setSessionId] = useState<number | null>(null);
  const [startTime, setStartTime] = useState(0);
  const [pausedMs, setPausedMs] = useState(0);
  const [pauseStart, setPauseStart] = useState(0);
  const [stopNotes, setStopNotes] = useState('');

  // Pomodoro
  const [pomoPhase, setPomoPhase] = useState<PomoPhase>('WORK');
  const [pomoState, setPomoState] = useState<PomoState>('IDLE');
  const [pomoRemainingMs, setPomoRemainingMs] = useState(25 * 60000);
  const [pomoWorkCount, setPomoWorkCount] = useState(0);
  const [pomoSessionId, setPomoSessionId] = useState<number | null>(null);
  const [pomoQuote, setPomoQuote] = useState(() => randomQuote('WORK'));
  const pomoRefs = useRef({ targetEnd: 0, pausedRemaining: 0 });
  const audioCtxRef = useRef<AudioContext | null>(null);
  const completePomoPhaseRef = useRef<() => void>(() => {});

  // Timetable
  const [timetables, setTimetables] = useState<any[]>([]);
  const [activeTimetableId, setActiveTimetableId] = useState<number | null>(null);
  const [timetableCategories, setTimetableCategories] = useState<any[]>([]);
  const [timetableBlocks, setTimetableBlocks] = useState<any[]>([]);
  const [timetableModal, setTimetableModal] = useState<null | { mode: 'create' | 'edit' }>(null);
  const [timetableForm, setTimetableForm] = useState({ title: '', startHour: '08:00', endHour: '20:00', slotMinutes: '60' });
  const [showCategoryManager, setShowCategoryManager] = useState(false);
  const [newCategoryForm, setNewCategoryForm] = useState({ name: '', color: '#3b82f6' });
  const [blockModal, setBlockModal] = useState<null | { editingId: number | null; dayOfWeek: number }>(null);
  const [blockForm, setBlockForm] = useState({ categoryId: '', titleMode: 'free' as 'free' | 'subject', subjectId: '', title: '', startTime: '09:00', duration: '60', room: '', notes: '' });

  const refs = useRef({ startTime: 0, pausedMs: 0, pauseStart: 0 });
  useEffect(() => { refs.current.startTime = startTime; }, [startTime]);
  useEffect(() => { refs.current.pausedMs = pausedMs; }, [pausedMs]);
  useEffect(() => { refs.current.pauseStart = pauseStart; }, [pauseStart]);

  useEffect(() => {
    let iv: ReturnType<typeof setInterval>;
    if (timerState === 'running') {
      iv = setInterval(() => {
        const net = Date.now() - refs.current.startTime - refs.current.pausedMs;
        setElapsed(net);
      }, 1000);
    }
    return () => clearInterval(iv);
  }, [timerState]);

  // Pomodoro: keep the idle countdown in sync with Settings
  useEffect(() => {
    if (pomoState === 'IDLE') {
      setPomoRemainingMs(pomoDurationMs(pomoPhase, settings));
    }
  }, [pomoPhase, settings?.pomodoroWorkMin, settings?.pomodoroShortBreakMin, settings?.pomodoroLongBreakMin]);

  // Pomodoro: system delta — recompute from the target end time every tick, never trust the interval itself
  useEffect(() => {
    let iv: ReturnType<typeof setInterval>;
    if (pomoState === 'RUNNING') {
      iv = setInterval(() => {
        const remaining = pomoRefs.current.targetEnd - Date.now();
        if (remaining <= 0) {
          setPomoRemainingMs(0);
          completePomoPhaseRef.current();
        } else {
          setPomoRemainingMs(remaining);
        }
      }, 250);
    }
    return () => clearInterval(iv);
  }, [pomoState]);

  // Schedule
  const [weekOffset, setWeekOffset] = useState(0);
  const [addingDay, setAddingDay] = useState<Date | null>(null);
  const [planForm, setPlanForm] = useState({ subjectId: '', startTime: '09:00', duration: '60', topic: '' });

  // Stats
  const [weeklyStats, setWeeklyStats] = useState<{ day: string; total: number }[]>([]);
  const [subjectStats, setSubjectStats] = useState<{ subject_id: number; total: number; count: number }[]>([]);
  const [streak, setStreak] = useState(0);

  useEffect(() => { init(); }, []);
  useEffect(() => { if (view === 'schedule') loadPlanned(); }, [view, weekOffset]);
  useEffect(() => { if (view === 'stats') loadStats(); }, [view]);
  useEffect(() => { if (view === 'grades') loadGrades(); }, [view]);
  useEffect(() => { if (view === 'timetable' && activeTimetableId !== null) loadTimetableBlocks(activeTimetableId); }, [view, activeTimetableId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const isTyping = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
      if (isTyping) return;
      if (view !== 'dashboard' && view !== 'pomodoro') return;

      if (view === 'dashboard') {
        if (e.code === 'Space') {
          e.preventDefault();
          if (timerState === 'idle') start();
          else if (timerState === 'running') pause();
          else if (timerState === 'paused') resume();
        } else if (e.code === 'Escape') {
          if (timerState !== 'idle') stop();
        }
      } else if (view === 'pomodoro') {
        if (e.code === 'Space') {
          e.preventDefault();
          if (pomoState === 'IDLE') pomoStart();
          else if (pomoState === 'RUNNING') pomoPause();
          else if (pomoState === 'PAUSED') pomoResume();
        } else if (e.code === 'Escape') {
          if (pomoState !== 'IDLE') pomoStop();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [view, timerState, selectedSubject, sessionId, startTime, pausedMs, pauseStart, pomoState, pomoPhase, pomoSessionId, pomoWorkCount]);

  const init = async () => {
    await loadSubjects();
    await loadSettings();
    loadTodaysSessions();
    loadTodaysPlanned();
    loadOrphanedSessions();
    loadTimetables();
    loadTimetableCategories();
  };

  const loadTimetables = async () => {
    const data = await db.getTimetables();
    setTimetables(data);
    setActiveTimetableId(prev => {
      if (data.length === 0) return null;
      if (prev === null || !data.some((t: any) => t.id === prev)) return data[0].id;
      return prev;
    });
  };

  const loadTimetableCategories = async () => {
    setTimetableCategories(await db.getTimetableCategories());
  };

  const loadTimetableBlocks = async (timetableId: number) => {
    setTimetableBlocks(await db.getTimetableBlocks(timetableId));
  };

  const loadSubjects = async () => {
    const data = await db.getSubjects();
    setSubjects(data);
    setSelectedSubject(prev => {
      if (data.length === 0) return null;
      if (prev === null || !data.some(s => s.id === prev)) return data[0].id;
      return prev;
    });
  };

  const loadSettings = async () => {
    const s = await db.getSettings();
    setSettings(s);
  };

  const loadTodaysSessions = async () => {
    setTodaysSessions(await db.getTodaysSessions());
  };

  const loadTodaysPlanned = async () => {
    setTodaysPlanned(await db.getTodaysPlanned());
  };

  const loadOrphanedSessions = async () => {
    const data = await db.getOrphanedSessions();
    setOrphanedQueue(data);
  };

  const discardOrphaned = async (id: number) => {
    await db.discardSession(id);
    setOrphanedQueue(q => q.filter(s => s.id !== id));
    loadTodaysSessions();
  };

  const saveOrphaned = async (id: number, minutes: number) => {
    await db.resolveOrphanedSession({ id, actualDuration: minutes });
    setOrphanedQueue(q => q.filter(s => s.id !== id));
    loadTodaysSessions();
  };

  const loadPlanned = async () => {
    const w = weekDates(weekOffset);
    const end = new Date(w[6]); end.setDate(end.getDate() + 1);
    const data = await db.getPlannedSessions({ startDate: w[0].toISOString(), endDate: end.toISOString() });
    setPlanned(data);
  };

  const loadStats = async () => {
    setWeeklyStats(await db.getWeeklyStats());
    setSubjectStats(await db.getSubjectStats());
    setStreak(await db.getStreak());
  };

  const loadGrades = async () => {
    const data = await db.getGrades();
    setGradeYears(data.years);
    setGradeModules(data.modules);
    setActiveGradeYearId(prev => (prev !== null && data.years.some((y: any) => y.id === prev)) ? prev : (data.years[0]?.id ?? null));
  };

  const saveGradeYear = async () => {
    if (!gradeYearName.trim()) return;
    const y = await db.createGradeYear({ name: gradeYearName.trim() });
    setGradeYearModal(false);
    setGradeYearName('');
    await loadGrades();
    setActiveGradeYearId(y.id);
  };

  const delGradeYear = (id: number) => {
    const y = gradeYears.find(x => x.id === id);
    setConfirmState({
      title: 'Delete calculator',
      message: `Delete "${y?.name}" with all its modules and grades? This cannot be undone.`,
      confirmLabel: 'Delete',
      onConfirm: async () => { setConfirmState(null); await db.deleteGradeYear(id); loadGrades(); },
    });
  };


  const saveModule = async () => {
    if (!moduleModal || !moduleForm.subjectId || activeGradeYearId === null) return;
    if (!moduleForm.hasExam && moduleForm.contType === 'none') return;
    const sub = subjects.find(s => s.id === Number(moduleForm.subjectId));
    if (!sub) return;
    await db.createGradeModule({
      yearId: activeGradeYearId,
      semester: moduleModal.semester,
      subjectName: sub.name,
      subjectColor: sub.color,
      coef: Number(moduleForm.coef) || 1,
      hasExam: moduleForm.hasExam ? 1 : 0,
      contType: moduleForm.contType,
      examWeight: moduleForm.hasExam && moduleForm.contType !== 'none' ? Number(moduleForm.examWeight) : 100,
      examGrade: moduleForm.examGrade === '' ? null : Number(moduleForm.examGrade),
      contGrade: moduleForm.contGrade === '' ? null : Number(moduleForm.contGrade),
    });
    setModuleModal(null);
    loadGrades();
  };

  const delGradeModule = (id: number) => {
    const m = gradeModules.find(x => x.id === id);
    setConfirmState({
      title: 'Delete module',
      message: `Delete "${m?.subjectName}" and its grades from this unit?`,
      confirmLabel: 'Delete',
      onConfirm: async () => { setConfirmState(null); await db.deleteGradeModule(id); loadGrades(); },
    });
  };

  const setGrade = async (id: number, field: 'examGrade' | 'contGrade', value: string) => {
    const num = value === '' ? null : Math.min(20, Math.max(0, Number(value)));
    setGradeModules(prev => prev.map(m => m.id === id ? { ...m, [field]: num } : m));
    await db.updateGradeModuleGrades({ id, [field]: num });
  };

  const start = useCallback(async () => {
    if (!selectedSubject) return;
    const now = Date.now();
    const s = await db.startSession({ subjectId: selectedSubject, startTime: new Date() });
    setSessionId(s.id);
    setStartTime(now);
    setPausedMs(0); setPauseStart(0); setElapsed(0); setStopNotes('');
    setTimerState('running');
  }, [selectedSubject]);

  const pause = useCallback(() => { setPauseStart(Date.now()); setTimerState('paused'); }, []);
  const resume = useCallback(() => { setPausedMs(p => p + Date.now() - pauseStart); setPauseStart(0); setTimerState('running'); }, [pauseStart]);

  const stop = useCallback(async () => {
    if (sessionId === null) return;
    const now = Date.now();
    let finalPaused = pausedMs;
    if (timerState === 'paused' && pauseStart > 0) finalPaused += now - pauseStart;
    const mins = Math.max(1, Math.round((now - startTime - finalPaused) / 60000));
    await db.stopSession({ id: sessionId, endTime: new Date(), actualDuration: mins, notes: stopNotes || undefined });
    setTimerState('idle'); setSessionId(null); setStartTime(0); setPausedMs(0); setPauseStart(0); setElapsed(0); setStopNotes('');
    loadTodaysSessions();
  }, [sessionId, timerState, startTime, pausedMs, pauseStart, stopNotes]);

  const addSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const input = (e.currentTarget as any).elements.namedItem('name') as HTMLInputElement;
    if (!input.value.trim()) return;
    await db.createSubject({ name: input.value, color: '#3b82f6', priority: 1 });
    input.value = '';
    loadSubjects();
  };

  const delSubject = (id: number) => {
    const s = subjects.find(x => x.id === id);
    setConfirmState({
      title: 'Delete subject?',
      message: `This removes "${s?.name}" along with all of its planned and logged sessions. This can't be undone.`,
      onConfirm: async () => {
        setConfirmState(null);
        if (timerState !== 'idle' && selectedSubject === id) await stop();
        await db.deleteSubject(id);
        await loadSubjects();
        loadTodaysSessions(); loadTodaysPlanned();
        if (view === 'schedule') loadPlanned();
        if (view === 'stats') loadStats();
      },
    });
  };

  const updateColor = async (id: number, color: string) => {
    await db.updateSubjectColor({ id, color });
    loadSubjects();
  };

  const openColorPicker = (color: string, onConfirm: (c: string) => void) => {
    setColorPickerTarget({ color, onConfirm });
  };

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addingDay || !planForm.subjectId) return;
    await db.createPlannedSession({
      subjectId: Number(planForm.subjectId),
      date: addingDay.toISOString(),
      startTime: planForm.startTime,
      plannedDuration: Number(planForm.duration),
      topic: planForm.topic || undefined,
    });
    setAddingDay(null);
    setPlanForm({ subjectId: '', startTime: '09:00', duration: '60', topic: '' });
    loadPlanned(); loadTodaysPlanned();
  };

  const delPlan = async (id: number) => {
    await db.deletePlannedSession(id);
    loadPlanned(); loadTodaysPlanned();
  };

  const updateGoal = async (goal: number) => {
    const s = await db.updateSettings({ dailyStudyGoal: goal });
    setSettings(s);
  };

  const updatePomoSetting = async (key: 'pomodoroWorkMin' | 'pomodoroShortBreakMin' | 'pomodoroLongBreakMin' | 'pomodoroSessionsUntilLongBreak', value: number) => {
    const s = await db.updateSettings({ [key]: value });
    setSettings(s);
  };

  const playAlarm = useCallback((kind: 'work-done' | 'break-done') => {
    const ctx = getAudioCtx(audioCtxRef);
    if (!ctx) return;
    const now = ctx.currentTime;
    if (kind === 'work-done') {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => beep(ctx, f, now + i * 0.14, 0.22, 'square', 0.18));
      beep(ctx, 1318.5, now + notes.length * 0.14, 0.35, 'square', 0.2);
    } else {
      const notes = [392, 349.2, 311.1, 261.6];
      notes.forEach((f, i) => beep(ctx, f, now + i * 0.28, 0.5, 'sawtooth', 0.15));
    }
  }, []);

  const enterPomoPhase = useCallback((phase: PomoPhase, autoStart: boolean) => {
    setPomoPhase(phase);
    setPomoQuote(randomQuote(phase));
    const dur = pomoDurationMs(phase, settings);
    if (autoStart) {
      pomoRefs.current.targetEnd = Date.now() + dur;
      setPomoRemainingMs(dur);
      setPomoState('RUNNING');
    } else {
      setPomoRemainingMs(dur);
      setPomoState('IDLE');
    }
  }, [settings]);

  const advanceAfterWork = useCallback(() => {
    const sessionsUntilLong = settings?.pomodoroSessionsUntilLongBreak ?? 4;
    const nextCount = pomoWorkCount + 1;
    if (nextCount >= sessionsUntilLong) {
      setPomoWorkCount(0);
      enterPomoPhase('LONG_BREAK', true);
    } else {
      setPomoWorkCount(nextCount);
      enterPomoPhase('SHORT_BREAK', true);
    }
  }, [settings, pomoWorkCount, enterPomoPhase]);

  const completePomoPhase = useCallback(async () => {
    if (pomoPhase === 'WORK') {
      playAlarm('work-done');
      if (pomoSessionId !== null) {
        const mins = Math.round(pomoDurationMs('WORK', settings) / 60000);
        await db.stopSession({ id: pomoSessionId, endTime: new Date(), actualDuration: mins, notes: '🍅 Pomodoro' });
        loadTodaysSessions();
      }
      setPomoSessionId(null);
      advanceAfterWork();
    } else {
      playAlarm('break-done');
      enterPomoPhase('WORK', false);
    }
  }, [pomoPhase, pomoSessionId, settings, playAlarm, advanceAfterWork, enterPomoPhase]);

  useEffect(() => { completePomoPhaseRef.current = completePomoPhase; }, [completePomoPhase]);

  const pomoStart = useCallback(async () => {
    if (pomoPhase === 'WORK') {
      if (!selectedSubject) return;
      const s = await db.startSession({ subjectId: selectedSubject, startTime: new Date() });
      setPomoSessionId(s.id);
    }
    const dur = pomoDurationMs(pomoPhase, settings);
    pomoRefs.current.targetEnd = Date.now() + dur;
    setPomoRemainingMs(dur);
    setPomoState('RUNNING');
  }, [pomoPhase, selectedSubject, settings]);

  const pomoPause = useCallback(() => {
    pomoRefs.current.pausedRemaining = Math.max(0, pomoRefs.current.targetEnd - Date.now());
    setPomoState('PAUSED');
  }, []);

  const pomoResume = useCallback(() => {
    pomoRefs.current.targetEnd = Date.now() + pomoRefs.current.pausedRemaining;
    setPomoState('RUNNING');
  }, []);

  const pomoStop = useCallback(async () => {
    if (pomoPhase === 'WORK' && pomoSessionId !== null) {
      const dur = pomoDurationMs('WORK', settings);
      const remaining = pomoState === 'PAUSED' ? pomoRefs.current.pausedRemaining : Math.max(0, pomoRefs.current.targetEnd - Date.now());
      const elapsedMin = Math.max(1, Math.round((dur - remaining) / 60000));
      await db.stopSession({ id: pomoSessionId, endTime: new Date(), actualDuration: elapsedMin, notes: '🍅 Pomodoro (stopped early)' });
      loadTodaysSessions();
    }
    setPomoSessionId(null);
    setPomoWorkCount(0);
    enterPomoPhase('WORK', false);
  }, [pomoPhase, pomoSessionId, pomoState, settings, enterPomoPhase]);

  const pomoSkip = useCallback(async () => {
    if (pomoPhase === 'WORK') {
      if (pomoSessionId !== null) {
        const dur = pomoDurationMs('WORK', settings);
        const remaining = pomoState === 'PAUSED' ? pomoRefs.current.pausedRemaining : Math.max(0, pomoRefs.current.targetEnd - Date.now());
        const elapsedMin = Math.max(1, Math.round((dur - remaining) / 60000));
        await db.stopSession({ id: pomoSessionId, endTime: new Date(), actualDuration: elapsedMin, notes: '🍅 Pomodoro (skipped)' });
        loadTodaysSessions();
      }
      setPomoSessionId(null);
      advanceAfterWork();
    } else {
      enterPomoPhase('WORK', false);
    }
  }, [pomoPhase, pomoSessionId, pomoState, settings, advanceAfterWork, enterPomoPhase]);

  const saveTimetable = async () => {
    if (!timetableForm.title.trim()) return;
    const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
    const startMin = toMin(timetableForm.startHour);
    const endMin = toMin(timetableForm.endHour);
    const slotMinutes = Math.max(5, Number(timetableForm.slotMinutes) || 60);
    if (endMin <= startMin) return;
    if (timetableModal?.mode === 'edit' && activeTimetableId !== null) {
      await db.updateTimetable({ id: activeTimetableId, title: timetableForm.title, startHour: startMin, endHour: endMin, slotMinutes });
    } else {
      const t = await db.createTimetable({ title: timetableForm.title, startHour: startMin, endHour: endMin, slotMinutes });
      setActiveTimetableId(t.id);
    }
    setTimetableModal(null);
    loadTimetables();
  };

  const deleteTimetable = () => {
    const t = timetables.find(x => x.id === activeTimetableId);
    if (!t) return;
    setConfirmState({
      title: 'Delete timetable?',
      message: `This removes "${t.title}" and every block on it. This can't be undone.`,
      onConfirm: async () => {
        setConfirmState(null);
        await db.deleteTimetable(t.id);
        setActiveTimetableId(null);
        await loadTimetables();
      },
    });
  };

  const saveCategory = async () => {
    if (!newCategoryForm.name.trim()) return;
    await db.createTimetableCategory({ name: newCategoryForm.name, color: newCategoryForm.color });
    setNewCategoryForm({ name: '', color: '#3b82f6' });
    loadTimetableCategories();
  };

  const updateCategoryColor = async (id: number, color: string) => {
    await db.updateTimetableCategory({ id, color });
    loadTimetableCategories();
  };

  const deleteCategory = (id: number) => {
    const cat = timetableCategories.find(c => c.id === id);
    setConfirmState({
      title: 'Delete category?',
      message: `This removes "${cat?.name}" and any blocks using it, across all your timetables. This can't be undone.`,
      onConfirm: async () => {
        setConfirmState(null);
        await db.deleteTimetableCategory(id);
        loadTimetableCategories();
        if (activeTimetableId !== null) loadTimetableBlocks(activeTimetableId);
      },
    });
  };

  const openAddBlock = (dayOfWeek: number, startTime: string = '09:00') => {
    const defaultSlot = timetables.find(t => t.id === activeTimetableId)?.slotMinutes ?? 60;
    setBlockForm({ categoryId: timetableCategories[0] ? String(timetableCategories[0].id) : '', titleMode: 'free', subjectId: '', title: '', startTime, duration: String(defaultSlot), room: '', notes: '' });
    setBlockModal({ editingId: null, dayOfWeek });
  };

  const openEditBlock = (b: any) => {
    setBlockForm({
      categoryId: String(b.categoryId), titleMode: b.subjectId ? 'subject' : 'free', subjectId: b.subjectId ? String(b.subjectId) : '',
      title: b.title, startTime: b.startTime, duration: String(b.durationMin),
      room: b.room || '', notes: b.notes || '',
    });
    setBlockModal({ editingId: b.id, dayOfWeek: b.dayOfWeek });
  };

  const saveBlock = async () => {
    const linkedSubject = blockForm.titleMode === 'subject' ? subjects.find(s => s.id === Number(blockForm.subjectId)) : null;
    const title = blockForm.titleMode === 'subject' ? linkedSubject?.name || '' : blockForm.title.trim();
    if (!blockModal || activeTimetableId === null || !blockForm.categoryId || !title) return;
    const payload = {
      timetableId: activeTimetableId,
      categoryId: Number(blockForm.categoryId),
      subjectId: linkedSubject ? linkedSubject.id : null,
      dayOfWeek: blockModal.dayOfWeek,
      title,
      startTime: blockForm.startTime,
      durationMin: Number(blockForm.duration),
      room: blockForm.room.trim() ? blockForm.room : null,
      notes: blockForm.notes.trim() ? blockForm.notes : null,
    };
    if (blockModal.editingId !== null) {
      await db.updateTimetableBlock({ id: blockModal.editingId, ...payload });
    } else {
      await db.createTimetableBlock(payload);
    }
    setBlockModal(null);
    loadTimetableBlocks(activeTimetableId);
  };

  const deleteBlock = async (id: number) => {
    if (activeTimetableId === null) return;
    await db.deleteTimetableBlock(id);
    loadTimetableBlocks(activeTimetableId);
  };

  const exportData = async () => {
    const result = await db.exportData();
    if (result.success) {
      setExportStatus({ ok: true, message: `Saved to ${result.path}` });
    } else if (!result.canceled) {
      setExportStatus({ ok: false, message: result.error || 'Export failed.' });
    } else {
      return;
    }
    setTimeout(() => setExportStatus(null), 6000);
  };

  const importData = () => {
    setConfirmState({
      title: 'Import backup?',
      message: 'This replaces everything currently in the app — subjects, timetables, planned sessions, logged sessions, and settings — with the contents of the file you choose. This cannot be undone.',
      confirmLabel: 'Choose File',
      onConfirm: async () => {
        setConfirmState(null);
        const result = await db.importData();
        if (result.success) {
          setTimerState('idle'); setSessionId(null); setStartTime(0); setPausedMs(0); setPauseStart(0); setElapsed(0); setStopNotes('');
          await init();
          if (view === 'schedule') loadPlanned();
          if (view === 'stats') loadStats();
          const c = result.counts;
          setExportStatus({ ok: true, message: c ? `Imported ${c.subjects} subjects, ${c.loggedSessions} logged sessions, ${c.timetables ?? 0} timetables.` : 'Import complete.' });
        } else if (!result.canceled) {
          setExportStatus({ ok: false, message: result.error || 'Import failed.' });
        } else {
          return;
        }
        setTimeout(() => setExportStatus(null), 6000);
      },
    });
  };

  const totalMin = todaysSessions.reduce((sum, s) => sum + (s.actualDuration || 0), 0);
  const wk = weekDates(weekOffset);
  const weekLabel = `${wk[0].toLocaleDateString('en-US',{month:'short',day:'numeric'})} – ${wk[6].toLocaleDateString('en-US',{month:'short',day:'numeric'})}`;

  const nav = (id: View, Icon: React.FC<{ size?: number }>) => (
    <button
      key={id}
      onClick={() => setView(id)}
      title={navLabels[id]}
      style={{
        width: 44, height: 44, borderRadius: 12, border: 'none', cursor: 'pointer',
        background: view === id ? C.blue : 'transparent',
        color: view === id ? '#fff' : C.textSecondary,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        transition: 'background .15s, color .15s',
      }}
      onMouseEnter={e => { if (view !== id) e.currentTarget.style.background = C.surfaceHover; }}
      onMouseLeave={e => { if (view !== id) e.currentTarget.style.background = 'transparent'; }}
    >
      <Icon size={20} />
    </button>
  );

  const Dashboard = () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24, maxWidth: 640, margin: '0 auto' }}>
      <Card style={{ padding: '40px 32px', textAlign: 'center' }}>
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 1, marginBottom: 10 }}>Subject</label>
          <select value={selectedSubject ?? ''} onChange={e => setSelectedSubject(e.target.value ? Number(e.target.value) : null)}
            disabled={timerState !== 'idle'}
            style={{ padding: '10px 14px', fontSize: 15, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, minWidth: 220, cursor: 'pointer' }}>
            <option value="">Select subject</option>
            {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </div>

        <div style={{ fontSize: 64, fontWeight: 800, fontFamily: 'SF Mono, ui-monospace, monospace', color: timerState === 'running' ? C.green : timerState === 'paused' ? C.amber : C.text, letterSpacing: -2, marginBottom: 24 }}>
          {fmtTimer(elapsed)}
        </div>

        <div style={{ display: 'flex', gap: 12, justifyContent: 'center' }}>
          {timerState === 'idle' && (
            <button onClick={start} disabled={!selectedSubject} style={{ padding: '14px 36px', fontSize: 16, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.green, color: '#000', opacity: selectedSubject ? 1 : 0.4 }}>Start</button>
          )}
          {timerState === 'running' && (
            <>
              <button onClick={pause} style={{ padding: '14px 28px', fontSize: 16, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.amber, color: '#000' }}>Pause</button>
              <button onClick={stop} style={{ padding: '14px 28px', fontSize: 16, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.red, color: '#fff' }}>Stop</button>
            </>
          )}
          {timerState === 'paused' && (
            <>
              <button onClick={resume} style={{ padding: '14px 28px', fontSize: 16, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.green, color: '#000' }}>Resume</button>
              <button onClick={stop} style={{ padding: '14px 28px', fontSize: 16, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.red, color: '#fff' }}>Stop</button>
            </>
          )}
        </div>

        {timerState !== 'idle' && (
          <div style={{ marginTop: 16 }}>
            <input dir="auto" value={stopNotes} onChange={e => setStopNotes(e.target.value)} placeholder="Session notes (optional)"
              style={{ padding: '8px 12px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, width: '100%', maxWidth: 300 }} />
          </div>
        )}

        <div style={{ marginTop: 12, fontSize: 11, color: C.muted }}>
          Shortcuts: Space = {timerState === 'running' ? 'Pause' : timerState === 'paused' ? 'Resume' : 'Start'} · Esc = Stop
        </div>
      </Card>

      <div style={{ display: 'flex', gap: 12, alignItems: 'stretch' }}>
        <Card style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Total Today</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.blue }}>{fmtDur(totalMin)}</div>
        </Card>
        <Card style={{ flex: 1, padding: 20, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 6 }}>Sessions</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: C.green }}>{todaysSessions.length}</div>
        </Card>
        <Card style={{ padding: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ProgressRing value={totalMin} max={settings?.dailyStudyGoal || 120} size={100} stroke={8} />
        </Card>
      </div>

      <div>
        <h3 style={{ fontSize: 14, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 }}>Today's Plan</h3>
        {todaysPlanned.length === 0 ? (
          <div style={{ padding: 28, textAlign: 'center', color: C.muted, border: `1px dashed ${C.border}`, borderRadius: 14 }}>Nothing planned for today. Head to the schedule to add sessions.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {todaysPlanned.map(p => {
              const sub = subjects.find(x => x.id === p.subjectId);
              return (
                <Card key={p.id} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: sub?.color || C.muted, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{sub?.name || 'Unknown'}</div>
                    <div style={{ fontSize: 12, color: C.textSecondary, marginTop: 2 }}>
                      {p.startTime} · {fmtDur(p.plannedDuration)}
                      {p.topic ? ` · ${p.topic}` : ''}
                    </div>
                  </div>
                  {timerState === 'idle' && (
                    <button onClick={() => { setSelectedSubject(p.subjectId); setView('dashboard'); }}
                      style={{ padding: '6px 14px', borderRadius: 8, border: 'none', background: C.blue + '20', color: C.blue, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>
                      Select
                    </button>
                  )}
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 style={{ fontSize: 14, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12 }}>Completed</h3>
        {todaysSessions.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: C.muted, border: `1px dashed ${C.border}`, borderRadius: 14 }}>No sessions yet. Start studying!</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {todaysSessions.map(s => {
              const sub = subjects.find(x => x.id === s.subjectId);
              return (
                <Card key={s.id} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ width: 10, height: 10, borderRadius: '50%', background: sub?.color || C.muted, flexShrink: 0 }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 15 }}>{sub?.name || 'Unknown'}</div>
                    <div style={{ fontSize: 12, color: C.textSecondary, marginTop: 2 }}>
                      {new Date(s.startTime).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}
                      {s.endTime && ` → ${new Date(s.endTime).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'})}`}
                    </div>
                    {s.notes && <div style={{ fontSize: 12, color: C.muted, marginTop: 2, fontStyle: 'italic' }}>{s.notes}</div>}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 15 }}>{s.actualDuration ? fmtDur(s.actualDuration) : '…'}</div>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const Schedule = () => (
    <div style={{ maxWidth: 960, margin: '0 auto' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <h2 style={{ fontSize: 22, fontWeight: 800 }}>Weekly Schedule</h2>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button onClick={() => setWeekOffset(o => o - 1)} style={{ width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.text, cursor: 'pointer', fontSize: 16 }}>‹</button>
          <span style={{ fontSize: 14, fontWeight: 600, color: C.textSecondary, minWidth: 140, textAlign: 'center' }}>{weekLabel}</span>
          <button onClick={() => setWeekOffset(o => o + 1)} style={{ width: 32, height: 32, borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.text, cursor: 'pointer', fontSize: 16 }}>›</button>
          <button onClick={() => setWeekOffset(0)} style={{ marginLeft: 8, padding: '6px 14px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.surface, color: C.textSecondary, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>Today</button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 10 }}>
        {wk.map((d, i) => {
          const isToday = sameDay(d, new Date());
          const dayPlans = planned.filter(p => sameDay(new Date(p.date), d)).sort((a,b) => a.startTime.localeCompare(b.startTime));
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ textAlign: 'center', padding: '10px 0', borderRadius: 10, background: isToday ? C.blue : 'transparent', color: isToday ? '#fff' : C.textSecondary, fontSize: 12, fontWeight: 700 }}>
                <div>{d.toLocaleDateString('en-US', { weekday: 'narrow' })}</div>
                <div style={{ fontSize: 18, marginTop: 2, color: isToday ? '#fff' : C.text }}>{d.getDate()}</div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minHeight: 120 }}>
                {dayPlans.map(p => {
                  const sub = subjects.find(x => x.id === p.subjectId);
                  return (
                    <div key={p.id} style={{ padding: '8px 10px', borderRadius: 8, background: `${sub?.color || C.blue}18`, border: `1px solid ${sub?.color || C.blue}30`, fontSize: 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: sub?.color || C.blue, flexShrink: 0 }} />
                        <span style={{ fontWeight: 600, color: C.text }}>{sub?.name}</span>
                      </div>
                      <div style={{ color: C.textSecondary, fontSize: 11, paddingLeft: 14 }}>{p.startTime} · {fmtDur(p.plannedDuration)}</div>
                      {p.topic && <div style={{ color: C.muted, fontSize: 11, paddingLeft: 14, marginTop: 2 }}>{p.topic}</div>}
                      <button onClick={() => delPlan(p.id)} style={{ marginTop: 4, marginLeft: 14, fontSize: 10, color: C.red, background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}>Remove</button>
                    </div>
                  );
                })}
                <button onClick={() => { setAddingDay(d); setPlanForm({...planForm, subjectId: String(selectedSubject || '')}); }}
                  style={{ padding: '8px', borderRadius: 8, border: `1px dashed ${C.border}`, background: 'transparent', color: C.muted, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                  + Add
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {addingDay && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50 }}>
          <Card style={{ padding: 28, width: 360 }}>
            <h3 style={{ marginBottom: 16, fontSize: 18, fontWeight: 700 }}>Plan for {addingDay.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}</h3>
            <form onSubmit={createPlan} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <select value={planForm.subjectId} onChange={e => setPlanForm({...planForm, subjectId: e.target.value})} required
                style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }}>
                <option value="">Select subject</option>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <div style={{ display: 'flex', gap: 10 }}>
                <input type="time" value={planForm.startTime} onChange={e => setPlanForm({...planForm, startTime: e.target.value})} required
                  style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
                <input type="number" min={5} step={5} value={planForm.duration} onChange={e => setPlanForm({...planForm, duration: e.target.value})} required
                  style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
              </div>
              <input dir="auto" placeholder="Topic (optional)" value={planForm.topic} onChange={e => setPlanForm({...planForm, topic: e.target.value})}
                style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
              <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                <button type="button" onClick={() => setAddingDay(null)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
                <button type="submit" style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save</button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );

  const SubjectsView = () => (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 20 }}>Subjects</h2>
      <form onSubmit={addSubject} style={{ display: 'flex', gap: 10, marginBottom: 24 }}>
        <input dir="auto" name="name" placeholder="New subject name" required
          style={{ flex: 1, padding: '12px 14px', borderRadius: 12, border: `1px solid ${C.border}`, background: C.surface, color: C.text, fontSize: 15, outline: 'none' }} />
        <button type="submit" style={{ padding: '12px 24px', borderRadius: 12, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 15 }}>Add</button>
      </form>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {subjects.map(s => (
          <Card key={s.id} style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <button type="button" onClick={() => openColorPicker(s.color, (c) => updateColor(s.id, c))}
              style={{ width: 28, height: 28, borderRadius: '50%', border: `1px solid ${C.border}`, padding: 0, background: s.color, cursor: 'pointer', flexShrink: 0 }} />
            <div style={{ flex: 1, fontWeight: 600, fontSize: 16 }}>{s.name}</div>
            <button onClick={() => delSubject(s.id)} style={{ padding: '6px 14px', borderRadius: 8, border: 'none', background: C.red + '18', color: C.red, fontWeight: 700, cursor: 'pointer', fontSize: 12 }}>Delete</button>
          </Card>
        ))}
      </div>
    </div>
  );

  const StatsView = () => {
    const maxDay = Math.max(...weeklyStats.map(s => s.total || 0), 1);
    const totalWeek = weeklyStats.reduce((sum, s) => sum + (s.total || 0), 0);
    const totalSessions = subjectStats.reduce((sum, s) => sum + s.count, 0);

    return (
      <div style={{ maxWidth: 720, margin: '0 auto' }}>
        <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 24 }}>Statistics</h2>

        <div style={{ display: 'flex', gap: 12, marginBottom: 28 }}>
          <Card style={{ flex: 1, padding: 24, textAlign: 'center' }}>
            <div style={{ fontSize: 36, fontWeight: 800, color: C.amber }}>{streak}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>Day Streak</div>
          </Card>
          <Card style={{ flex: 1, padding: 24, textAlign: 'center' }}>
            <div style={{ fontSize: 36, fontWeight: 800, color: C.blue }}>{fmtDur(totalWeek)}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>Last 7 Days</div>
          </Card>
          <Card style={{ flex: 1, padding: 24, textAlign: 'center' }}>
            <div style={{ fontSize: 36, fontWeight: 800, color: C.green }}>{totalSessions}</div>
            <div style={{ fontSize: 12, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>Total Sessions</div>
          </Card>
        </div>

        <Card style={{ padding: 24, marginBottom: 28 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 20 }}>Last 7 Days</h3>
          {weeklyStats.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: C.muted }}>No data yet. Complete some sessions to see your weekly progress.</div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 10, height: 180, paddingBottom: 24 }}>
              {weeklyStats.map((s, i) => {
                const pct = ((s.total || 0) / maxDay) * 100;
                return (
                  <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, height: '100%', justifyContent: 'flex-end' }}>
                    <span style={{ fontSize: 11, fontWeight: 600, color: C.textSecondary }}>{fmtDur(s.total || 0)}</span>
                    <div style={{ width: '100%', height: `${Math.max(pct, 4)}%`, background: C.blue, borderRadius: 6, minHeight: 4, transition: 'height 0.3s' }} />
                    <span style={{ fontSize: 11, fontWeight: 700, color: C.text }}>{dayLabel(s.day)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card style={{ padding: 24 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 20 }}>By Subject</h3>
          {subjectStats.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: C.muted }}>No completed sessions yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              {subjectStats.map(s => {
                const sub = subjects.find(x => x.id === s.subject_id);
                const maxSub = Math.max(...subjectStats.map(x => x.total), 1);
                const pct = (s.total / maxSub) * 100;
                return (
                  <div key={s.subject_id}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 10, height: 10, borderRadius: '50%', background: sub?.color || C.blue }} />
                        <span style={{ fontWeight: 600, fontSize: 14 }}>{sub?.name || 'Unknown'}</span>
                      </div>
                      <div style={{ fontSize: 13, color: C.textSecondary }}>
                        {fmtDur(s.total)} · {s.count} session{s.count !== 1 ? 's' : ''}
                      </div>
                    </div>
                    <div style={{ width: '100%', height: 8, background: C.border, borderRadius: 4, overflow: 'hidden' }}>
                      <div style={{ width: `${pct}%`, height: '100%', background: sub?.color || C.blue, borderRadius: 4, transition: 'width 0.4s' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    );
  };

  const PomodoroView = () => {
    const phaseMeta: Record<PomoPhase, { label: string; emoji: string; color: string }> = {
      WORK: { label: 'Focus Time', emoji: '🍅', color: C.red },
      SHORT_BREAK: { label: 'Short Break', emoji: '☕', color: C.green },
      LONG_BREAK: { label: 'Long Break', emoji: '🏖️', color: C.blue },
    };
    const meta = phaseMeta[pomoPhase];
    const totalDur = pomoDurationMs(pomoPhase, settings);
    const isUrgent = pomoPhase === 'WORK' && pomoState === 'RUNNING' && totalDur > 0 && pomoRemainingMs / totalDur < 0.15;
    const mood: MascotMood =
      pomoState === 'PAUSED' ? 'paused'
      : pomoState === 'IDLE' && pomoPhase === 'WORK' ? 'idle'
      : pomoPhase === 'WORK' ? (isUrgent ? 'panic' : 'focus')
      : pomoPhase === 'SHORT_BREAK' ? 'chill'
      : 'vacation';
    const sessionsPerCycle = settings?.pomodoroSessionsUntilLongBreak ?? 4;

    return (
      <div style={{ maxWidth: 560, margin: '0 auto' }}>
        <style>{`
          @keyframes pomoBreathe { 0%,100% { transform: scale(1); } 50% { transform: scale(1.04); } }
          @keyframes pomoShake { 0%,100% { transform: translateX(0) rotate(0deg); } 25% { transform: translateX(-3px) rotate(-2deg); } 75% { transform: translateX(3px) rotate(2deg); } }
          @keyframes pomoFloat { 0% { transform: translateY(0); opacity: 0.8; } 100% { transform: translateY(-14px); opacity: 0; } }
        `}</style>
        <Card style={{ padding: '36px 32px', textAlign: 'center' }}>
          <div style={{ fontSize: 13, fontWeight: 800, letterSpacing: 1.5, textTransform: 'uppercase', color: meta.color, marginBottom: 8 }}>
            {meta.emoji} {meta.label}
          </div>

          <div style={{ margin: '12px 0 8px', display: 'inline-block', animation: isUrgent ? 'pomoShake 0.4s infinite' : 'pomoBreathe 2.4s ease-in-out infinite' }}>
            <TomatoMascot mood={mood} size={110} />
          </div>

          <p style={{ fontSize: 13, color: C.textSecondary, fontStyle: 'italic', minHeight: 18, marginBottom: 18 }}>{pomoQuote}</p>

          <div style={{ fontSize: 58, fontWeight: 800, fontFamily: 'SF Mono, ui-monospace, monospace', letterSpacing: -1.5, color: isUrgent ? C.red : C.text, marginBottom: 20 }}>
            {fmtPomo(Math.max(0, pomoRemainingMs))}
          </div>

          {pomoPhase === 'WORK' && pomoState === 'IDLE' && (
            <div style={{ marginBottom: 18 }}>
              <select value={selectedSubject ?? ''} onChange={e => setSelectedSubject(e.target.value ? Number(e.target.value) : null)}
                style={{ padding: '10px 14px', fontSize: 15, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, minWidth: 220, cursor: 'pointer' }}>
                <option value="">Select subject</option>
                {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
          )}

          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            {pomoState === 'IDLE' && (
              <button onClick={pomoStart} disabled={pomoPhase === 'WORK' && !selectedSubject}
                style={{ padding: '14px 32px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: meta.color, color: pomoPhase === 'LONG_BREAK' ? '#fff' : '#000', opacity: (pomoPhase === 'WORK' && !selectedSubject) ? 0.4 : 1 }}>
                {pomoPhase === 'WORK' ? 'Start Grinding' : 'Start Chilling'}
              </button>
            )}
            {pomoState === 'RUNNING' && (
              <>
                <button onClick={pomoPause} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.amber, color: '#000' }}>Pause</button>
                <button onClick={pomoSkip} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: `1px solid ${C.border}`, cursor: 'pointer', background: 'transparent', color: C.textSecondary }}>Skip</button>
                <button onClick={pomoStop} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.red, color: '#fff' }}>Bail Out</button>
              </>
            )}
            {pomoState === 'PAUSED' && (
              <>
                <button onClick={pomoResume} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.green, color: '#000' }}>Resume</button>
                <button onClick={pomoSkip} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: `1px solid ${C.border}`, cursor: 'pointer', background: 'transparent', color: C.textSecondary }}>Skip</button>
                <button onClick={pomoStop} style={{ padding: '14px 26px', fontSize: 15, fontWeight: 700, borderRadius: 12, border: 'none', cursor: 'pointer', background: C.red, color: '#fff' }}>Bail Out</button>
              </>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: 24 }}>
            {Array.from({ length: sessionsPerCycle }).map((_, i) => (
              <span key={i} style={{ width: 10, height: 10, borderRadius: '50%', background: i < pomoWorkCount ? C.red : C.border, transition: 'background 0.3s' }} />
            ))}
          </div>
          <div style={{ fontSize: 11, color: C.muted, marginTop: 8 }}>
            {pomoWorkCount} / {sessionsPerCycle} tomatoes toward a long break
          </div>
        </Card>
      </div>
    );
  };

  const TIMETABLE_DAYS = ['Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday'];
  const TIMETABLE_DAYS_SHORT = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'];

  const TimetableModal = () => (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
      <Card style={{ padding: 28, width: 360 }}>
        <h3 style={{ marginBottom: 16, fontSize: 18, fontWeight: 700 }}>{timetableModal?.mode === 'edit' ? 'Edit Timetable' : 'New Timetable'}</h3>
        <form onSubmit={e => { e.preventDefault(); saveTimetable(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <input dir="auto" placeholder="Title (e.g. Fall 2026)" required value={timetableForm.title} onChange={e => setTimetableForm({ ...timetableForm, title: e.target.value })}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
          <div style={{ display: 'flex', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>Start time</label>
              <input type="time" required value={timetableForm.startHour} onChange={e => setTimetableForm({ ...timetableForm, startHour: e.target.value })}
                style={{ width: '100%', padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, boxSizing: 'border-box' }} />
            </div>
            <div style={{ flex: 1 }}>
              <label style={{ display: 'block', fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>End time</label>
              <input type="time" required value={timetableForm.endHour} onChange={e => setTimetableForm({ ...timetableForm, endHour: e.target.value })}
                style={{ width: '100%', padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, boxSizing: 'border-box' }} />
            </div>
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 11, color: C.textSecondary, marginBottom: 4 }}>Session length (min) — how far the grid moves per click</label>
            <input type="number" min={5} step={5} required value={timetableForm.slotMinutes} onChange={e => setTimetableForm({ ...timetableForm, slotMinutes: e.target.value })}
              style={{ width: '100%', padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, boxSizing: 'border-box' }} />
          </div>
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            <button type="button" onClick={() => setTimetableModal(null)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
            <button type="submit" style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save</button>
          </div>
        </form>
      </Card>
    </div>
  );

  const CategoryManagerModal = () => (
    <div onClick={() => setShowCategoryManager(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
      <div onClick={e => e.stopPropagation()}>
        <Card style={{ padding: 28, width: 380 }}>
          <h3 style={{ marginBottom: 16, fontSize: 18, fontWeight: 700 }}>Categories</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 18, maxHeight: 240, overflowY: 'auto' }}>
            {timetableCategories.length === 0 && <p style={{ fontSize: 13, color: C.muted }}>No categories yet. Add one below.</p>}
            {timetableCategories.map(c => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: C.bg, borderRadius: 10 }}>
                <button type="button" onClick={() => openColorPicker(c.color, (col) => updateCategoryColor(c.id, col))}
                  style={{ width: 24, height: 24, borderRadius: '50%', border: `1px solid ${C.border}`, padding: 0, background: c.color, cursor: 'pointer', flexShrink: 0 }} />
                <div style={{ flex: 1, fontSize: 14, fontWeight: 600 }}>{c.name}</div>
                <button onClick={() => deleteCategory(c.id)} style={{ background: 'none', border: 'none', color: C.red, cursor: 'pointer', fontSize: 16 }}>×</button>
              </div>
            ))}
          </div>
          <form onSubmit={e => { e.preventDefault(); saveCategory(); }} style={{ display: 'flex', gap: 8 }}>
            <button type="button" onClick={() => openColorPicker(newCategoryForm.color, (col) => setNewCategoryForm(f => ({ ...f, color: col })))}
              style={{ width: 40, height: 40, borderRadius: 10, border: `1px solid ${C.border}`, padding: 0, background: newCategoryForm.color, cursor: 'pointer', flexShrink: 0 }} />
            <input dir="auto" placeholder="Category name" required value={newCategoryForm.name} onChange={e => setNewCategoryForm({ ...newCategoryForm, name: e.target.value })}
              style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
            <button type="submit" style={{ padding: '0 16px', borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Add</button>
          </form>
          <button onClick={() => setShowCategoryManager(false)} style={{ marginTop: 16, width: '100%', padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Close</button>
        </Card>
      </div>
    </div>
  );

  const BlockModal = () => (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60 }}>
      <Card style={{ padding: 28, width: 380 }}>
        <h3 style={{ marginBottom: 16, fontSize: 18, fontWeight: 700 }}>
          {blockModal?.editingId ? 'Edit Block' : `Add Block — ${TIMETABLE_DAYS[blockModal?.dayOfWeek ?? 0]}`}
        </h3>
        <form onSubmit={e => { e.preventDefault(); saveBlock(); }} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <select required value={blockForm.titleMode} onChange={e => {
            const titleMode = e.target.value as 'free' | 'subject';
            setBlockForm({ ...blockForm, titleMode, subjectId: '', title: '' });
          }}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }}>
            <option value="free">Free title</option>
            <option value="subject">Subject title</option>
          </select>
          {blockForm.titleMode === 'free' ? (
            <input dir="auto" placeholder="Title (e.g. Study session)" required value={blockForm.title} onChange={e => setBlockForm({ ...blockForm, title: e.target.value })}
              style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
          ) : (
            <select required value={blockForm.subjectId} onChange={e => {
              const subjectId = e.target.value;
              const subject = subjects.find(s => s.id === Number(subjectId));
              setBlockForm({ ...blockForm, subjectId, title: subject?.name || '' });
            }}
              style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }}>
              <option value="">Select subject</option>
              {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <select value={blockModal?.dayOfWeek} onChange={e => setBlockModal(m => m ? { ...m, dayOfWeek: Number(e.target.value) } : m)}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }}>
            {TIMETABLE_DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
          </select>
          <select required value={blockForm.categoryId} onChange={e => setBlockForm({ ...blockForm, categoryId: e.target.value })}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }}>
            <option value="">Select category</option>
            {timetableCategories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {timetableCategories.length === 0 && (
            <p style={{ fontSize: 12, color: C.amber, margin: 0 }}>No categories yet — add one from "Categories" first.</p>
          )}
          <div style={{ display: 'flex', gap: 10 }}>
            <input type="time" required value={blockForm.startTime} onChange={e => setBlockForm({ ...blockForm, startTime: e.target.value })}
              style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
            <input type="number" min={5} step={5} required placeholder="Minutes" value={blockForm.duration} onChange={e => setBlockForm({ ...blockForm, duration: e.target.value })}
              style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
          </div>
          <input dir="auto" placeholder="Room (optional)" value={blockForm.room} onChange={e => setBlockForm({ ...blockForm, room: e.target.value })}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
          <input dir="auto" placeholder="Notes (optional)" value={blockForm.notes} onChange={e => setBlockForm({ ...blockForm, notes: e.target.value })}
            style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
          <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
            {blockModal?.editingId && (
              <button type="button" onClick={() => { deleteBlock(blockModal.editingId!); setBlockModal(null); }}
                style={{ padding: '10px 14px', borderRadius: 10, border: 'none', background: C.red + '20', color: C.red, cursor: 'pointer', fontWeight: 700 }}>Delete</button>
            )}
            <button type="button" onClick={() => setBlockModal(null)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
            <button type="submit" style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save</button>
          </div>
        </form>
      </Card>
    </div>
  );

  const TimetableView = () => {
    const activeTimetable = timetables.find(t => t.id === activeTimetableId);
    const startHour = activeTimetable?.startHour ?? 480; // minutes since midnight
    const endHour = activeTimetable?.endHour ?? 1200;
    const slotMin = activeTimetable?.slotMinutes ?? 60;
    const totalMinutes = Math.max(slotMin, endHour - startHour);
    const slotStarts: number[] = [];
    for (let m = 0; m < totalMinutes; m += slotMin) slotStarts.push(m);
    const gridHeight = totalMinutes;

    if (timetables.length === 0) {
      return (
        <div style={{ maxWidth: 480, margin: '80px auto', textAlign: 'center' }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 10 }}>No timetables yet</h2>
          <p style={{ fontSize: 14, color: C.textSecondary, marginBottom: 20 }}>Create one for each semester, then fill it with your lectures.</p>
          <button onClick={() => { setTimetableForm({ title: '', startHour: '08:00', endHour: '20:00', slotMinutes: '60' }); setTimetableModal({ mode: 'create' }); }}
            style={{ padding: '12px 24px', borderRadius: 12, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 15 }}>
            + New Timetable
          </button>
          {timetableModal && TimetableModal()}
        </div>
      );
    }

    return (
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <select value={activeTimetableId ?? ''} onChange={e => setActiveTimetableId(Number(e.target.value))}
              style={{ padding: '10px 14px', fontSize: 16, fontWeight: 700, borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.text, cursor: 'pointer' }}>
              {timetables.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
            <button onClick={() => { setTimetableForm({ title: activeTimetable?.title || '', startHour: minutesToClock(startHour), endHour: minutesToClock(endHour), slotMinutes: String(slotMin) }); setTimetableModal({ mode: 'edit' }); }}
              title="Edit timetable" style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.textSecondary, cursor: 'pointer' }}>✎</button>
            <button onClick={deleteTimetable} title="Delete timetable"
              style={{ width: 36, height: 36, borderRadius: 10, border: `1px solid ${C.border}`, background: C.surface, color: C.red, cursor: 'pointer' }}>🗑</button>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button onClick={() => setShowCategoryManager(true)}
              style={{ padding: '9px 16px', borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontSize: 13, fontWeight: 600 }}>
              Categories
            </button>
            <button onClick={() => { setTimetableForm({ title: '', startHour: '08:00', endHour: '20:00', slotMinutes: '60' }); setTimetableModal({ mode: 'create' }); }}
              style={{ padding: '9px 16px', borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontSize: 13, fontWeight: 700 }}>
              + New Timetable
            </button>
          </div>
        </div>

        {timetableCategories.length > 0 && (
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginBottom: 16 }}>
            {timetableCategories.map(c => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.textSecondary }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: c.color }} />
                {c.name}
              </div>
            ))}
          </div>
        )}

        <Card style={{ padding: 16, overflowX: 'auto' }}>
          <div style={{ display: 'flex', minWidth: 760 }}>
            <div style={{ width: 52, flexShrink: 0 }}>
              <div style={{ height: 32 }} />
              {slotStarts.map(m => (
                <div key={m} style={{ height: Math.min(slotMin, totalMinutes - m), fontSize: 11, color: C.muted, position: 'relative', top: -6 }}>
                  {minutesToClock(startHour + m)}
                </div>
              ))}
              <div style={{ height: 0, fontSize: 11, color: C.muted, position: 'relative', top: -6 }}>
                {minutesToClock(endHour)}
              </div>
            </div>
            {TIMETABLE_DAYS.map((day, dayIdx) => {
              const dayBlocks = timetableBlocks.filter(b => b.dayOfWeek === dayIdx);
              return (
                <div key={day} style={{ flex: 1, minWidth: 100 }}>
                  <div style={{ height: 32, textAlign: 'center', fontSize: 12, fontWeight: 700, color: C.textSecondary, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {TIMETABLE_DAYS_SHORT[dayIdx]}
                  </div>
                  <div
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const offsetY = e.clientY - rect.top;
                      const snapped = Math.round(offsetY / slotMin) * slotMin;
                      const clamped = Math.max(0, Math.min(totalMinutes - slotMin, snapped));
                      const absMinutes = startHour + clamped;
                      const hh = Math.floor(absMinutes / 60);
                      const mm = absMinutes % 60;
                      openAddBlock(dayIdx, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
                    }}
                    style={{ position: 'relative', height: gridHeight, borderLeft: `1px solid ${C.border}`, cursor: 'pointer' }}
                  >
                    {slotStarts.map(m => (
                      <div key={m} style={{ position: 'absolute', top: m, left: 0, right: 0, borderTop: `1px solid ${C.border}`, height: Math.min(slotMin, totalMinutes - m) }} />
                    ))}
                    {dayBlocks.map(b => {
                      const cat = timetableCategories.find(c => c.id === b.categoryId);
                      const [bh, bm] = b.startTime.split(':').map(Number);
                      const top = bh * 60 + bm - startHour;
                      const height = Math.max(24, b.durationMin);
                      return (
                        <div key={b.id}
                          onClick={e => { e.stopPropagation(); openEditBlock(b); }}
                          style={{
                            position: 'absolute', top, height: height - 2, left: 3, right: 3,
                            background: `${cat?.color || C.blue}22`, border: `1px solid ${cat?.color || C.blue}`,
                            borderRadius: 8, padding: '4px 6px', overflow: 'hidden', cursor: 'pointer',
                            display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
                          }}>
                          <div style={{ fontSize: 13, fontWeight: 700, color: C.text, lineHeight: 1.2 }}>{b.title}</div>
                          <div style={{ fontSize: 11, color: C.textSecondary, marginTop: 3 }}>
                            {b.startTime} · {fmtDur(b.durationMin)}
                          </div>
                          {b.room && <div style={{ fontSize: 11, color: C.muted }}>{b.room}</div>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {timetableModal && TimetableModal()}
        {showCategoryManager && CategoryManagerModal()}
        {blockModal && BlockModal()}
      </div>
    );
  };

  const GradesView = () => {
    const activeYear = gradeYears.find(y => y.id === activeGradeYearId) || gradeYears[0];

    const modulesFor = (sem: number) => gradeModules.filter(m => m.yearId === activeYear?.id && m.semester === sem);

    const semAvg = (sem: number) => {
      const mods = modulesFor(sem);
      if (mods.length === 0) return null;
      const tc = mods.reduce((s, m) => s + (m.coef || 0), 0);
      if (tc <= 0) return null;
      return round2(mods.reduce((s, m) => s + moduleGrade(m) * (m.coef || 0), 0) / tc);
    };

    const badge = (val: number | null) => val === null
      ? <span style={{ fontSize: 13, fontWeight: 700, color: C.muted }}>—</span>
      : <span style={{ fontSize: 13, fontWeight: 800, color: val >= 10 ? C.green : C.red }}>{val.toFixed(2)}</span>;

    const openYearModal = () => { setGradeYearName(''); setGradeYearModal(true); };

    if (gradeYears.length === 0) {
      return (
        <div style={{ maxWidth: 720, margin: '0 auto' }}>
          <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 24 }}>Grade Calculator</h2>
          <div style={{ padding: '48px 24px', textAlign: 'center', color: C.muted, border: `1px dashed ${C.border}`, borderRadius: 14, marginBottom: 16 }}>
            No calculators yet. Create one for any year — L1, L2, L3 — name it and build your UEs.
          </div>
          <button onClick={openYearModal} style={{ padding: '12px 24px', borderRadius: 12, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 15 }}>+ Add calculator</button>

          {gradeYearModal && (
            <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }}>
              <Card style={{ padding: 28, width: 360 }}>
                <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>New calculator</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <input dir="auto" autoFocus placeholder='e.g. L2 - 2026/2027' value={gradeYearName} onChange={e => setGradeYearName(e.target.value)}
                    style={{ padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14 }} />
                  <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                    <button onClick={() => setGradeYearModal(false)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
                    <button onClick={saveGradeYear} style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save</button>
                  </div>
                </div>
              </Card>
            </div>
          )}
        </div>
      );
    }

    const s1 = semAvg(1);
    const s2 = semAvg(2);
    const annual = s1 !== null && s2 !== null ? round2((s1 + s2) / 2) : null;

    const semPanel = (sem: number, label: string) => {
      const mods = modulesFor(sem);
      return (
        <Card style={{ padding: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h3 style={{ fontSize: 15, fontWeight: 800 }}>{label}</h3>
            {badge(semAvg(sem))}
          </div>
          {mods.length === 0 && (
            <div style={{ padding: '16px 0', textAlign: 'center', color: C.muted, fontSize: 13 }}>No modules yet.</div>
          )}
          {mods.length > 0 && (
            <div style={{ display: 'flex', gap: 8, padding: '0 0 6px', fontSize: 10, color: C.muted, textTransform: 'uppercase', letterSpacing: 0.5 }}>
              <span style={{ flex: 1 }}>Module</span>
              <span style={{ width: 32, textAlign: 'center' }}>Coef</span>
              <span style={{ width: 64, textAlign: 'center' }}>Exam</span>
              <span style={{ width: 64, textAlign: 'center' }}>TD/TP</span>
              <span style={{ width: 52, textAlign: 'center' }}>Grade</span>
              <span style={{ width: 40 }} />
            </div>
          )}

          {mods.map(m => {
            const g = moduleGrade(m);
            return (
              <div key={m.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderTop: `1px solid ${C.border}`, fontSize: 13 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: m.subjectColor || C.blue, flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.subjectName}</span>
                <span style={{ width: 32, textAlign: 'center', fontSize: 11, color: C.textSecondary }}>×{m.coef}</span>
                {m.hasExam ? (
                  <input type="number" min={0} max={20} step={0.25} value={m.examGrade ?? ''} onChange={e => setGrade(m.id, 'examGrade', e.target.value)} title="Exam grade"
                    style={{ width: 64, padding: '5px 6px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, textAlign: 'center' }} />
                ) : <span style={{ width: 64 }} />}
                {m.contType !== 'none' ? (
                  <input type="number" min={0} max={20} step={0.25} value={m.contGrade ?? ''} onChange={e => setGrade(m.id, 'contGrade', e.target.value)} title={`${m.contType.toUpperCase()} grade`}
                    style={{ width: 64, padding: '5px 6px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 13, textAlign: 'center' }} />
                ) : <span style={{ width: 64 }} />}
                <span style={{ width: 52, textAlign: 'center', fontWeight: 800, color: g >= 10 ? C.green : C.red }}>{g.toFixed(2)}</span>
                <button onClick={() => delGradeModule(m.id)} title="Delete module" style={{ width: 40, fontSize: 12, color: C.red, background: 'none', border: 'none', cursor: 'pointer' }}>✕</button>
              </div>
            );
          })}
          <button onClick={() => { setModuleForm({ subjectId: '', coef: '1', hasExam: true, contType: 'none', examWeight: '60', examGrade: '', contGrade: '' }); setModuleModal({ semester: sem }); }}
            style={{ marginTop: mods.length ? 12 : 0, fontSize: 12, color: C.blue, background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontWeight: 600 }}>+ Add module</button>
        </Card>
      );
    };

    const inputStyle: React.CSSProperties = { width: '100%', padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, boxSizing: 'border-box' };
    const labelStyle: React.CSSProperties = { display: 'block', fontSize: 11, color: C.textSecondary, marginBottom: 4 };

    return (
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <h2 style={{ fontSize: 22, fontWeight: 800 }}>Grade Calculator</h2>
          <button onClick={openYearModal} style={{ padding: '10px 18px', borderRadius: 10, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 13 }}>+ Add calculator</button>
        </div>

        <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
          {gradeYears.map(y => {
            const isActive = activeYear?.id === y.id;
            return (
              <div key={y.id} style={{ display: 'flex', alignItems: 'center', borderRadius: 10, overflow: 'hidden', background: isActive ? C.blue : C.surface, border: `1px solid ${isActive ? C.blue : C.border}` }}>
                <button onClick={() => setActiveGradeYearId(y.id)} style={{ padding: '8px 6px 8px 14px', background: 'none', border: 'none', color: isActive ? '#fff' : C.textSecondary, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>{y.name}</button>
                <button onClick={() => delGradeYear(y.id)} title="Delete calculator" style={{ padding: '8px 10px', background: 'none', border: 'none', color: isActive ? '#ffffff99' : C.muted, cursor: 'pointer', fontSize: 12 }}>✕</button>
              </div>
            );
          })}
        </div>

        <Card style={{ padding: 20, marginBottom: 20, display: 'flex', gap: 12 }}>
          {([['Semester 1', s1], ['Semester 2', s2], ['Annual', annual]] as [string, number | null][]).map(([label, val]) => (
            <div key={label} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ fontSize: 26, fontWeight: 800, color: val === null ? C.muted : val >= 10 ? C.green : C.red }}>{val === null ? '—' : val.toFixed(2)}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: C.textSecondary, textTransform: 'uppercase', letterSpacing: 0.8, marginTop: 4 }}>{label}</div>
            </div>
          ))}
        </Card>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start' }}>
          {semPanel(1, 'Semester 1')}
          {semPanel(2, 'Semester 2')}
        </div>

        {gradeYearModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }}>
            <Card style={{ padding: 28, width: 360 }}>
              <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>New calculator</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <input dir="auto" autoFocus placeholder='e.g. L2 - 2026/2027' value={gradeYearName} onChange={e => setGradeYearName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') saveGradeYear(); }}
                  style={inputStyle} />
                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button onClick={() => setGradeYearModal(false)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
                  <button onClick={saveGradeYear} style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save</button>
                </div>
              </div>
            </Card>
          </div>
        )}





        {moduleModal && (
          <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }}>
            <Card style={{ padding: 28, width: 380 }}>
              <h3 style={{ margin: '0 0 16px', fontSize: 18, fontWeight: 700 }}>New module — Semester {moduleModal.semester}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <label style={labelStyle}>Subject (from your subjects list)</label>
                  <select autoFocus value={moduleForm.subjectId} onChange={e => setModuleForm({ ...moduleForm, subjectId: e.target.value })}
                    style={inputStyle}>
                    <option value="">Select subject</option>
                    {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
                <div style={{ display: 'flex', gap: 10 }}>
                  <div style={{ flex: 1 }}>
                    <label style={labelStyle}>Coefficient</label>
                    <input type="number" min={1} value={moduleForm.coef} onChange={e => setModuleForm({ ...moduleForm, coef: e.target.value })}
                      style={inputStyle} />
                  </div>
                  <div style={{ flex: 2 }}>
                    <label style={labelStyle}>Components</label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {(['Exam', 'TD', 'TP'] as const).map(kind => {
                        const isOn = kind === 'Exam' ? moduleForm.hasExam : moduleForm.contType === kind.toLowerCase();
                        return (
                          <button type="button" key={kind} onClick={() => setModuleForm(f => {
                            if (kind === 'Exam') return { ...f, hasExam: !f.hasExam };
                            const t = f.contType === kind.toLowerCase() ? 'none' : kind.toLowerCase();
                            return { ...f, contType: t };
                          })}
                            style={{ flex: 1, padding: '9px 0', borderRadius: 10, border: `1px solid ${isOn ? C.blue : C.border}`, background: isOn ? C.blue + '22' : 'transparent', color: isOn ? C.blue : C.textSecondary, fontWeight: 700, fontSize: 13, cursor: 'pointer' }}>
                            {kind}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
                {moduleForm.hasExam && moduleForm.contType !== 'none' && (
                  <div>
                    <label style={labelStyle}>Weight split</label>
                    <select value={moduleForm.examWeight} onChange={e => setModuleForm({ ...moduleForm, examWeight: e.target.value })}
                      style={inputStyle}>
                      <option value="60">60% exam / 40% {moduleForm.contType.toUpperCase()}</option>
                      <option value="50">50% exam / 50% {moduleForm.contType.toUpperCase()}</option>
                    </select>
                  </div>
                )}
                <div style={{ display: 'flex', gap: 10 }}>
                  {moduleForm.hasExam && (
                    <div style={{ flex: 1 }}>
                      <label style={labelStyle}>Exam grade</label>
                      <input type="number" min={0} max={20} step={0.25} value={moduleForm.examGrade} onChange={e => setModuleForm({ ...moduleForm, examGrade: e.target.value })}
                        style={inputStyle} />
                    </div>
                  )}
                  {moduleForm.contType !== 'none' && (
                    <div style={{ flex: 1 }}>
                      <label style={labelStyle}>{moduleForm.contType.toUpperCase()} grade</label>
                      <input type="number" min={0} max={20} step={0.25} value={moduleForm.contGrade} onChange={e => setModuleForm({ ...moduleForm, contGrade: e.target.value })}
                        style={inputStyle} />
                    </div>
                  )}
                </div>
                {!moduleForm.hasExam && moduleForm.contType === 'none' && (
                  <div style={{ fontSize: 12, color: C.amber }}>Pick at least one component — Exam, TD or TP.</div>
                )}
                <div style={{ display: 'flex', gap: 10, marginTop: 4 }}>
                  <button onClick={() => setModuleModal(null)} style={{ flex: 1, padding: 10, borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer', fontWeight: 600 }}>Cancel</button>
                  <button onClick={saveModule} style={{ flex: 1, padding: 10, borderRadius: 10, border: 'none', background: C.blue, color: '#fff', cursor: 'pointer', fontWeight: 700 }}>Save module</button>
                </div>
              </div>
            </Card>
          </div>
        )}
      </div>
    );
  };

  const SettingsView = () => (
    <div style={{ maxWidth: 640, margin: '0 auto' }}>
      <h2 style={{ fontSize: 22, fontWeight: 800, marginBottom: 24 }}>Settings</h2>
      <Card style={{ padding: 24, marginBottom: 20 }}>
        <div style={{ marginBottom: 20 }}>
          <label style={{ display: 'block', fontSize: 14, fontWeight: 600, marginBottom: 8 }}>Daily Study Goal (minutes)</label>
          <input type="number" min={15} step={15} value={settings?.dailyStudyGoal || 120}
            onChange={e => updateGoal(Number(e.target.value))}
            style={{ padding: '10px 14px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 15, width: 120 }} />
          <p style={{ fontSize: 12, color: C.textSecondary, marginTop: 6 }}>This is used for the progress ring on your dashboard.</p>
        </div>
        <div style={{ borderTop: `1px solid ${C.border}`, paddingTop: 20 }}>
          <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>Keyboard Shortcuts</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 13, color: C.textSecondary }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Start / Pause / Resume</span>
              <span style={{ fontFamily: 'monospace', color: C.text }}>Space</span>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Stop session</span>
              <span style={{ fontFamily: 'monospace', color: C.text }}>Escape</span>
            </div>
          </div>
        </div>
      </Card>

      <Card style={{ padding: 24, marginBottom: 20 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>🍅 Pomodoro Timer</h3>
        <p style={{ fontSize: 13, color: C.textSecondary, marginBottom: 16 }}>Customize how long each phase lasts.</p>
        <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: C.textSecondary }}>Work (min)</label>
            <input type="number" min={1} value={settings?.pomodoroWorkMin ?? 25}
              onChange={e => updatePomoSetting('pomodoroWorkMin', Number(e.target.value))}
              style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, width: 90 }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: C.textSecondary }}>Short Break (min)</label>
            <input type="number" min={1} value={settings?.pomodoroShortBreakMin ?? 5}
              onChange={e => updatePomoSetting('pomodoroShortBreakMin', Number(e.target.value))}
              style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, width: 90 }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: C.textSecondary }}>Long Break (min)</label>
            <input type="number" min={1} value={settings?.pomodoroLongBreakMin ?? 15}
              onChange={e => updatePomoSetting('pomodoroLongBreakMin', Number(e.target.value))}
              style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, width: 90 }} />
          </div>
          <div>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 6, color: C.textSecondary }}>Sessions / cycle</label>
            <input type="number" min={2} max={8} value={settings?.pomodoroSessionsUntilLongBreak ?? 4}
              onChange={e => updatePomoSetting('pomodoroSessionsUntilLongBreak', Number(e.target.value))}
              style={{ padding: '8px 12px', borderRadius: 10, border: `1px solid ${C.border}`, background: C.bg, color: C.text, fontSize: 14, width: 90 }} />
          </div>
        </div>
      </Card>

      <Card style={{ padding: 24 }}>
        <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Backup & Export</h3>
        <p style={{ fontSize: 13, color: C.textSecondary, marginBottom: 16, lineHeight: 1.5 }}>
          Save a full copy of your subjects, timetables, planned sessions, logged sessions, and settings as a JSON file.
          Keep it somewhere outside this PC — a cloud drive or USB stick — as a backup in case anything happens to the installed app.
        </p>
        <button onClick={exportData}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderRadius: 10, border: 'none', background: C.blue, color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: 14 }}>
          <IconDownload size={16} />
          Export Data
        </button>
        <button onClick={importData}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '10px 20px', borderRadius: 10, border: `1px solid ${C.border}`, background: 'transparent', color: C.text, fontWeight: 700, cursor: 'pointer', fontSize: 14, marginLeft: 10 }}>
          <IconUpload size={16} />
          Import Data
        </button>
        {exportStatus && (
          <div style={{
            marginTop: 14, padding: '10px 14px', borderRadius: 10, fontSize: 13,
            background: exportStatus.ok ? C.green + '18' : C.red + '18',
            color: exportStatus.ok ? C.green : C.red,
            border: `1px solid ${exportStatus.ok ? C.green : C.red}30`,
            wordBreak: 'break-all',
          }}>
            {exportStatus.message}
          </div>
        )}
      </Card>
    </div>
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', background: C.bg, overflow: 'hidden' }}>
      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
      <div style={{ width: 64, background: C.surface, borderRight: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', alignItems: 'center', paddingTop: 20, gap: 8, flexShrink: 0 }}>
        {nav('dashboard', IconTimer)}
        {nav('pomodoro', IconTomato)}
        {nav('timetable', IconGrid)}
        {nav('schedule', IconCalendar)}
        {nav('subjects', IconBook)}
        {nav('stats', IconChart)}
        {nav('grades', IconCalculator)}
        {nav('settings', IconSettings)}
      </div>
      <div style={{ flex: 1, overflow: 'auto', padding: '32px 28px' }}>
        {view === 'dashboard' && Dashboard()}
        {view === 'pomodoro' && PomodoroView()}
        {view === 'timetable' && TimetableView()}
        {view === 'schedule' && Schedule()}
        {view === 'subjects' && SubjectsView()}
        {view === 'stats' && StatsView()}
        {view === 'grades' && GradesView()}
        {view === 'settings' && SettingsView()}
      </div>
      </div>

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title || ''}
        message={confirmState?.message || ''}
        confirmLabel={confirmState?.confirmLabel}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      {orphanedQueue.length > 0 && (
        <RecoveryDialog
          key={orphanedQueue[0].id}
          session={orphanedQueue[0]}
          subjectName={subjects.find(s => s.id === orphanedQueue[0].subjectId)?.name || 'Unknown subject'}
          onDiscard={() => discardOrphaned(orphanedQueue[0].id)}
          onSave={(minutes) => saveOrphaned(orphanedQueue[0].id, minutes)}
        />
      )}

      {colorPickerTarget && (
        <ColorPickerModal
          initialColor={colorPickerTarget.color}
          onCancel={() => setColorPickerTarget(null)}
          onConfirm={(c) => { colorPickerTarget.onConfirm(c); setColorPickerTarget(null); }}
        />
      )}
    </div>
  );
}


