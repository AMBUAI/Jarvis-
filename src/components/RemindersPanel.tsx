import { useState } from 'react';
import { Bell, Check, Plus, Trash2 } from 'lucide-react';
import type { AccentTheme, ReminderItem, ReminderPriority } from '../types/jarvis';

interface RemindersPanelProps {
  reminders: ReminderItem[];
  accentTheme: AccentTheme;
  onAddReminder: (title: string, dueAt: string, priority: ReminderPriority) => void;
  onToggleReminder: (id: string) => void;
  onDeleteReminder: (id: string) => void;
}

type FilterMode = 'active' | 'completed' | 'all';

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function RemindersPanel({
  reminders,
  accentTheme,
  onAddReminder,
  onToggleReminder,
  onDeleteReminder,
}: RemindersPanelProps) {
  const [title, setTitle] = useState('');
  const [dueAtInput, setDueAtInput] = useState(defaultDateTimeLocal);
  const [priority, setPriority] = useState<ReminderPriority>('normal');
  const [filter, setFilter] = useState<FilterMode>('active');
  const [showForm, setShowForm] = useState(false);

  const isAmber = accentTheme === 'amber';
  const now = Date.now();

  const filtered = reminders
    .filter((item) => {
      if (filter === 'active') return !item.completed;
      if (filter === 'completed') return item.completed;
      return true;
    })
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());

  const activeCount = reminders.filter((r) => !r.completed).length;

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const clean = title.trim();
    if (!clean) return;
    const parsed = new Date(dueAtInput);
    const iso = Number.isNaN(parsed.getTime())
      ? new Date(Date.now() + 3600_000).toISOString()
      : parsed.toISOString();
    onAddReminder(clean, iso, priority);
    setTitle('');
    setPriority('normal');
    setDueAtInput(defaultDateTimeLocal());
    setShowForm(false);
  }

  return (
    <section
      aria-label="Reminders"
      className={`flex flex-col stark-panel stark-chamfer overflow-hidden ${
        isAmber ? 'stark-panel-amber' : ''
      }`}
    >
      <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold tracking-wider uppercase text-slate-100">
            Reminders
          </h2>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {activeCount} active · {reminders.length} total
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className={`min-h-[40px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            showForm
              ? 'bg-slate-800 text-slate-200'
              : isAmber
              ? 'bg-amber-400/15 text-amber-300 border border-amber-500/40 hover:bg-amber-400/25'
              : 'bg-cyan-400/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-400/25'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{showForm ? 'Close' : 'Add'}</span>
        </button>
      </div>

      {/* Filter Segmented Control */}
      <div className="px-4 pt-3 pb-2">
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#070C17] border border-slate-800 rounded-lg">
          {(['active', 'completed', 'all'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setFilter(mode)}
              className={`min-h-[36px] text-xs font-medium rounded-md capitalize transition-colors cursor-pointer ${
                filter === mode
                  ? 'bg-[#162238] text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {mode === 'completed' ? 'Done' : mode}
            </button>
          ))}
        </div>
      </div>

      {/* Inline Add Reminder Form */}
      {showForm ? (
        <form
          onSubmit={handleCreate}
          className="mx-4 mb-3 p-3 rounded-lg bg-[#070C17] border border-slate-800 space-y-2.5"
        >
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Reminder title..."
            aria-label="Reminder title"
            required
            className="w-full min-h-[42px] px-3 rounded-md bg-[#0B1220] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="datetime-local"
              value={dueAtInput}
              onChange={(e) => setDueAtInput(e.target.value)}
              aria-label="Due date and time"
              className="w-full min-h-[42px] px-3 rounded-md bg-[#0B1220] border border-slate-800 text-xs font-mono text-slate-200 focus:outline-none focus:border-cyan-400"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as ReminderPriority)}
              aria-label="Priority"
              className="w-full min-h-[42px] px-3 rounded-md bg-[#0B1220] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="normal">Normal priority</option>
              <option value="high">High priority</option>
              <option value="urgent">Urgent priority</option>
            </select>
          </div>

          <button
            type="submit"
            className={`w-full min-h-[42px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              isAmber
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
            }`}
          >
            Save Reminder
          </button>
        </form>
      ) : null}

      {/* Reminders List */}
      <div className="px-4 pb-4 space-y-2 max-h-[360px] lg:max-h-[320px] overflow-y-auto hud-scroll">
        {filtered.length === 0 ? (
          <div className="py-8 text-center">
            <Bell className="w-6 h-6 text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-400">
              {filter === 'active'
                ? 'No active reminders. Ask J.A.R.V.I.S. or click Add.'
                : 'No reminders in this view.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const dueMs = new Date(item.dueAt).getTime();
            const isOverdue = !item.completed && dueMs < now;
            const dueFormatted = new Date(item.dueAt).toLocaleString([], {
              month: 'short',
              day: 'numeric',
              hour: 'numeric',
              minute: '2-digit',
            });

            return (
              <div
                key={item.id}
                className="flex items-start gap-3 p-3 rounded-lg bg-[#070C17] border border-slate-800/80"
              >
                <button
                  type="button"
                  onClick={() => onToggleReminder(item.id)}
                  aria-label={
                    item.completed ? 'Mark reminder incomplete' : 'Mark reminder complete'
                  }
                  className={`mt-0.5 min-w-[24px] min-h-[24px] w-6 h-6 rounded border flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
                    item.completed
                      ? isAmber
                        ? 'bg-amber-400 border-amber-400 text-slate-950'
                        : 'bg-cyan-400 border-cyan-400 text-slate-950'
                      : 'border-slate-600 hover:border-cyan-400'
                  }`}
                >
                  {item.completed ? <Check className="w-3.5 h-3.5" /> : null}
                </button>

                <div className="flex-1 min-w-0">
                  <p
                    className={`text-sm font-medium break-words ${
                      item.completed ? 'line-through text-slate-500' : 'text-slate-100'
                    }`}
                  >
                    {item.title}
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-mono tabular-nums text-slate-400">
                    <span>{dueFormatted}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{item.priority}</span>
                    {isOverdue ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-rose-400 font-semibold">Overdue</span>
                      </>
                    ) : null}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onDeleteReminder(item.id)}
                  aria-label={`Delete reminder ${item.title}`}
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-800/60 transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
