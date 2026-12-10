import { useState } from 'react';
import { Brain, Check, Code2, Pencil, Plus, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { isSensitiveMemory, memoryService, normalizeMemoryKey } from '../services/memoryService';
import type { AccentTheme, MemoryCategory, MemoryItem } from '../types/jarvis';

interface MemoryVaultProps {
  memories: MemoryItem[];
  accentTheme: AccentTheme;
  onAddMemory: (category: MemoryCategory, key: string, value: string) => void;
  onUpdateMemory: (key: string, value: string, category: MemoryCategory) => void;
  onDeleteMemory: (id: string) => void;
  onClearMemories: () => void;
}

const CATEGORIES: MemoryCategory[] = ['Preferences', 'People', 'Schedule', 'Facts'];

export function MemoryVault({
  memories,
  accentTheme,
  onAddMemory,
  onUpdateMemory,
  onDeleteMemory,
  onClearMemories,
}: MemoryVaultProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'All' | MemoryCategory>('All');
  const [showAdd, setShowAdd] = useState(false);
  const [showJson, setShowJson] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const [newCategory, setNewCategory] = useState<MemoryCategory>('Facts');
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [sensitivePendingConfirm, setSensitivePendingConfirm] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const isAmber = accentTheme === 'amber';

  const filtered = memories.filter((item) => {
    const matchesCat = categoryFilter === 'All' || item.category === categoryFilter;
    const q = search.toLowerCase().trim();
    const matchesSearch =
      !q ||
      item.fact.toLowerCase().includes(q) ||
      item.key.toLowerCase().includes(q) ||
      item.value.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    const cleanVal = newValue.trim();
    const cleanKey = normalizeMemoryKey(newKey) || 'custom_note';
    if (!cleanVal) return;

    if (isSensitiveMemory(cleanKey, cleanVal) && !sensitivePendingConfirm) {
      setSensitivePendingConfirm(true);
      return;
    }

    onAddMemory(newCategory, cleanKey, cleanVal);
    setNewKey('');
    setNewValue('');
    setSensitivePendingConfirm(false);
    setShowAdd(false);
  }

  function startEdit(item: MemoryItem) {
    setEditingId(item.id);
    setEditValue(item.value || item.fact);
  }

  function commitEdit(item: MemoryItem) {
    const cleanVal = editValue.trim();
    if (!cleanVal) return;
    onUpdateMemory(item.key, cleanVal, item.category);
    setEditingId(null);
    setEditValue('');
  }

  const structuredJson = JSON.stringify(
    memoryService.getStructuredMemoryJson(memories),
    null,
    2
  );

  return (
    <section
      aria-label="Personal Memory Vault"
      className={`flex flex-col stark-panel stark-chamfer overflow-hidden ${
        isAmber ? 'stark-panel-amber' : ''
      }`}
    >
      <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold tracking-wider uppercase text-slate-100">
            Smart Memory Vault
          </h2>
          <p className="text-xs text-slate-400 font-mono tabular-nums">
            {memories.length} key-value entries · Persistent JSON store
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowJson((v) => !v)}
            aria-label="Toggle structured JSON memory view"
            className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-medium border flex items-center gap-1 transition-colors cursor-pointer ${
              showJson
                ? 'bg-slate-800 border-slate-600 text-slate-100'
                : 'border-slate-800 text-slate-400 hover:text-slate-200'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">JSON</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowAdd((v) => !v);
              setSensitivePendingConfirm(false);
            }}
            className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showAdd
                ? 'bg-slate-800 text-slate-200'
                : isAmber
                ? 'bg-amber-400/15 text-amber-300 border border-amber-500/40 hover:bg-amber-400/25'
                : 'bg-cyan-400/15 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-400/25'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{showAdd ? 'Close' : 'Store'}</span>
          </button>
        </div>
      </div>

      {showAdd ? (
        <form
          onSubmit={handleSave}
          className="mx-4 mt-3 p-3 rounded-lg bg-[#070C17] border border-slate-800 space-y-2.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as MemoryCategory)}
              aria-label="Memory category"
              className="w-full min-h-[40px] px-3 rounded-md bg-[#0B1220] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={newKey}
              onChange={(e) => {
                setNewKey(e.target.value);
                setSensitivePendingConfirm(false);
              }}
              placeholder="Key (e.g. name, city)"
              aria-label="Memory key"
              className="w-full min-h-[40px] px-3 rounded-md bg-[#0B1220] border border-slate-800 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
          </div>

          <textarea
            value={newValue}
            onChange={(e) => {
              setNewValue(e.target.value);
              setSensitivePendingConfirm(false);
            }}
            rows={2}
            placeholder="Value (e.g. Prince, or morning briefing at 7:30 AM)"
            aria-label="Memory value"
            required
            className="w-full px-3 py-2 rounded-md bg-[#0B1220] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 resize-none"
          />

          {sensitivePendingConfirm ? (
            <div className="p-2.5 rounded-md bg-amber-950/60 border border-amber-500/40 flex items-start gap-2 text-xs text-amber-200">
              <ShieldAlert className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                This looks like sensitive info (password, PIN, card, or secret). Click again to confirm storing it locally.
              </span>
            </div>
          ) : null}

          <button
            type="submit"
            className={`w-full min-h-[40px] rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              sensitivePendingConfirm
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : isAmber
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
            }`}
          >
            {sensitivePendingConfirm ? 'Confirm Save Sensitive Entry' : 'Save Key-Value Memory'}
          </button>
        </form>
      ) : null}

      {showJson ? (
        <div className="mx-4 mt-3 p-3 rounded-lg bg-[#050811] border border-slate-800">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 mb-1.5">
            Structured JSON Memory Store
          </p>
          <pre className="text-xs font-mono text-cyan-300 overflow-x-auto max-h-44 hud-scroll">
            {structuredJson}
          </pre>
        </div>
      ) : null}

      {/* Search & Category Filter */}
      <div className="px-4 pt-3 pb-2 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search keys or values..."
            aria-label="Search personal memory"
            className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[32px] px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-[#162238] text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {memories.length > 0 ? (
            !confirmClear ? (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="text-[11px] font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear All
              </button>
            ) : (
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClearMemories();
                    setConfirmClear(false);
                  }}
                  className="text-[11px] font-semibold px-2 py-0.5 rounded bg-rose-600 text-white cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )
          ) : null}
        </div>
      </div>

      {/* Memory Entries */}
      <div className="px-4 pb-4 space-y-2 max-h-[360px] lg:max-h-[300px] overflow-y-auto hud-scroll">
        {filtered.length === 0 ? (
          <div className="py-8 text-center">
            <Brain className="w-6 h-6 text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-400">
              {memories.length === 0
                ? 'No stored memories yet. Say "My name is Prince, remember this" or click Store.'
                : 'No matching memories found.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isEditing = editingId === item.id;
            return (
              <div
                key={item.id}
                className="flex items-start justify-between gap-2 p-3 rounded-lg bg-[#070C17] border border-slate-800/80"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-400">
                    <span className={isAmber ? 'text-amber-300' : 'text-cyan-300'}>
                      {item.key}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {new Date(item.updatedAt || item.createdAt).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>

                  {isEditing ? (
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <input
                        type="text"
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            commitEdit(item);
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        aria-label={`Edit value for ${item.key}`}
                        className="flex-1 min-h-[34px] px-2.5 rounded bg-[#0B1220] border border-cyan-500/50 text-xs text-slate-100 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => commitEdit(item)}
                        aria-label="Save edited memory"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded bg-cyan-400 text-slate-950 cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel editing memory"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded border border-slate-700 text-slate-300 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <p className="mt-1 text-xs sm:text-sm text-slate-200 leading-relaxed break-words">
                      {item.value || item.fact}
                    </p>
                  )}
                </div>

                {!isEditing ? (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(item)}
                      aria-label="Edit memory"
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-md text-slate-500 hover:text-cyan-300 hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMemory(item.id)}
                      aria-label="Delete memory"
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-md text-slate-500 hover:text-rose-400 hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : null}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
