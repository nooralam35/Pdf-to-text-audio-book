import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  Copy,
  Download,
  FileText,
  Languages,
  Loader2,
  Play,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import {
  downloadBlob,
  sanitizeUserFacingError,
  synthesizePageAudio,
  translatePageBlocks,
} from '../lib/translatorClient';
import {
  AI_VOICE_PROFILES,
  getAiVoiceProfile,
  type AiVoiceProfileId,
} from '../lib/voiceProfiles';
import type { LanguageCode } from '../types';

interface StudioUrduArabicTranslatorProps {
  aiAvailable: boolean;
  isOnline: boolean;
  activePageSampleText?: string;
  playbackRate: number;
  volume: number;
  expressiveness: 'calm' | 'balanced' | 'expressive';
  onApplyBookLanguageAndVoice?: (lang: 'ur' | 'ar', profileId: AiVoiceProfileId) => void;
  onStopOtherPlayback?: () => void;
}

type StudioTranslateTarget = 'ur' | 'ar';

const QUICK_EXAMPLES: Record<StudioTranslateTarget, string> = {
  ur: 'Knowledge illuminates the mind and brings clarity, patience, and wisdom to everyday life.',
  ar: 'Knowledge illuminates the mind and brings clarity, patience, and wisdom to everyday life.',
};

const StudioUrduArabicTranslatorInner: React.FC<StudioUrduArabicTranslatorProps> = ({
  aiAvailable,
  isOnline,
  activePageSampleText = '',
  playbackRate,
  volume,
  expressiveness,
  onApplyBookLanguageAndVoice,
  onStopOtherPlayback,
}) => {
  const [targetLang, setTargetLang] = useState<StudioTranslateTarget>('ur');
  const [selectedProfileId, setSelectedProfileId] = useState<AiVoiceProfileId>('urdu-male');
  const [sourceText, setSourceText] = useState<string>('');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [isWorking, setIsWorking] = useState(false);
  const [statusPhase, setStatusPhase] = useState<'idle' | 'translating' | 'synthesizing'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioModelUsed, setAudioModelUsed] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [audioReady, setAudioReady] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioBlobRef = useRef<Blob | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const audioExtRef = useRef<'wav' | 'mp3'>('wav');
  const abortRef = useRef<AbortController | null>(null);

  const nativeVoices = useMemo(
    () => AI_VOICE_PROFILES.filter((p) => p.nativeLang === targetLang),
    [targetLang]
  );

  // Keep selected voice matched to the active Urdu / Arabic target
  useEffect(() => {
    const activeProfile = getAiVoiceProfile(selectedProfileId);
    if (activeProfile.nativeLang !== targetLang && nativeVoices.length > 0) {
      // Preserve male/female preference when toggling Urdu <-> Arabic
      const sameGender = nativeVoices.find((v) => v.gender === activeProfile.gender);
      setSelectedProfileId((sameGender ?? nativeVoices[0]).id);
    }
  }, [targetLang, nativeVoices, selectedProfileId]);

  const stopAudio = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    const el = audioRef.current;
    if (el) {
      el.pause();
      el.currentTime = 0;
    }
    setIsPlayingAudio(false);
  }, []);

  const clearCachedAudio = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    audioBlobRef.current = null;
    setAudioReady(false);
    setAudioModelUsed('');
  }, []);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    };
  }, []);

  const playCachedAudio = useCallback(async () => {
    const el = audioRef.current;
    const url = audioUrlRef.current;
    if (!el || !url) return;
    onStopOtherPlayback?.();
    el.src = url;
    el.volume = Math.max(0, Math.min(1, volume));
    el.preservesPitch = true;
    el.playbackRate = Math.max(0.6, Math.min(1.6, playbackRate));
    el.onplaying = () => setIsPlayingAudio(true);
    el.onended = () => setIsPlayingAudio(false);
    el.onerror = () => {
      setIsPlayingAudio(false);
      setErrorMsg('Unable to play the generated audio clip in this browser.');
    };
    el.load();
    await el.play();
    setIsPlayingAudio(true);
  }, [onStopOtherPlayback, playbackRate, volume]);

  const handleTranslateAndSpeak = useCallback(async () => {
    const trimmed = sourceText.trim();
    if (!trimmed) {
      setErrorMsg('Type or paste any text (Hindi, English, Arabic, or Urdu) — or tap "From Page".');
      return;
    }
    if (!isOnline) {
      setErrorMsg('Connect to the internet to generate Original Neural Voice translation.');
      return;
    }

    stopAudio();
    onStopOtherPlayback?.();
    clearCachedAudio();
    setErrorMsg(null);
    setIsWorking(true);

    // Unlock audio element synchronously inside user tap gesture
    const el = audioRef.current;
    if (el) {
      el.muted = false;
      el.volume = Math.max(0, Math.min(1, volume));
    }

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      // Step 1: Translate into authentic Urdu or Arabic
      setStatusPhase('translating');
      const translationRecord = await translatePageBlocks({
        bookId: 'neural-studio-translator',
        bookTitle: 'Neural Voice Studio Translator',
        parsedPage: {
          pageNumber: 1,
          width: 800,
          height: 1100,
          blocks: [
            {
              id: 'studio-input-1',
              kind: 'paragraph',
              text: trimmed.slice(0, 1400),
              yPercent: 0,
              fontSize: 16,
            },
          ],
          figures: [],
          isBlank: false,
        },
        targetLang: targetLang as LanguageCode,
        engine: aiAvailable ? 'ai' : 'free',
        translationStyle: 'faithful',
        preserveTerms: false,
        customTerms: [],
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const outputText = (
        translationRecord.blocks[0]?.translatedText || trimmed
      ).trim();
      setTranslatedText(outputText);

      // Step 2: Synthesize authentic Original Neural Voice (Gemini 3.8 Flash TTS)
      setStatusPhase('synthesizing');
      const profile = getAiVoiceProfile(selectedProfileId);
      const languageName = targetLang === 'ur' ? 'Urdu' : 'Arabic';

      const synth = await synthesizePageAudio({
        text: outputText,
        voiceName: profile.voiceName,
        voiceStyle: profile.style,
        languageName,
        targetLang,
        sentenceKind: 'narration',
        modelTier: 'flash',
        expressiveness,
        timeoutMs: 30000,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      const blobUrl = URL.createObjectURL(synth.blob);
      audioBlobRef.current = synth.blob;
      audioUrlRef.current = blobUrl;
      audioExtRef.current = synth.ext;
      setAudioModelUsed(synth.model || 'gemini-3.8-flash-tts');
      setAudioReady(true);

      await playCachedAudio();
    } catch (err) {
      if (controller.signal.aborted) return;
      setErrorMsg(
        sanitizeUserFacingError(
          err,
          'Could not complete Urdu/Arabic voice translation right now. Please try again.'
        )
      );
    } finally {
      if (!controller.signal.aborted) {
        setIsWorking(false);
        setStatusPhase('idle');
      }
    }
  }, [
    sourceText,
    isOnline,
    stopAudio,
    onStopOtherPlayback,
    clearCachedAudio,
    volume,
    targetLang,
    aiAvailable,
    selectedProfileId,
    expressiveness,
    playCachedAudio,
  ]);

  const handleTogglePlayback = useCallback(() => {
    if (isPlayingAudio) {
      stopAudio();
    } else if (audioUrlRef.current) {
      void playCachedAudio();
    } else if (translatedText.trim()) {
      void handleTranslateAndSpeak();
    }
  }, [isPlayingAudio, stopAudio, playCachedAudio, translatedText, handleTranslateAndSpeak]);

  const handleCopyTranslated = useCallback(async () => {
    if (!translatedText.trim()) return;
    try {
      await navigator.clipboard.writeText(translatedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  }, [translatedText]);

  const handleDownloadAudio = useCallback(() => {
    if (!audioBlobRef.current) return;
    const profile = getAiVoiceProfile(selectedProfileId);
    const langSlug = targetLang === 'ur' ? 'urdu' : 'arabic';
    downloadBlob(
      audioBlobRef.current,
      `bhashabook-${langSlug}-${profile.name.toLowerCase()}.${audioExtRef.current}`
    );
  }, [selectedProfileId, targetLang]);

  const handleSwapOutputIntoInput = useCallback(() => {
    if (!translatedText.trim()) return;
    const nextTarget: StudioTranslateTarget = targetLang === 'ur' ? 'ar' : 'ur';
    stopAudio();
    clearCachedAudio();
    setSourceText(translatedText);
    setTranslatedText('');
    setTargetLang(nextTarget);
  }, [translatedText, targetLang, stopAudio, clearCachedAudio]);

  const handleUsePageExcerpt = useCallback(() => {
    const clean = activePageSampleText.replace(/\s+/g, ' ').trim();
    if (!clean) {
      setSourceText(QUICK_EXAMPLES[targetLang]);
      return;
    }
    setSourceText(clean.slice(0, 600));
    setErrorMsg(null);
  }, [activePageSampleText, targetLang]);

  const activeProfile = getAiVoiceProfile(selectedProfileId);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-3">
      <audio ref={audioRef} className="hidden" preload="auto" playsInline />

      {/* Target Output Language Switcher (Urdu / Arabic) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-stone-600 sepia:text-[#5B4B3A] dark:text-stone-400">
            Translate &amp; Speak In Original Voice:
          </span>
          {translatedText && (
            <button
              type="button"
              onClick={handleSwapOutputIntoInput}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-800 dark:text-amber-400 hover:underline cursor-pointer"
              title="Convert this output into the other language (Urdu ↔ Arabic)"
            >
              <ArrowRightLeft className="w-3 h-3" />
              <span>Urdu ↔ Arabic</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          {(
            [
              { id: 'ur' as const, label: 'Urdu', native: 'اردو', sub: 'Fasih Original' },
              { id: 'ar' as const, label: 'Arabic', native: 'العربية', sub: 'Fusha Original' },
            ] as const
          ).map((opt) => {
            const active = targetLang === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  stopAudio();
                  clearCachedAudio();
                  setTargetLang(opt.id);
                  setErrorMsg(null);
                }}
                className={`px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-amber-700 bg-amber-50/90 sepia:bg-[#EFE3C8] dark:bg-amber-950/35 text-stone-950 dark:text-stone-50'
                    : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#22211E] text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold">{opt.label}</span>
                  <span
                    className={`text-sm font-semibold ${
                      opt.id === 'ur' ? 'font-urdu' : 'font-arabic'
                    } text-amber-800 dark:text-amber-400`}
                  >
                    {opt.native}
                  </span>
                </div>
                <p className="text-[10px] text-stone-500 dark:text-stone-400 mt-0.5">{opt.sub}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Original Native Neural Voice Selector */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-stone-600 sepia:text-[#5B4B3A] dark:text-stone-400">
          Original {targetLang === 'ur' ? 'Urdu' : 'Arabic'} Neural Voice:
        </span>
        <div className="grid grid-cols-2 gap-1.5">
          {nativeVoices.map((voice) => {
            const active = voice.id === selectedProfileId;
            return (
              <button
                key={voice.id}
                type="button"
                onClick={() => {
                  stopAudio();
                  clearCachedAudio();
                  setSelectedProfileId(voice.id);
                }}
                className={`px-2.5 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-stone-900 dark:border-stone-200 bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                    : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#22211E] text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold truncate">{voice.name}</span>
                  <span
                    className={`text-[10px] font-medium ${
                      active ? 'text-amber-300 dark:text-amber-700' : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {voice.gender}
                  </span>
                </div>
                <p
                  className={`text-[10px] truncate mt-0.5 ${
                    active
                      ? 'text-stone-300 dark:text-stone-600'
                      : 'text-stone-500 dark:text-stone-400'
                  }`}
                >
                  {voice.nativeLang === 'ur' ? 'Fasih Urdu Studio' : 'Fusha Arabic Studio'}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Input Passage */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="studio-ur-ar-input"
            className="text-[11px] font-medium text-stone-600 sepia:text-[#5B4B3A] dark:text-stone-400"
          >
            Enter Text (Hindi, English, Urdu, Arabic…):
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleUsePageExcerpt}
              className="inline-flex items-center gap-1 h-6 px-2 rounded border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#22211E] text-[10px] font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
              title="Fill text from the current book page"
            >
              <FileText className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              <span>From Page</span>
            </button>
            {sourceText && (
              <button
                type="button"
                onClick={() => {
                  stopAudio();
                  clearCachedAudio();
                  setSourceText('');
                  setTranslatedText('');
                  setErrorMsg(null);
                }}
                aria-label="Clear text"
                className="inline-flex items-center justify-center h-6 w-6 rounded border border-stone-300 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <textarea
          id="studio-ur-ar-input"
          rows={3}
          value={sourceText}
          onChange={(e) => {
            setSourceText(e.target.value);
            if (errorMsg) setErrorMsg(null);
          }}
          placeholder="Type or paste any sentence to translate & hear in original Urdu or Arabic voice…"
          className="w-full rounded-lg border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#141311] px-3 py-2 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-amber-600/40 resize-none"
        />

        <button
          type="button"
          disabled={isWorking || !sourceText.trim()}
          onClick={handleTranslateAndSpeak}
          className="w-full h-10 px-4 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-45 transition-colors cursor-pointer"
        >
          {isWorking ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin shrink-0" />
              <span>
                {statusPhase === 'translating'
                  ? `Translating to ${targetLang === 'ur' ? 'Urdu' : 'Arabic'}…`
                  : `Synthesizing ${activeProfile.name} Original Voice…`}
              </span>
            </>
          ) : (
            <>
              <Languages className="w-4 h-4 shrink-0" />
              <span>
                Translate &amp; Speak ({targetLang === 'ur' ? 'Urdu' : 'Arabic'} · {activeProfile.name})
              </span>
            </>
          )}
        </button>
      </div>

      {/* Inline Error Message */}
      {errorMsg && (
        <div className="rounded-lg border border-amber-300/80 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] text-amber-900 dark:text-amber-200">
          {errorMsg}
        </div>
      )}

      {/* Translated RTL Output Card + Original Neural Audio Controls */}
      {translatedText && (
        <div className="rounded-xl border border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#151412] p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-amber-800 dark:text-amber-400">
              {targetLang === 'ur' ? 'Urdu Translation (اردو)' : 'Arabic Translation (العربية)'}
            </span>
            {audioModelUsed && (
              <span className="font-mono-num text-[10px] text-stone-500 dark:text-stone-400">
                {audioModelUsed.includes('gemini') ? 'Original Neural WAV' : 'Audio Ready'}
              </span>
            )}
          </div>

          <p
            dir="rtl"
            lang={targetLang}
            className={`text-right leading-loose text-stone-950 sepia:text-[#2D2318] dark:text-stone-50 select-text ${
              targetLang === 'ur' ? 'font-urdu text-base' : 'font-arabic text-base'
            }`}
          >
            {translatedText}
          </p>

          <div className="pt-1 border-t border-stone-200/80 sepia:border-[#E5DAC0] dark:border-stone-800 flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleTogglePlayback}
              disabled={!audioReady && isWorking}
              className={`h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                isPlayingAudio
                  ? 'bg-amber-700 text-white'
                  : 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950 hover:opacity-90'
              }`}
            >
              {isPlayingAudio ? (
                <>
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Original Voice</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopyTranslated}
                className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1 cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>

              {audioReady && (
                <button
                  type="button"
                  onClick={handleDownloadAudio}
                  title="Download Original Neural Audio"
                  className="h-8 px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 text-[11px] font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>WAV</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* One-Tap Full Book Apply Shortcut */}
      {onApplyBookLanguageAndVoice && (
        <div className="pt-1">
          <button
            type="button"
            onClick={() => {
              stopAudio();
              onApplyBookLanguageAndVoice(targetLang, selectedProfileId);
            }}
            className="w-full h-9 px-3 rounded-lg border border-amber-700/45 dark:border-amber-600/50 bg-amber-50/70 sepia:bg-[#EFE3C8]/80 dark:bg-amber-950/25 hover:bg-amber-100/80 dark:hover:bg-amber-950/45 text-xs font-medium text-amber-900 dark:text-amber-300 inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              Use {activeProfile.name} for Full Book ({targetLang === 'ur' ? 'Urdu · اردو' : 'Arabic · العربية'})
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

export const StudioUrduArabicTranslator = React.memo(StudioUrduArabicTranslatorInner);
