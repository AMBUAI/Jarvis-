import { useEffect, useState } from 'react';

interface DigitalClockWidgetProps {
  compact?: boolean;
}

export function DigitalClockWidget({ compact = false }: DigitalClockWidgetProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const hours24 = now.getHours();
  const ampm = hours24 >= 12 ? 'PM' : 'AM';
  const hours12 = String(hours24 % 12 || 12).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const seconds = String(now.getSeconds()).padStart(2, '0');

  const weekday = now.toLocaleDateString(undefined, { weekday: 'long' });
  const dateString = now.toLocaleDateString(undefined, {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });

  if (compact) {
    return (
      <div className="stark-panel stark-chamfer-sm px-3.5 py-2 flex items-center justify-between gap-3">
        <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
          <span
            className="text-2xl font-bold tracking-wider text-cyan-100"
            style={{ textShadow: '0 0 12px rgba(34, 211, 238, 0.55)' }}
          >
            {hours12}:{minutes}
          </span>
          <span
            key={seconds}
            className="animate-digit-tick text-sm font-semibold text-cyan-300"
          >
            :{seconds}
          </span>
          <span className="text-[11px] font-semibold text-slate-300 ml-1">
            {ampm}
          </span>
        </div>
        <div className="text-right leading-tight">
          <p className="font-display text-xs font-semibold tracking-wider uppercase text-cyan-200">
            {weekday}
          </p>
          <p className="font-mono text-[11px] text-slate-400 tabular-nums">
            {dateString}
          </p>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="System Digital Clock and Date"
      className="stark-panel stark-chamfer px-4 pt-3 pb-2 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tracking-[0.16em] uppercase text-slate-400 mb-1">
        <span>Chronos Sync</span>
        <span className="text-cyan-300">{weekday}</span>
      </div>

      {/* Main Glowing Digital Time */}
      <div className="relative">
        <div className="flex items-baseline gap-1 font-mono tabular-nums">
          <span
            className="text-3xl xl:text-[34px] font-bold tracking-wider text-white leading-none"
            style={{
              textShadow:
                '0 0 14px rgba(56, 189, 248, 0.65), 0 0 28px rgba(6, 182, 212, 0.25)',
            }}
          >
            {hours12}:{minutes}
          </span>
          <span
            key={seconds}
            className="animate-digit-tick text-lg font-semibold text-cyan-300 leading-none"
            style={{ textShadow: '0 0 10px rgba(34, 211, 238, 0.7)' }}
          >
            :{seconds}
          </span>
          <span className="ml-1.5 text-xs font-display font-semibold tracking-widest text-cyan-200">
            {ampm}
          </span>
        </div>

        {/* Futuristic Mirrored Reflection Beneath the Clock */}
        <div
          aria-hidden="true"
          className="clock-reflection-mask h-4 overflow-hidden flex items-baseline gap-1 font-mono tabular-nums text-cyan-300/75"
        >
          <span className="text-3xl xl:text-[34px] font-bold tracking-wider leading-none">
            {hours12}:{minutes}
          </span>
          <span className="text-lg font-semibold leading-none">:{seconds}</span>
          <span className="ml-1.5 text-xs font-display font-semibold tracking-widest">
            {ampm}
          </span>
        </div>
      </div>

      <div className="mt-1 pt-1.5 border-t border-cyan-400/15 flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
        <span>{dateString}</span>
        <span className="text-[10px] text-cyan-300/80 uppercase tracking-wider">
          Local Time
        </span>
      </div>
    </section>
  );
}
