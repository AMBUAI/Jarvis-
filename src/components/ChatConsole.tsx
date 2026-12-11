import { useEffect, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Mic,
  MicOff,
  Paperclip,
  RotateCcw,
  Send,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ATTACHMENT_ACCEPT, isSafeHttpUri } from '../services/attachmentHelper';
import type {
  AccentTheme,
  ChatAttachment,
  ChatMessage,
  ReactorState,
} from '../types/jarvis';

interface ChatConsoleProps {
  messages: ChatMessage[];
  reactorState: ReactorState;
  accentTheme: AccentTheme;
  autoSpeak: boolean;
  speechLang: string;
  speakingMessageId: string | null;
  interimTranscript: string;
  voiceError: string | null;
  pendingAttachments: ChatAttachment[];
  onAddAttachments: (files: FileList | File[] | null) => void;
  onRemoveAttachment: (id: string) => void;
  onSendMessage: (text: string) => void;
  onRetryMessage: (prompt: string) => void;
  onToggleVoice: () => void;
  onToggleMute: () => void;
  onSpeakMessage: (message: ChatMessage) => void;
  onStopSpeaking: () => void;
  onClearChat: () => void;
}

const QUICK_PROMPTS = [
  'Remind me to stretch in 30 minutes',
  'Remember that my workspace keycode is 4821',
  'Summarize my active reminders',
  'What can you help me plan today?',
];

export function ChatConsole({
  messages,
  reactorState,
  accentTheme,
  autoSpeak,
  speechLang,
  speakingMessageId,
  interimTranscript,
  voiceError,
  pendingAttachments,
  onAddAttachments,
  onRemoveAttachment,
  onSendMessage,
  onRetryMessage,
  onToggleVoice,
  onToggleMute,
  onSpeakMessage,
  onStopSpeaking,
  onClearChat,
}: ChatConsoleProps) {
  const [input, setInput] = useState('');
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isAmber = accentTheme === 'amber';
  const isListening = reactorState === 'listening';
  const isThinking = reactorState === 'thinking';

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, isThinking]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && pendingAttachments.length === 0) || isThinking) return;
    onSendMessage(trimmed || 'Analyze the attached file.');
    setInput('');
  }

  return (
    <section
      aria-label="Conversation console"
      className={`flex flex-col h-full min-h-0 lg:min-h-[420px] stark-panel stark-chamfer overflow-hidden transition-colors duration-300 ${
        reactorState === 'error'
          ? 'stark-panel-alert'
          : isAmber
          ? 'stark-panel-amber'
          : ''
      }`}
    >
      {/* Header strip */}
      <div className="px-4 py-3 border-b border-cyan-500/15 flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="font-display text-sm font-semibold tracking-wider uppercase text-slate-100 truncate">
            Command & Dialogue Stream
          </h2>
          <p className="text-xs text-slate-400 truncate">
            Text or voice commands · Connected to Reminders and Personal Memory
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={autoSpeak ? 'Mute automatic voice output' : 'Unmute automatic voice output'}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-lg border flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              autoSpeak
                ? 'text-slate-200 border-slate-700 hover:border-slate-600'
                : 'text-amber-300 border-amber-700/50 bg-amber-950/30'
            }`}
          >
            {autoSpeak ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                <span>Voice On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                <span>Muted</span>
              </>
            )}
          </button>

          {messages.length > 0 ? (
            <button
              type="button"
              onClick={onClearChat}
              className="min-h-[36px] px-3 py-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 rounded-lg border border-slate-800 hover:border-slate-700 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Voice error banner if microphone unavailable */}
      {voiceError ? (
        <div className="px-4 py-2.5 bg-amber-950/50 border-b border-amber-700/40 text-xs text-amber-200">
          {voiceError}
        </div>
      ) : null}

      {/* Message stream */}
      <div className="flex-1 overflow-y-auto hud-scroll px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 px-3">
            <p className="font-display text-base font-semibold text-slate-200 tracking-wide">
              Awaiting your command
            </p>
            <p className="mt-1.5 text-sm text-slate-400 max-w-md">
              Tap the Arc Reactor to speak, or type a request below. I can answer questions, schedule reminders, and remember personal details.
            </p>

            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full max-w-lg">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => onSendMessage(prompt)}
                  className="min-h-[44px] text-left px-3.5 py-2.5 rounded-lg bg-[#050C1B]/80 border border-cyan-500/20 hover:border-cyan-400/50 text-xs text-slate-200 hover:text-white transition-colors cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isSpeakingThis = speakingMessageId === msg.id;
            const timeLabel = new Date(msg.timestamp).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            });

            return (
              <article
                key={msg.id}
                className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
              >
                {/* Clean unboxed metadata row */}
                <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-1 px-1">
                  <span
                    className={`font-medium ${
                      isUser
                        ? 'text-slate-300'
                        : isAmber
                        ? 'text-amber-300'
                        : 'text-cyan-300'
                    }`}
                  >
                    {isUser ? 'You' : 'J.A.R.V.I.S.'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <time className="font-mono tabular-nums">{timeLabel}</time>
                  {msg.viaVoice ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Voice</span>
                    </>
                  ) : null}
                  {msg.offlineGenerated ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400">Offline Local</span>
                    </>
                  ) : null}
                </div>

                {/* Message surface */}
                <div
                  className={`max-w-[90%] sm:max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                    msg.error
                      ? 'bg-rose-950/50 border border-rose-700/50 text-rose-200'
                      : isUser
                      ? 'bg-[#121E33] border border-slate-700/70 text-slate-100'
                      : 'bg-[#070D19] border border-slate-800 text-slate-100'
                  }`}
                >
                  {msg.attachments && msg.attachments.length > 0 ? (
                    <div className="mb-2 flex flex-wrap gap-2">
                      {msg.attachments.map((att) =>
                        att.previewUrl ? (
                          <img
                            key={att.id}
                            src={att.previewUrl}
                            alt={att.name}
                            className="max-h-36 rounded-lg border border-cyan-400/30 object-contain bg-black/40"
                          />
                        ) : (
                          <div
                            key={att.id}
                            className="px-2.5 py-1.5 rounded-md bg-black/50 border border-slate-700 text-xs font-mono text-cyan-200 flex items-center gap-1.5"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0" />
                            <span className="truncate max-w-[180px]">{att.name}</span>
                          </div>
                        )
                      )}
                    </div>
                  ) : null}

                  {msg.text}

                  {/* Generated AI images */}
                  {msg.generatedImages && msg.generatedImages.length > 0 ? (
                    <div className="mt-3 space-y-2">
                      {msg.generatedImages.map((img, idx) => (
                        <div
                          key={`${msg.id}-img-${idx}`}
                          className="rounded-lg overflow-hidden border border-cyan-400/30 bg-black/50"
                        >
                          <img
                            src={img.dataUrl}
                            alt={img.prompt}
                            className="w-full max-h-72 object-contain bg-black/60"
                          />
                          <div className="px-2.5 py-1.5 flex items-center justify-between gap-2 border-t border-slate-800/80 text-[11px] font-mono text-slate-300">
                            <span className="truncate">{img.prompt}</span>
                            <a
                              href={img.dataUrl}
                              download={`jarvis-visual-${idx + 1}.png`}
                              className="text-cyan-300 hover:text-white flex items-center gap-1 shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>Save</span>
                            </a>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {/* Grounded web sources */}
                  {msg.sources && msg.sources.length > 0 ? (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mr-1">
                        Sources:
                      </span>
                      {msg.sources
                        .filter((s) => isSafeHttpUri(s.uri))
                        .map((src, idx) => (
                          <a
                            key={`${msg.id}-src-${idx}`}
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2 py-0.5 rounded bg-black/50 border border-cyan-500/25 hover:border-cyan-400/60 text-[11px] font-mono text-cyan-200 hover:text-white inline-flex items-center gap-1 max-w-[220px]"
                          >
                            <span className="truncate">{src.title}</span>
                            <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                          </a>
                        ))}
                    </div>
                  ) : null}

                  {/* Executed actions receipt */}
                  {msg.actions && msg.actions.length > 0 ? (
                    <div className="mt-2.5 pt-2 border-t border-slate-800/80 space-y-1">
                      {msg.actions.map((action, idx) => (
                        <p
                          key={`${msg.id}-act-${idx}`}
                          className={`text-xs font-mono ${
                            isAmber ? 'text-amber-300' : 'text-cyan-300'
                          }`}
                        >
                          Action executed · {action.summary}
                        </p>
                      ))}
                    </div>
                  ) : null}

                  {/* Retry control for failed responses */}
                  {msg.error && msg.failedPrompt ? (
                    <div className="mt-2.5 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() => onRetryMessage(msg.failedPrompt!)}
                        disabled={isThinking}
                        className="min-h-[36px] px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-500/20 border border-rose-500/40 text-rose-100 hover:bg-rose-500/30 flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Retry</span>
                      </button>
                    </div>
                  ) : null}

                  {/* TTS playback control for assistant responses */}
                  {!isUser && !msg.error ? (
                    <div className="mt-2 flex items-center justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          isSpeakingThis ? onStopSpeaking() : onSpeakMessage(msg)
                        }
                        aria-label={
                          isSpeakingThis
                            ? 'Stop speaking response'
                            : 'Read response aloud'
                        }
                        className="min-h-[32px] px-2.5 py-1 rounded-md text-xs text-slate-400 hover:text-slate-100 hover:bg-slate-800/70 flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {isSpeakingThis ? (
                          <>
                            <VolumeX className="w-3.5 h-3.5 text-amber-300" />
                            <span className="text-amber-300">Stop</span>
                          </>
                        ) : (
                          <>
                            <Volume2 className="w-3.5 h-3.5" />
                            <span>Speak</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })
        )}

        {isThinking ? (
          <div className="flex flex-col items-start">
            <div className="text-[11px] font-mono text-cyan-300 mb-1 px-1">
              J.A.R.V.I.S. · ANALYZING REQUEST...
            </div>
            <div className="rounded-xl px-4 py-3 bg-[#050D1E]/85 border border-cyan-500/30 text-sm text-cyan-200 flex items-center gap-2.5">
              <span className="w-2 h-2 rounded-full bg-cyan-400 animate-ping" aria-hidden="true" />
              <span>Analyzing request...</span>
            </div>
          </div>
        ) : null}

        <div ref={endRef} />
      </div>

      {/* Clear listening indicator & live transcript preview */}
      {isListening ? (
        <div className="px-4 py-2 bg-cyan-950/50 border-t border-cyan-700/50 flex items-center justify-between gap-3">
          <p className="text-xs text-cyan-200 truncate">
            {interimTranscript
              ? `Listening (${speechLang}): “${interimTranscript}”`
              : `Listening (${speechLang}) — Speak now...`}
          </p>
          <button
            type="button"
            onClick={onToggleVoice}
            className="text-xs font-semibold text-rose-300 hover:text-rose-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Stop
          </button>
        </div>
      ) : null}

      {/* Pending multimodal attachments strip */}
      {pendingAttachments.length > 0 ? (
        <div className="px-3 py-2 border-t border-cyan-500/15 bg-[#050C1B]/90 flex flex-wrap items-center gap-2">
          {pendingAttachments.map((att) => (
            <div
              key={att.id}
              className="px-2 py-1 rounded-md bg-black/70 border border-cyan-400/35 text-xs font-mono text-cyan-100 flex items-center gap-1.5"
            >
              {att.previewUrl ? (
                <img
                  src={att.previewUrl}
                  alt={att.name}
                  className="w-5 h-5 rounded object-cover"
                />
              ) : (
                <FileText className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
              )}
              <span className="truncate max-w-[140px]">{att.name}</span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(att.id)}
                aria-label={`Remove ${att.name}`}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {/* Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-cyan-500/15 bg-[#040916]/80 flex items-center gap-2"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept={ATTACHMENT_ACCEPT}
          onChange={(e) => {
            const selected = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            if (selected.length > 0) {
              onAddAttachments(selected);
            }
          }}
          className="hidden"
        />

        <button
          type="button"
          onClick={onToggleVoice}
          aria-label={isListening ? 'Stop voice input' : 'Start voice input'}
          className={`min-h-[44px] min-w-[44px] rounded-lg flex items-center justify-center transition-colors shrink-0 cursor-pointer ${
            isListening
              ? 'bg-rose-500/20 text-rose-200 border border-rose-500/50'
              : 'bg-[#0E1729] text-slate-300 border border-slate-800 hover:border-slate-700 hover:text-white'
          }`}
        >
          {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          aria-label="Attach image, PDF, or document"
          title="Attach image, PDF, or document"
          className="min-h-[44px] min-w-[44px] rounded-lg bg-[#0E1729] text-slate-300 border border-slate-800 hover:border-cyan-400/50 hover:text-cyan-200 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
        >
          <Paperclip className="w-4 h-4" />
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          enterKeyHint="send"
          placeholder="Ask J.A.R.V.I.S. or issue a command..."
          aria-label="Message J.A.R.V.I.S."
          className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#0B1220] border border-slate-800 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/70"
        />

        <button
          type="submit"
          disabled={(!input.trim() && pendingAttachments.length === 0) || isThinking}
          aria-label="Send message"
          className={`min-h-[44px] min-w-[44px] px-4 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            isAmber
              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
              : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
          }`}
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </section>
  );
}
