import { Cpu, Database, MessageSquare, Settings, Wifi } from 'lucide-react';
import type { WorkspaceView } from '../types/jarvis';

interface MobileBottomNavProps {
  activeView: WorkspaceView;
  activeReminderCount: number;
  onSelectView: (view: WorkspaceView) => void;
}

const ITEMS: {
  id: WorkspaceView;
  label: string;
  icon: typeof Cpu;
}[] = [
  { id: 'hud', label: 'System', icon: Cpu },
  { id: 'chat', label: 'Assistant', icon: MessageSquare },
  { id: 'network', label: 'Network', icon: Wifi },
  { id: 'database', label: 'Database', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function MobileBottomNav({
  activeView,
  activeReminderCount,
  onSelectView,
}: MobileBottomNavProps) {
  const normalized: WorkspaceView =
    activeView === 'voice'
      ? 'settings'
      : activeView === 'reminders' || activeView === 'memory'
      ? 'database'
      : activeView;

  return (
    <nav
      aria-label="Mobile OS navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-black/92 backdrop-blur-md border-t border-cyan-400/30 pb-safe"
    >
      <div className="grid grid-cols-5 h-[52px] items-center">
        {ITEMS.map((item) => {
          const Icon = item.icon;
          const active = normalized === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative min-h-[44px] h-full flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                active
                  ? 'text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {active ? (
                <span
                  aria-hidden="true"
                  className="absolute top-0 inset-x-3 h-0.5 bg-cyan-400 shadow-[0_0_8px_rgba(34,211,238,0.9)]"
                />
              ) : null}
              <Icon className="w-5 h-5" strokeWidth={active ? 2.2 : 1.75} />
              <span className="text-[10px] font-mono tracking-tight leading-none">
                {item.label}
              </span>
              {item.id === 'database' && activeReminderCount > 0 ? (
                <span className="sr-only">{activeReminderCount} active reminders</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
