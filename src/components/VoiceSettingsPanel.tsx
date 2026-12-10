import { Volume2, VolumeX, Square, ExternalLink, Sparkles } from 'lucide-react';
import { nativeBridge } from '../services/nativeBridge';
import { speechService, type VoiceInventory } from '../services/speechService';
import type {
  HindiNeuralMalePersona,
  JarvisSettings,
  NeuralMalePersona,
  SpeechLanguage,
} from '../types/jarvis';

interface VoiceSettingsPanelProps {
  settings: JarvisSettings;
  inventory: VoiceInventory;
  speechSupported: boolean;
  recognitionSupported: boolean;
  isSpeaking: boolean;
  onUpdateSettings: (patch: Partial<JarvisSettings>) => void;
  onToggleMute: () => void;
  onStopSpeaking: () => void;
  onTestEnglishVoice: () => void;
  onTestHindiVoice: () => void;
}

function formatGenderLabel(gender: 'male' | 'unknown'): string {
  if (gender === 'male') return 'Male';
  return 'Male/Neutral';
}

export function VoiceSettingsPanel({
  settings,
  inventory,
  speechSupported,
  recognitionSupported,
  isSpeaking,
  onUpdateSettings,
  onToggleMute,
  onStopSpeaking,
  onTestEnglishVoice,
  onTestHindiVoice,
}: VoiceSettingsPanelProps) {
  const isAmber = settings.accentTheme === 'amber';
  const isNativeAndroid = nativeBridge.isNativeAndroid();
  const activeEnglishVoice = inventory.englishVoices.find(
    (item) =>
      item.voice.voiceURI === (settings.englishVoiceURI || settings.voiceURI)
  ) ?? inventory.bestEnglish;

  const activeHindiVoice =
    inventory.hindiVoices.find(
      (item) => item.voice.voiceURI === settings.hindiVoiceURI
    ) ?? inventory.bestHindi;

  const neuralEnabled = settings.neuralVoiceEnabled !== false;

  return (
    <section
      aria-label="Voice Settings"
      className={`stark-panel stark-chamfer overflow-hidden ${
        isAmber ? 'stark-panel-amber' : ''
      }`}
    >
      <div className="px-5 py-4 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold tracking-wider uppercase text-slate-100">
            Voice & Speech Calibration
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Human-like cool & smart young Indian male neural voice with strict male offline fallback.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            className={`min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
              settings.autoSpeak
                ? 'border-slate-700 text-slate-200 hover:border-cyan-400'
                : 'border-amber-600/60 bg-amber-950/40 text-amber-200'
            }`}
          >
            {settings.autoSpeak ? (
              <>
                <Volume2 className="w-4 h-4" />
                <span>Unmuted</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4" />
                <span>Muted</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onStopSpeaking}
            disabled={!isSpeaking}
            className="min-h-[40px] px-3.5 py-2 rounded-lg text-xs font-semibold border border-rose-700/50 text-rose-200 hover:bg-rose-950/40 flex items-center gap-1.5 transition-colors disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Stop Speaking</span>
          </button>
        </div>
      </div>

      <div className="p-5 space-y-6">
        {/* Fluent Neural Human Male Voice */}
        <div className="p-4 rounded-xl bg-[#060B16] border border-cyan-500/30 space-y-4">
          <button
            type="button"
            role="switch"
            aria-checked={neuralEnabled}
            onClick={() =>
              onUpdateSettings({ neuralVoiceEnabled: !neuralEnabled })
            }
            className="min-h-[52px] w-full text-left flex items-center justify-between gap-3 cursor-pointer"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-cyan-300 shrink-0" />
                <p className="text-sm font-semibold text-slate-100">
                  Fluent Human-Like Male Neural Voice
                </p>
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Speaks naturally with real human breathing, warm tone, and zero robotic stiffness whenever online; falls back smoothly offline.
              </p>
            </div>
            <span
              className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                neuralEnabled
                  ? isAmber
                    ? 'bg-amber-400 justify-end'
                    : 'bg-cyan-400 justify-end'
                  : 'bg-slate-700 justify-start'
              }`}
            >
              <span className="w-5 h-5 rounded-full bg-slate-950" />
            </span>
          </button>

          {neuralEnabled ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  English Male Accent (Urban Indian)
                </span>
                <select
                  value={settings.neuralVoicePersona || 'Fenrir'}
                  onChange={(e) =>
                    onUpdateSettings({
                      neuralVoicePersona: e.target.value as NeuralMalePersona,
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                >
                  <option value="Fenrir">
                    Arjun — Cool, Crisp &amp; Smart Urban Indian Male (Recommended)
                  </option>
                  <option value="Puck">
                    Kabir — Young, Energetic &amp; Sharp Male
                  </option>
                  <option value="Charon">
                    Vikram — Confident, Charismatic &amp; Medium-Deep Male
                  </option>
                </select>
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-300">
                  Hindi &amp; Hinglish Male Accent (Urban / Delhi)
                </span>
                <select
                  value={settings.hindiVoicePersona || 'en-in-podcaster-7'}
                  onChange={(e) =>
                    onUpdateSettings({
                      hindiVoicePersona: e.target.value as HindiNeuralMalePersona,
                    })
                  }
                  className="w-full min-h-[44px] px-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
                >
                  <option value="en-in-podcaster-7">
                    Arjun — Cool, Crisp Urban Hinglish/Hindi Male (Recommended)
                  </option>
                  <option value="hi-in-csagent-11">
                    Rohan — Sharp &amp; Energetic Delhi Hindi Male
                  </option>
                  <option value="hi-in-advisor-11">
                    Aarav — Smooth &amp; Confident Delhi Male
                  </option>
                </select>
              </label>
            </div>
          ) : null}

          {neuralEnabled && speechService.getNeuralCooldownSeconds() > 0 ? (
            <p className="text-[11px] text-amber-300/90 leading-relaxed pt-1">
              Neural TTS reached its free-tier rate quota ({speechService.getNeuralCooldownSeconds()}s cooldown) and is temporarily using your local male voice engine. Select a billing-enabled API key in Settings &gt; Secrets for higher neural TTS quota.
            </p>
          ) : null}
        </div>

        {/* Detected Offline Fallback Voice Summary */}
        <div className="p-4 rounded-xl bg-[#060B16] border border-slate-800/90 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-slate-300">
              Offline Fallback English Profile
            </span>
            <span className="font-mono text-cyan-300">
              {activeEnglishVoice
                ? `${activeEnglishVoice.voice.name} · ${formatGenderLabel(
                    activeEnglishVoice.gender
                  )}`
                : 'None detected in current engine'}
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs border-t border-slate-800/70 pt-2">
            <span className="font-medium text-slate-300">
              Offline Fallback Hindi Profile
            </span>
            <span className="font-mono text-cyan-300">
              {activeHindiVoice
                ? `${activeHindiVoice.voice.name} · ${formatGenderLabel(
                    activeHindiVoice.gender
                  )}`
                : 'No Hindi voice installed'}
            </span>
          </div>

          {!inventory.hasMaleEnglish || !inventory.hasMaleHindi ? (
            <div className="pt-2 border-t border-slate-800/70 space-y-2">
              <p className="text-xs text-amber-300 leading-relaxed">
                Offline OS voices on this device are missing a native {!inventory.hasMaleEnglish && !inventory.hasMaleHindi ? 'English & Hindi' : !inventory.hasMaleEnglish ? 'English' : 'Hindi'} male pack (online neural male voices handle both English &amp; Hindi automatically). For offline Android speech, open{' '}
                <span className="font-semibold">
                  Settings → Accessibility / System → Text-to-speech output → Google Speech Services → Install voice data
                </span>{' '}
                and download Indian English and Hindi male voice packs.
              </p>
              {isNativeAndroid ? (
                <button
                  type="button"
                  onClick={() => void speechService.openTtsSettings()}
                  className="min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400/15 border border-amber-500/40 text-amber-200 hover:bg-amber-400/25 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Android TTS Settings</span>
                </button>
              ) : null}
            </div>
          ) : isNativeAndroid ? (
            <div className="pt-2 border-t border-slate-800/70">
              <button
                type="button"
                onClick={() => void speechService.openTtsSettings()}
                className="min-h-[36px] px-3 py-1 rounded-lg text-xs font-medium border border-slate-700 text-slate-300 hover:border-cyan-400 hover:text-white inline-flex items-center gap-1.5 cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Manage Android TTS Voice Packs</span>
              </button>
            </div>
          ) : null}
        </div>

        {/* Pure Cool & Smart Male Voice Lock */}
        <div className="min-h-[56px] w-full p-3.5 rounded-xl bg-[#070C17] border border-cyan-500/35 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-100">
              Pure Cool &amp; Smart Male Voice Mode
            </p>
            <p className="text-xs text-slate-400 mt-0.5">
              All female voices are permanently excluded across English and Hindi/Hinglish engines.
            </p>
          </div>
          <span
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono font-semibold uppercase tracking-wider shrink-0 ${
              isAmber
                ? 'bg-amber-400/15 text-amber-300 border border-amber-400/40'
                : 'bg-cyan-400/15 text-cyan-300 border border-cyan-400/40'
            }`}
          >
            Male Only
          </span>
        </div>

        {/* English, Hindi & Recognition Language Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              English Voice
            </span>
            <select
              value={settings.englishVoiceURI || settings.voiceURI}
              onChange={(e) =>
                onUpdateSettings({
                  englishVoiceURI: e.target.value,
                  voiceURI: e.target.value,
                })
              }
              disabled={!speechSupported}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="">
                Auto (Best Male English:{' '}
                {inventory.bestEnglish
                  ? inventory.bestEnglish.voice.name
                  : 'System'}
                )
              </option>
              {inventory.englishVoices.map((item, idx) => (
                <option
                  key={`en-${item.voice.voiceURI}-${item.voice.lang}-${idx}`}
                  value={item.voice.voiceURI}
                >
                  [{formatGenderLabel(item.gender)}] {item.voice.name} (
                  {item.voice.lang})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Hindi Voice
            </span>
            <select
              value={settings.hindiVoiceURI}
              onChange={(e) =>
                onUpdateSettings({ hindiVoiceURI: e.target.value })
              }
              disabled={!speechSupported}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="">
                Auto (Best Male Hindi:{' '}
                {inventory.bestHindi
                  ? inventory.bestHindi.voice.name
                  : 'None Installed'}
                )
              </option>
              {inventory.hindiVoices.map((item, idx) => (
                <option
                  key={`hi-${item.voice.voiceURI}-${item.voice.lang}-${idx}`}
                  value={item.voice.voiceURI}
                >
                  [{formatGenderLabel(item.gender)}] {item.voice.name} (
                  {item.voice.lang})
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-300">
              Microphone Input Language
            </span>
            <select
              value={settings.speechLang}
              onChange={(e) =>
                onUpdateSettings({
                  speechLang: e.target.value as SpeechLanguage,
                })
              }
              disabled={!recognitionSupported}
              className="w-full min-h-[44px] px-3 rounded-lg bg-[#070C17] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
            >
              <option value="en-IN">English / Hinglish (en-IN)</option>
              <option value="en-US">English (en-US)</option>
              <option value="hi-IN">Hindi (hi-IN)</option>
            </select>
          </label>
        </div>

        {/* Speed, Pitch & Volume Sliders */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Speech Speed</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {settings.speechRate.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min="0.7"
              max="1.4"
              step="0.02"
              value={settings.speechRate}
              onChange={(e) =>
                onUpdateSettings({ speechRate: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 h-11 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Vocal Pitch</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {settings.speechPitch.toFixed(2)}
              </span>
            </div>
            <input
              type="range"
              min="0.6"
              max="1.25"
              step="0.02"
              value={settings.speechPitch}
              onChange={(e) =>
                onUpdateSettings({ speechPitch: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 h-11 cursor-pointer"
            />
          </label>

          <label className="block space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-slate-300">Voice Volume</span>
              <span className="font-mono tabular-nums text-cyan-300">
                {Math.round((settings.speechVolume ?? 1) * 100)}%
              </span>
            </div>
            <input
              type="range"
              min="0"
              max="1"
              step="0.05"
              value={settings.speechVolume ?? 1}
              onChange={(e) =>
                onUpdateSettings({ speechVolume: parseFloat(e.target.value) })
              }
              className="w-full accent-cyan-400 h-11 cursor-pointer"
            />
          </label>
        </div>

        {/* Test Voice Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            onClick={onTestEnglishVoice}
            disabled={!speechSupported}
            className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer ${
              isAmber
                ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                : 'bg-cyan-400 text-slate-950 hover:bg-cyan-300'
            }`}
          >
            <Volume2 className="w-4 h-4" />
            <span>Test English Male Voice</span>
          </button>

          <button
            type="button"
            onClick={onTestHindiVoice}
            disabled={!speechSupported}
            className="min-h-[44px] px-4 py-2 rounded-lg text-xs font-semibold border border-slate-700 text-slate-200 hover:border-cyan-400 flex items-center gap-2 transition-colors disabled:opacity-40 cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            <span>Test Hindi Male Voice</span>
          </button>
        </div>
      </div>
    </section>
  );
}
