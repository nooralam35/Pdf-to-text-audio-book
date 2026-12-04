import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AudioLines,
  Check,
  ChevronDown,
  Download,
  Languages,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Timer,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ElementPitchShifter } from '../lib/audioPitchShifter';
import {
  AudioWakeLock,
  BackgroundAudioKeepAlive,
  getCachedTtsAudioBlob,
  getSilentUnlockWavUrl,
  putCachedTtsAudioBlob,
  registerMediaSessionHandlers,
  updateMediaSessionState,
} from '../lib/backgroundAudio';
import { detectTextLanguageCode, getLanguageOption } from '../lib/languages';
import {
  buildAudiobookText,
  downloadBlob,
  fetchFreeTtsBlob,
  synthesizePageAudio,
} from '../lib/translatorClient';
import {
  AI_VOICE_PROFILES,
  VOICE_STYLE_PREFERENCES,
  clampVoicePitch,
  clampVoiceVolume,
  detectSentenceProsody,
  getAiVoiceProfile,
  getPreferredVoiceProfileForStyle,
  getVoiceStylePreferenceFromProfile,
  getVoiceStylePreferenceOption,
  loadVoiceProfileSettings,
  resetVoiceProfileSettings,
  saveVoiceProfileSettings,
  type AiVoiceProfileId,
  type SentenceProsodyKind,
  type VoiceStylePreference,
} from '../lib/voiceProfiles';
import type {
  ChapterItem,
  LanguageCode,
  ParsedPage,
  SentenceSpan,
  TranslatedPageRecord,
} from '../types';
import { StudioUrduArabicTranslator } from './StudioUrduArabicTranslator';

type SpeechEngineMode = 'hd' | 'device';
type TtsExpressiveness = 'calm' | 'balanced' | 'expressive';
type NeuralVoiceFilter =
  | 'all'
  | 'Urdu'
  | 'Arabic'
  | 'Teacher'
  | 'Female'
  | 'Male'
  | 'Expressive'
  | 'Natural'
  | 'Calm'
  | 'Deep';

const PROSODY_LABELS: Record<SentenceProsodyKind, string> = {
  heading: 'Heading lift',
  question: 'Question rise',
  exclamation: 'Emphasis',
  list: 'Step-by-step',
  caption: 'Illustration note',
  narration: 'Teacher cadence',
};

function getTeacherSampleLine(lang: LanguageCode, voiceName: string): string {
  switch (lang) {
    case 'hi':
      return `नमस्ते! मैं ${voiceName} हूँ। आज हम इस अध्याय को सहज उतार-चढ़ाव, स्पष्ट विराम और अनुभवी शिक्षक की लय के साथ समझेंगे — क्या आप तैयार हैं?`;
    case 'sa':
      return `नमो नमः! अहं ${voiceName} अस्मि। अद्य वयं एतम् अध्यायं स्पष्टोच्चारणेन सहजस्वरेण च पठिष्यामः — किं भवन्तः सज्जाः सन्ति?`;
    case 'hinglish':
      return `Namaste! Main ${voiceName} hoon. Aaj hum is chapter ko bilkul natural rise-and-fall, clear pauses aur experienced teacher ki laya ke saath samjhenge — kya aap taiyaar hain?`;
    case 'bn':
      return `নমস্কার! আমি ${voiceName}। আজ আমরা এই অধ্যায়টি স্বাভাবিক সুর, স্পষ্ট বিরতি এবং একজন অভিজ্ঞ শিক্ষকের ছন্দে বুঝব — আপনি কি প্রস্তুত?`;
    case 'ta':
      return `வணக்கம்! நான் ${voiceName}. இன்று இந்த அத்தியாயத்தை இயல்பான ஏற்ற இறக்கத்துடனும், தெளிவான இடைவெளிகளுடனும் ஒரு அனுபவமிக்க ஆசிரியரைப் போல கற்றுக்கொள்வோம் — தொடங்கலாமா?`;
    case 'te':
      return `నమస్కారం! నేను ${voiceName}. ఈ రోజు ఈ అధ్యాయాన్ని సహజమైన స్వర మార్పులు, స్పష్టమైన విరామాలతో అనుభవజ్ఞుడైన ఉపాధ్యాయుడిలా అర్థం చేసుకుందాం — సిద్ధమా?`;
    case 'mr':
      return `नमस्कार! मी ${voiceName} आहे. आज आपण हा धडा नैसर्गिक चढ-उतार, स्पष्ट विराम आणि अनुभवी शिक्षकाच्या लयीत समजून घेऊया — तुम्ही तयार आहात का?`;
    case 'gu':
      return `નમસ્તે! હું ${voiceName} છું. આજે આપણે આ પ્રકરણને સરળ ઉચ્ચારણ અને અનુભવી શિક્ષકના લય સાથે સમજીશું — શું તમે તૈયાર છો?`;
    case 'pa':
      return `ਸਤ ਸ੍ਰੀ ਅਕਾਲ! ਮੈਂ ${voiceName} ਹਾਂ। ਅੱਜ ਅਸੀਂ ਇਸ ਅਧਿਆਏ ਨੂੰ ਸਪਸ਼ਟ ਉਚਾਰਨ ਅਤੇ ਅਨੁਭਵੀ ਅਧਿਆਪਕ ਦੀ ਲੈਅ ਨਾਲ ਸਮਝਾਂਗੇ — ਕੀ ਤੁਸੀਂ ਤਿਆਰ ਹੋ?`;
    case 'ur':
      return `السلام علیکم! میں ${voiceName} ہوں۔ آج ہم اس باب کو فطری اتار چڑھاؤ، واضح وقفوں اور ایک تجربہ کار استاد کے انداز میں سمجھیں گے — کیا آپ تیار ہیں؟`;
    case 'es':
      return `¡Hola! Soy ${voiceName}. Hoy exploraremos este capítulo con entonación natural, pausas claras y el ritmo cercano de un buen maestro — ¿listo para empezar?`;
    case 'fr':
      return `Bonjour ! Je suis ${voiceName}. Aujourd'hui, découvrons ce chapitre avec une intonation vivante, des pauses naturelles et le rythme d'un professeur expérimenté — prêt ?`;
    case 'de':
      return `Hallo! Ich bin ${voiceName}. Heute entdecken wir dieses Kapitel mit natürlicher Betonung, klaren Pausen und dem Rhythmus einer erfahrenen Lehrkraft — bereit?`;
    case 'ar':
      return `مرحبًا! أنا ${voiceName}. اليوم سنستكشف هذا الفصل بنبرة طبيعية ووقفات واضحة وإيقاع معلم خبير — هل أنت مستعد لنبدأ؟`;
    default:
      return `Hello! I'm ${voiceName}. Let's explore this chapter together with warm vocal rise and fall, thoughtful pauses, and an experienced teacher's natural rhythm — ready to begin?`;
  }
}

function estimateSentenceBaseSeconds(text: string): number {
  const cleaned = text.trim();
  if (!cleaned) return 1.5;
  const words = cleaned.split(/\s+/).filter(Boolean).length;
  const chars = cleaned.replace(/\s+/g, '').length;
  // Blend word rate (~148 wpm) & char rate (~14.5 chars/sec) so both English and Indic/RTL scripts stay accurate
  const byWords = words / 2.46;
  const byChars = chars / 14.5;
  return Math.max(1.2, Math.max(byWords, byChars * 0.85));
}

function formatAudioDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.round(totalSeconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export interface AudiobookControlHandle {
  unlockAudio: () => void;
  pausePlayback: () => void;
  playCurrentPage: () => void;
  playFromSentence: (sentenceIndex: number, targetPage?: number) => void;
  queueChapterPlayback: (targetPage: number, endPage: number, chapterTitle: string) => void;
}

interface AudiobookBarProps {
  bookId?: string;
  bookTitle: string;
  bookAuthor?: string;
  bookCoverUrl?: string;
  isOnline?: boolean;
  pageNumber: number;
  numPages: number;
  currentChapter?: ChapterItem | null;
  chapterPageWordCounts?: Record<number, number>;
  targetLang: LanguageCode;
  onChangeTargetLang?: (lang: LanguageCode) => void;
  parsedPage: ParsedPage | null;
  translatedPage: TranslatedPageRecord | null;
  isTranslatingPage: boolean;
  sentences: SentenceSpan[];
  activeSentenceIndex: number | null;
  onActiveSentenceChange: (idx: number | null) => void;
  isSpeaking: boolean;
  onSpeakingChange: (speaking: boolean) => void;
  onPreparingChange?: (preparing: boolean) => void;
  controlRef?: React.MutableRefObject<AudiobookControlHandle | null>;
  jumpRequest: { index: number; nonce: number } | null;
  onAdvancePage: () => void;
  onSeekToPage?: (targetPage: number) => void;
  onRequestTranslatePage: () => void;
  aiAvailable: boolean;
  narrationSource: 'translated' | 'original';
  onNarrationSourceChange: (src: 'translated' | 'original') => void;
  voiceStylePreference?: VoiceStylePreference;
  onVoiceStylePreferenceChange?: (pref: VoiceStylePreference) => void;
}

const EMPTY_WORD_COUNTS: Record<number, number> = {};

interface SystemVoiceEntry {
  id: string;
  voice: SpeechSynthesisVoice;
  matchesLang: boolean;
}

interface SystemVoiceSelectProps {
  selectedVoiceId: string;
  engineMode: SpeechEngineMode;
  speechLang: string;
  langName: string;
  sortedVoicesCount: number;
  matchingVoices: SystemVoiceEntry[];
  otherVoices: SystemVoiceEntry[];
  voicesLoaded: boolean;
  onRefreshVoices: () => void;
  onChangeVoice: (voiceId: string) => void;
  onPreviewVoice: () => void;
}

/**
 * Isolated memoized System Voice selector:
 * Prevents 150–400 OS SpeechSynthesisVoice <option> nodes from being reconciled
 * on every playback progress tick or timeline update, and lazily mounts the
 * large "Other System Voices" list only when the user interacts with the dropdown.
 */
const SystemVoiceSelect = React.memo<SystemVoiceSelectProps>(
  ({
    selectedVoiceId,
    engineMode,
    speechLang,
    langName,
    sortedVoicesCount,
    matchingVoices,
    otherVoices,
    voicesLoaded,
    onRefreshVoices,
    onChangeVoice,
    onPreviewVoice,
  }) => {
    const [showAllVoices, setShowAllVoices] = useState(false);

    const handleInteract = useCallback(() => {
      if (!showAllVoices) {
        setShowAllVoices(true);
      }
      onRefreshVoices();
    }, [showAllVoices, onRefreshVoices]);

    // If the active selected voice lives in otherVoices, keep that single option mounted
    // even before the user expands the full 200+ list so the <select> displays its label cleanly.
    const selectedOtherVoice = useMemo(() => {
      if (showAllVoices || !selectedVoiceId) return null;
      return otherVoices.find((entry) => entry.id === selectedVoiceId) ?? null;
    }, [showAllVoices, selectedVoiceId, otherVoices]);

    return (
      <div className="inline-flex items-center gap-1 shrink-0">
        <label
          title={
            sortedVoicesCount > 0
              ? `Choose a preferred Web Speech API system voice (${sortedVoicesCount} installed)`
              : 'Fetching system voices from Web Speech API'
          }
          className="inline-flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400 whitespace-nowrap"
        >
          <Mic
            className={`w-3.5 h-3.5 shrink-0 ${
              engineMode === 'device'
                ? 'text-amber-700 dark:text-amber-500'
                : 'text-stone-400 dark:text-stone-500'
            }`}
          />
          <select
            aria-label="System narrator voice (Web Speech API)"
            value={selectedVoiceId}
            onFocus={handleInteract}
            onMouseDown={handleInteract}
            onPointerDown={handleInteract}
            onChange={(e) => onChangeVoice(e.target.value)}
            className={`max-w-[165px] sm:max-w-[205px] h-9 px-2.5 rounded-lg border text-xs truncate focus:outline-none focus:border-amber-700 dark:focus:border-amber-500 cursor-pointer transition-colors ${
              engineMode === 'device'
                ? 'border-amber-700/60 dark:border-amber-500/60 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-stone-900 dark:text-stone-100 font-medium'
                : 'border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-stone-700 dark:text-stone-300'
            }`}
          >
            {sortedVoicesCount === 0 ? (
              <option value="">
                {voicesLoaded ? `System Default (${speechLang})` : 'Loading system voices…'}
              </option>
            ) : (
              <>
                <option value="">Auto System ({speechLang})</option>
                {matchingVoices.length > 0 && (
                  <optgroup label={`${langName} Voices (${matchingVoices.length})`}>
                    {matchingVoices.map(({ id, voice }) => (
                      <option key={id} value={id}>
                        {voice.name} ({voice.lang})
                        {voice.localService ? ' · Local' : ''}
                      </option>
                    ))}
                  </optgroup>
                )}
                {showAllVoices && otherVoices.length > 0 ? (
                  <optgroup label={`Other System Voices (${otherVoices.length})`}>
                    {otherVoices.map(({ id, voice }) => (
                      <option key={id} value={id}>
                        {voice.name} ({voice.lang})
                        {voice.localService ? ' · Local' : ''}
                      </option>
                    ))}
                  </optgroup>
                ) : selectedOtherVoice ? (
                  <optgroup label="Selected Voice">
                    <option key={selectedOtherVoice.id} value={selectedOtherVoice.id}>
                      {selectedOtherVoice.voice.name} ({selectedOtherVoice.voice.lang})
                      {selectedOtherVoice.voice.localService ? ' · Local' : ''}
                    </option>
                  </optgroup>
                ) : null}
              </>
            )}
          </select>
        </label>

        {engineMode === 'device' && sortedVoicesCount > 0 && (
          <button
            type="button"
            onClick={onPreviewVoice}
            title="Preview selected system voice"
            aria-label="Preview selected system voice"
            className="h-9 px-2.5 rounded-lg border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
          >
            Test
          </button>
        )}
      </div>
    );
  }
);

const AudiobookBarInner: React.FC<AudiobookBarProps> = ({
  bookId = '',
  bookTitle,
  bookAuthor = '',
  bookCoverUrl,
  isOnline = true,
  pageNumber,
  numPages,
  currentChapter = null,
  chapterPageWordCounts = EMPTY_WORD_COUNTS,
  targetLang,
  onChangeTargetLang,
  parsedPage,
  translatedPage,
  isTranslatingPage,
  sentences,
  activeSentenceIndex,
  onActiveSentenceChange,
  isSpeaking,
  onSpeakingChange,
  onPreparingChange,
  controlRef,
  jumpRequest,
  onAdvancePage,
  onSeekToPage,
  onRequestTranslatePage,
  aiAvailable,
  narrationSource,
  onNarrationSourceChange,
  voiceStylePreference = 'teacher',
  onVoiceStylePreferenceChange,
}) => {
  const [engineMode, setEngineMode] = useState<SpeechEngineMode>(() => {
    if (typeof window === 'undefined') return 'hd';
    const saved = localStorage.getItem('bhashabook-speech-engine');
    return saved === 'device' ? 'device' : 'hd';
  });
  const [aiVoiceProfileId, setAiVoiceProfileId] = useState<AiVoiceProfileId>(() => {
    if (typeof window === 'undefined') return 'female-teacher';
    const saved = localStorage.getItem('bhashabook-ai-voice-profile');
    return getAiVoiceProfile(saved).id;
  });
  const [neuralMenuOpen, setNeuralMenuOpen] = useState(false);
  const [studioMode, setStudioMode] = useState<'voices' | 'translator'>('voices');
  const [neuralFilter, setNeuralFilter] = useState<NeuralVoiceFilter>('all');
  const [expressiveness, setExpressiveness] = useState<TtsExpressiveness>(() => {
    if (typeof window === 'undefined') return 'expressive';
    const saved = localStorage.getItem('bhashabook-tts-expressiveness');
    return saved === 'calm' || saved === 'balanced' ? saved : 'expressive';
  });
  const [adaptiveProsody, setAdaptiveProsody] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    const saved = localStorage.getItem('bhashabook-tts-adaptive-prosody');
    return saved !== 'false';
  });
  const [previewingNeuralId, setPreviewingNeuralId] = useState<AiVoiceProfileId | null>(null);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [liveNeuralModel, setLiveNeuralModel] = useState<string | null>(null);
  const [activeProsodyKind, setActiveProsodyKind] = useState<SentenceProsodyKind | null>(null);
  const [desktopMenuPos, setDesktopMenuPos] = useState<{ left: number; bottom: number } | null>(
    null
  );
  const neuralDropdownRef = useRef<HTMLDivElement | null>(null);
  const neuralTriggerRef = useRef<HTMLButtonElement | null>(null);
  const neuralPortalRef = useRef<HTMLDivElement | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewSessionRef = useRef(0);
  const [rate, setRate] = useState(1.0); // 0.5x .. 2.0x
  const [pitch, setPitch] = useState<number>(() =>
    loadVoiceProfileSettings(aiVoiceProfileId).pitch
  ); // 0.5 .. 1.8
  const [volume, setVolume] = useState<number>(() =>
    loadVoiceProfileSettings(aiVoiceProfileId).volume
  ); // 0.0 .. 1.0
  const lastNonZeroVolumeRef = useRef<number>(
    Math.max(0.25, loadVoiceProfileSettings(aiVoiceProfileId).volume || 1.0)
  );
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voicesLoaded, setVoicesLoaded] = useState(false);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>('');
  const [autoAdvance, setAutoAdvance] = useState(true);
  const [isLoadingSentence, setIsLoadingSentence] = useState(false);
  const [isDownloadingAudio, setIsDownloadingAudio] = useState(false);
  const [audioMessage, setAudioMessage] = useState<string | null>(null);
  const [waitingForTranslation, setWaitingForTranslation] = useState(false);
  const [sleepTimerMinutes, setSleepTimerMinutes] = useState<number>(0);
  const [sleepSecondsLeft, setSleepSecondsLeft] = useState<number>(0);
  const [sentenceProgress, setSentenceProgress] = useState(0); // 0..1 within active sentence
  const [scrubSec, setScrubSec] = useState<number | null>(null);
  const [hoverSec, setHoverSec] = useState<number | null>(null);
  const scrubSecRef = useRef<number | null>(null);
  const isDraggingTimelineRef = useRef(false);
  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const pendingSeekRef = useRef<{
    targetPage: number;
    fraction: number;
    autoPlay: boolean;
  } | null>(null);
  const pendingSentenceStartRef = useRef<{
    targetPage: number;
    sentenceIndex: number;
  } | null>(null);
  const sentenceStartedAtRef = useRef<number>(0);

  const detectedOriginalLang: LanguageCode = useMemo(() => {
    const sample = parsedPage?.blocks.slice(0, 6).map((b) => b.text).join(' ') ?? '';
    return detectTextLanguageCode(sample, parsedPage?.detectedLang);
  }, [parsedPage]);

  const effectiveAudioLang: LanguageCode =
    narrationSource === 'original' || targetLang === 'orig'
      ? detectedOriginalLang
      : targetLang;
  const langOption = getLanguageOption(effectiveAudioLang);
  const activeVoiceProfile = useMemo(
    () => getAiVoiceProfile(aiVoiceProfileId),
    [aiVoiceProfileId]
  );

  // Map blockId -> block kind so Neural TTS applies heading/caption/list/question prosody automatically
  const blockKindById = useMemo(() => {
    const map = new Map<string, string>();
    const sourceBlocks =
      narrationSource === 'original' ? parsedPage?.blocks : translatedPage?.blocks ?? parsedPage?.blocks;
    if (sourceBlocks) {
      for (const b of sourceBlocks) {
        map.set(b.id, b.kind);
      }
    }
    return map;
  }, [narrationSource, parsedPage, translatedPage]);
  const blockKindByIdRef = useRef(blockKindById);
  blockKindByIdRef.current = blockKindById;

  // Persistent HTML5 Audio element + independent Web Audio pitch shifter + background continuity
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pitchShifterRef = useRef<ElementPitchShifter | null>(null);
  const keepAliveRef = useRef<BackgroundAudioKeepAlive | null>(null);
  const wakeLockRef = useRef<AudioWakeLock | null>(null);
  const speechKeepAliveIntervalRef = useRef<number | null>(null);
  const speechWatchdogTimerRef = useRef<number | null>(null);
  const unexpectedPauseTimerRef = useRef<number | null>(null);
  const objectUrlCacheRef = useRef<Map<string, { url: string; source: 'ai' | 'free' }>>(new Map());
  const inFlightFetchRef = useRef<Map<string, Promise<{ url: string; source: 'ai' | 'free' }>>>(
    new Map()
  );
  const currentClipSourceRef = useRef<'ai' | 'free'>('free');
  const abortRef = useRef<AbortController | null>(null);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const audioUnlockedRef = useRef(false);

  const playSessionRef = useRef(0);
  const pausedInPlaceRef = useRef(false);
  const pendingAutoContinueRef = useRef(false);
  const pendingChapterPlayRef = useRef<{
    targetPage: number;
    endPage: number;
    title: string;
  } | null>(null);
  const rateRef = useRef(rate);
  const pitchRef = useRef(pitch);
  const volumeRef = useRef(volume);
  const voiceIdRef = useRef(selectedVoiceId);
  const aiVoiceProfileIdRef = useRef<AiVoiceProfileId>(aiVoiceProfileId);
  const expressivenessRef = useRef<TtsExpressiveness>(expressiveness);
  const adaptiveProsodyRef = useRef<boolean>(adaptiveProsody);
  const voiceStylePrefRef = useRef<VoiceStylePreference>(voiceStylePreference);
  const prevVoiceStylePrefRef = useRef<VoiceStylePreference>(voiceStylePreference);
  const aiAvailableRef = useRef(aiAvailable);
  const autoAdvanceRef = useRef(autoAdvance);
  const sentencesRef = useRef(sentences);
  const engineModeRef = useRef(engineMode);
  const targetLangRef = useRef(effectiveAudioLang);
  const isSpeakingRef = useRef(isSpeaking);
  const isLoadingSentenceRef = useRef(isLoadingSentence);
  const isOnlineRef = useRef(isOnline);
  const activeSentenceIndexRef = useRef<number | null>(activeSentenceIndex);
  const pageNumberRef = useRef(pageNumber);
  const numPagesRef = useRef(numPages);

  rateRef.current = rate;
  pitchRef.current = pitch;
  volumeRef.current = volume;
  voiceIdRef.current = selectedVoiceId;
  aiVoiceProfileIdRef.current = aiVoiceProfileId;
  expressivenessRef.current = expressiveness;
  adaptiveProsodyRef.current = adaptiveProsody;
  voiceStylePrefRef.current = voiceStylePreference;
  aiAvailableRef.current = aiAvailable;
  autoAdvanceRef.current = autoAdvance;
  sentencesRef.current = sentences;
  engineModeRef.current = engineMode;
  targetLangRef.current = effectiveAudioLang;
  isSpeakingRef.current = isSpeaking;
  isLoadingSentenceRef.current = isLoadingSentence;
  isOnlineRef.current = isOnline;
  activeSentenceIndexRef.current = activeSentenceIndex;
  pageNumberRef.current = pageNumber;
  numPagesRef.current = numPages;

  const isCurrentlyOnline = () =>
    typeof navigator === 'undefined'
      ? isOnlineRef.current
      : navigator.onLine !== false && isOnlineRef.current;

  const getKeepAlive = () => {
    if (!keepAliveRef.current) {
      keepAliveRef.current = new BackgroundAudioKeepAlive();
    }
    return keepAliveRef.current;
  };

  const getWakeLock = () => {
    if (!wakeLockRef.current) {
      wakeLockRef.current = new AudioWakeLock();
    }
    return wakeLockRef.current;
  };

  const clearSpeechTimers = () => {
    if (speechKeepAliveIntervalRef.current !== null) {
      window.clearInterval(speechKeepAliveIntervalRef.current);
      speechKeepAliveIntervalRef.current = null;
    }
    if (speechWatchdogTimerRef.current !== null) {
      window.clearTimeout(speechWatchdogTimerRef.current);
      speechWatchdogTimerRef.current = null;
    }
    if (unexpectedPauseTimerRef.current !== null) {
      window.clearTimeout(unexpectedPauseTimerRef.current);
      unexpectedPauseTimerRef.current = null;
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('bhashabook-ai-voice-profile', aiVoiceProfileId);
    } catch {
      // ignore storage errors
    }
  }, [aiVoiceProfileId]);

  // Sync active neural voice profile when user updates Voice Preference in the Glossary popover
  useEffect(() => {
    if (prevVoiceStylePrefRef.current === voiceStylePreference) return;
    prevVoiceStylePrefRef.current = voiceStylePreference;

    const currentPref = getVoiceStylePreferenceFromProfile(aiVoiceProfileIdRef.current);
    if (currentPref !== voiceStylePreference) {
      const nextProfileId = getPreferredVoiceProfileForStyle(
        voiceStylePreference,
        aiVoiceProfileIdRef.current
      );
      setAiVoiceProfileId(nextProfileId);
      aiVoiceProfileIdRef.current = nextProfileId;
      const profileSettings = loadVoiceProfileSettings(nextProfileId);
      setPitch(profileSettings.pitch);
      pitchRef.current = profileSettings.pitch;
      setVolume(profileSettings.volume);
      volumeRef.current = profileSettings.volume;
      if (profileSettings.volume > 0) {
        lastNonZeroVolumeRef.current = profileSettings.volume;
      }
      if (audioRef.current) {
        audioRef.current.volume = profileSettings.volume;
        audioRef.current.muted = profileSettings.volume <= 0;
      }
    }

    if (isSpeakingRef.current && engineModeRef.current === 'hd' && activeSentenceIndexRef.current !== null) {
      speakFromIndex(activeSentenceIndexRef.current);
    } else {
      pausedInPlaceRef.current = false;
    }
  }, [voiceStylePreference]);

  useEffect(() => {
    try {
      localStorage.setItem('bhashabook-speech-engine', engineMode);
    } catch {
      // ignore storage errors
    }
  }, [engineMode]);

  useEffect(() => {
    try {
      localStorage.setItem('bhashabook-tts-expressiveness', expressiveness);
    } catch {
      // ignore storage errors
    }
  }, [expressiveness]);

  useEffect(() => {
    try {
      localStorage.setItem('bhashabook-tts-adaptive-prosody', String(adaptiveProsody));
    } catch {
      // ignore storage errors
    }
  }, [adaptiveProsody]);

  // Compute viewport-safe desktop popover position & close on Escape / outside pointer
  useEffect(() => {
    if (!neuralMenuOpen) return;

    const updatePosition = () => {
      const btn = neuralTriggerRef.current;
      if (!btn) return;
      const rect = btn.getBoundingClientRect();
      const panelWidth = Math.min(404, window.innerWidth - 24);
      const clampedLeft = Math.max(
        12,
        Math.min(rect.left, window.innerWidth - panelWidth - 12)
      );
      const bottom = Math.max(12, window.innerHeight - rect.top + 10);
      setDesktopMenuPos({ left: clampedLeft, bottom });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        neuralTriggerRef.current?.contains(target) ||
        neuralPortalRef.current?.contains(target)
      ) {
        return;
      }
      setNeuralMenuOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNeuralMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [neuralMenuOpen]);

  const filteredNeuralVoices = useMemo(() => {
    if (neuralFilter === 'all') return AI_VOICE_PROFILES;
    if (neuralFilter === 'Female' || neuralFilter === 'Male') {
      return AI_VOICE_PROFILES.filter((p) => p.gender === neuralFilter);
    }
    return AI_VOICE_PROFILES.filter((p) => p.category === neuralFilter);
  }, [neuralFilter]);

  const speechSupported =
    typeof window !== 'undefined' && 'speechSynthesis' in window;

  const getPitchShifter = () => {
    if (!audioRef.current) return null;
    if (!pitchShifterRef.current) {
      pitchShifterRef.current = new ElementPitchShifter(audioRef.current);
    }
    return pitchShifterRef.current;
  };

  const lastVoicesSigRef = useRef<string>('');

  // Reliably fetch available Web Speech API system voice profiles (deduplicated to avoid redundant sorts/renders)
  const refreshSystemVoices = useCallback((): boolean => {
    if (!speechSupported) return false;
    try {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) {
        const mid = list[Math.floor(list.length / 2)];
        const last = list[list.length - 1];
        const sig = `${list.length}|${list[0]?.voiceURI || list[0]?.name || ''}|${mid?.voiceURI || mid?.name || ''}|${last?.voiceURI || last?.name || ''}`;
        if (sig !== lastVoicesSigRef.current) {
          lastVoicesSigRef.current = sig;
          setVoices([...list]);
          setVoicesLoaded(true);
        }
        return true;
      }
    } catch {
      // ignore Web Speech API errors
    }
    return false;
  }, [speechSupported]);

  useEffect(() => {
    if (!speechSupported) return;
    let timers: number[] = [];
    const clearFallbackTimers = () => {
      if (timers.length === 0) return;
      timers.forEach((id) => window.clearTimeout(id));
      timers = [];
    };

    const loadedImmediately = refreshSystemVoices();

    const handleVoicesChanged = () => {
      if (refreshSystemVoices()) {
        clearFallbackTimers();
      }
    };
    window.speechSynthesis.addEventListener?.('voiceschanged', handleVoicesChanged);

    // Some Chromium/WebKit builds populate getVoices() slightly after mount without firing voiceschanged
    if (!loadedImmediately) {
      timers = [200, 750, 1800].map((delay) =>
        window.setTimeout(() => {
          if (refreshSystemVoices()) {
            clearFallbackTimers();
          }
        }, delay)
      );
    }

    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', handleVoicesChanged);
      clearFallbackTimers();
    };
  }, [speechSupported, refreshSystemVoices]);

  // Deduplicate, assign stable IDs, and group Web Speech API system voices by active language
  const { sortedVoices, matchingVoices, otherVoices } = useMemo(() => {
    const langPrefix = langOption.speechLang.split('-')[0].toLowerCase();
    const seenIds = new Set<string>();
    const entries: Array<{ id: string; voice: SpeechSynthesisVoice; matchesLang: boolean }> = [];

    for (const v of voices) {
      const baseId = `${v.voiceURI || v.name}::${v.lang}`;
      if (seenIds.has(baseId)) continue;
      seenIds.add(baseId);
      entries.push({
        id: baseId,
        voice: v,
        matchesLang: v.lang.toLowerCase().startsWith(langPrefix),
      });
    }

    const compareEntries = (
      a: (typeof entries)[number],
      b: (typeof entries)[number]
    ) => {
      if (a.matchesLang !== b.matchesLang) return a.matchesLang ? -1 : 1;
      if (a.voice.default !== b.voice.default) return a.voice.default ? -1 : 1;
      if (a.voice.localService !== b.voice.localService) return a.voice.localService ? -1 : 1;
      return a.voice.name.localeCompare(b.voice.name) || a.voice.lang.localeCompare(b.voice.lang);
    };

    entries.sort(compareEntries);

    return {
      sortedVoices: entries,
      matchingVoices: entries.filter((e) => e.matchesLang),
      otherVoices: entries.filter((e) => !e.matchesLang),
    };
  }, [voices, langOption.speechLang]);

  // Restore saved system voice preference per language, or pick best matching system voice automatically
  useEffect(() => {
    if (sortedVoices.length === 0) return;
    const storageKey = `bhashabook-system-voice::${langOption.speechLang}`;
    let savedId = '';
    try {
      savedId = localStorage.getItem(storageKey) ?? '';
    } catch {
      // ignore storage errors
    }

    if (savedId && sortedVoices.some((entry) => entry.id === savedId)) {
      setSelectedVoiceId(savedId);
      return;
    }

    if (matchingVoices.length > 0) {
      setSelectedVoiceId(matchingVoices[0].id);
    } else {
      setSelectedVoiceId('');
    }
  }, [sortedVoices, matchingVoices, langOption.speechLang]);

  const clearCachedObjectUrls = () => {
    for (const entry of objectUrlCacheRef.current.values()) {
      URL.revokeObjectURL(entry.url);
    }
    objectUrlCacheRef.current.clear();
    inFlightFetchRef.current.clear();
  };

  const computeEffectiveTone = (clipSource: 'ai' | 'free') => {
    const profile = getAiVoiceProfile(aiVoiceProfileIdRef.current);
    const effectiveRate =
      clipSource === 'ai'
        ? rateRef.current
        : Math.max(0.5, Math.min(2.0, rateRef.current * profile.fallbackRate));
    const effectivePitch =
      clipSource === 'ai'
        ? pitchRef.current
        : Math.max(0.5, Math.min(1.8, pitchRef.current * profile.fallbackPitch));
    const effectiveVolume = clampVoiceVolume(volumeRef.current);
    return { effectiveRate, effectivePitch, effectiveVolume };
  };

  const stopPlayback = (clearHighlight = false) => {
    playSessionRef.current++;
    pausedInPlaceRef.current = false;
    setIsLoadingSentence(false);
    clearSpeechTimers();

    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }

    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onpause = null;
      audio.ontimeupdate = null;
      audio.pause();
      if (clearHighlight) {
        audio.currentTime = 0;
      }
    }

    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    currentUtteranceRef.current = null;

    isSpeakingRef.current = false;
    onSpeakingChange(false);
    if (clearHighlight) {
      onActiveSentenceChange(null);
      setSentenceProgress(0);
    }
  };

  // Keep silent background audio session, Web Audio active flag, and optional Wake Lock synced
  useEffect(() => {
    const keepRunning =
      isSpeaking ||
      waitingForTranslation ||
      isLoadingSentence ||
      pendingAutoContinueRef.current ||
      Boolean(pendingChapterPlayRef.current);

    pitchShifterRef.current?.setActive(isSpeaking);

    if (keepRunning) {
      getKeepAlive().start();
      void getWakeLock().acquire();
    } else {
      keepAliveRef.current?.stop();
      wakeLockRef.current?.release();
    }
  }, [isSpeaking, waitingForTranslation, isLoadingSentence, pageNumber]);

  // Display-off / Screen-lock / Background tab continuity (Mobile & PC)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!isSpeakingRef.current && !pendingAutoContinueRef.current) return;

      if (document.visibilityState === 'hidden') {
        // Never pause when display turns off or app backgrounds — keep OS audio focus alive
        keepAliveRef.current?.ensureRunning();
        pitchShifterRef.current?.resume().catch(() => {});
        if (engineModeRef.current === 'device' && speechSupported) {
          try {
            window.speechSynthesis.resume();
          } catch {
            // ignore
          }
        }
      } else if (document.visibilityState === 'visible') {
        keepAliveRef.current?.ensureRunning();
        pitchShifterRef.current?.resume().catch(() => {});
        void wakeLockRef.current?.reacquireIfWanted();
      }
    };

    const handleOfflineDrop = () => {
      // If network drops mid-fetch while waiting for an online HD clip, switch immediately to offline device voice
      if (
        isSpeakingRef.current &&
        isLoadingSentenceRef.current &&
        engineModeRef.current === 'hd' &&
        speechSupported
      ) {
        const resumeIdx = activeSentenceIndexRef.current ?? 0;
        const session = ++playSessionRef.current;
        if (abortRef.current) {
          abortRef.current.abort();
          abortRef.current = null;
        }
        setIsLoadingSentence(false);
        setAudioMessage('Offline detected — continuing seamlessly with offline device voice.');
        speakWithDeviceVoice(resumeIdx, session);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('offline', handleOfflineDrop);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('offline', handleOfflineDrop);
    };
  }, [speechSupported]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPlayback(true);
      previewAbortRef.current?.abort();
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      clearCachedObjectUrls();
      keepAliveRef.current?.dispose();
      keepAliveRef.current = null;
      wakeLockRef.current?.release();
      wakeLockRef.current = null;
      pitchShifterRef.current?.dispose();
      pitchShifterRef.current = null;
    };
  }, []);

  // Reset audio state & cache when switching pages, languages, or narration source
  useEffect(() => {
    stopPlayback(true);
    clearCachedObjectUrls();
    setAudioMessage(null);
    setWaitingForTranslation(false);
    setSentenceProgress(0);
    setScrubSec(null);
    scrubSecRef.current = null;
  }, [pageNumber, targetLang, narrationSource]);

  // Countdown Sleep Timer: pauses playback cleanly when countdown hits 0
  useEffect(() => {
    if (sleepSecondsLeft <= 0) return;
    const id = window.setInterval(() => {
      setSleepSecondsLeft((prev) => {
        if (prev <= 1) {
          stopPlayback(false);
          setSleepTimerMinutes(0);
          setAudioMessage('Sleep timer ended — audiobook playback paused.');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [sleepSecondsLeft > 0]);

  // Smooth intra-sentence progress ticker during System Voice (Web Speech API) playback
  useEffect(() => {
    if (!isSpeaking || engineMode !== 'device' || activeSentenceIndex === null) return;
    const activeSpan = sentences.find((s) => s.globalIndex === activeSentenceIndex);
    if (!activeSpan) return;
    const estDurationMs = (estimateSentenceBaseSeconds(activeSpan.text) / Math.max(0.5, rate)) * 1000;
    sentenceStartedAtRef.current = Date.now();
    setSentenceProgress(0);

    const timer = window.setInterval(() => {
      const elapsed = Date.now() - sentenceStartedAtRef.current;
      setSentenceProgress(Math.min(0.96, elapsed / Math.max(600, estDurationMs)));
    }, 750);

    return () => window.clearInterval(timer);
  }, [isSpeaking, engineMode, activeSentenceIndex, sentences, rate]);

  // If page advanced automatically via Auto-next, seamlessly continue reading once the next page's sentences are ready
  useEffect(() => {
    if (!pendingAutoContinueRef.current) return;
    if (isTranslatingPage) return;

    if (sentences.length > 0) {
      pendingAutoContinueRef.current = false;
      speakFromIndex(0);
      return;
    }

    if (!parsedPage || parsedPage.pageNumber !== pageNumber) return;

    if (parsedPage.isBlank) {
      // Automatically skip blank / cover-only pages so listening never stops mid-book
      if (pageNumber < numPages) {
        onAdvancePage();
      } else {
        pendingAutoContinueRef.current = false;
      }
      return;
    }

    if (!translatedPage) {
      if (!isCurrentlyOnline()) {
        // Offline on an untranslated page: switch to original text so playback continues without stopping
        if (narrationSource === 'translated') {
          setAudioMessage(
            `Offline mode — reading Page ${pageNumber} original text so playback continues.`
          );
          onNarrationSourceChange('original');
        } else {
          pendingAutoContinueRef.current = false;
        }
        return;
      }
      // Fallback: if next page wasn't pre-saved yet, request translation and auto-start when ready
      pendingAutoContinueRef.current = false;
      setWaitingForTranslation(true);
      onRequestTranslatePage();
    }
  }, [
    pageNumber,
    numPages,
    targetLang,
    narrationSource,
    sentences.length,
    isTranslatingPage,
    parsedPage,
    translatedPage,
    isOnline,
  ]);

  // Complete a cross-page seek once the destination page inside the chapter has loaded
  useEffect(() => {
    const pending = pendingSeekRef.current;
    if (!pending || pending.targetPage !== pageNumber) return;
    if (isTranslatingPage) return;

    if (sentences.length > 0) {
      const targetIdx = Math.min(
        sentences.length - 1,
        Math.max(0, Math.floor(pending.fraction * sentences.length))
      );
      pendingSeekRef.current = null;
      if (pending.autoPlay) {
        speakFromIndex(targetIdx);
      } else {
        onActiveSentenceChange(sentences[targetIdx].globalIndex);
      }
      return;
    }

    if (parsedPage && parsedPage.pageNumber === pageNumber && !parsedPage.isBlank && !translatedPage) {
      if (!isCurrentlyOnline()) {
        if (narrationSource === 'translated') {
          setAudioMessage('Offline mode — reading original text.');
          onNarrationSourceChange('original');
        } else {
          pendingSeekRef.current = null;
        }
        return;
      }
      // Auto-translate the sought page so playback resumes smoothly
      setWaitingForTranslation(true);
      onRequestTranslatePage();
    } else if (parsedPage && parsedPage.pageNumber === pageNumber && parsedPage.isBlank) {
      pendingSeekRef.current = null;
    }
  }, [pageNumber, sentences, isTranslatingPage, parsedPage, translatedPage, narrationSource, isOnline]);

  // Resume playback at an exact saved sentence index once the destination page & sentences finish loading
  useEffect(() => {
    const pending = pendingSentenceStartRef.current;
    if (!pending || pending.targetPage !== pageNumber) return;
    if (isTranslatingPage) return;

    const hasMatchingTranslation = Boolean(
      translatedPage &&
        translatedPage.pageNumber === pageNumber &&
        translatedPage.lang === targetLang
    );

    if (
      sentences.length > 0 &&
      (narrationSource === 'original' || hasMatchingTranslation)
    ) {
      pendingSentenceStartRef.current = null;
      setWaitingForTranslation(false);
      const clampedIdx = Math.min(sentences.length - 1, Math.max(0, pending.sentenceIndex));
      speakFromIndex(clampedIdx);
      return;
    }

    if (parsedPage && parsedPage.pageNumber === pageNumber) {
      if (parsedPage.isBlank) {
        pendingSentenceStartRef.current = null;
        return;
      }
      if (!hasMatchingTranslation && narrationSource === 'translated') {
        if (!isCurrentlyOnline()) {
          setAudioMessage('Offline mode — resuming original text.');
          onNarrationSourceChange('original');
        } else {
          setWaitingForTranslation(true);
          onRequestTranslatePage();
        }
      }
    }
  }, [pageNumber, targetLang, sentences, isTranslatingPage, parsedPage, translatedPage, narrationSource, isOnline]);

  // Handle chapter audio start queued from the Chapter List Play button
  useEffect(() => {
    const pending = pendingChapterPlayRef.current;
    if (!pending) return;
    if (pageNumber !== pending.targetPage) return;
    if (isTranslatingPage) return;

    // Wait until parsedPage for this exact page has loaded from IndexedDB / PDF.js
    if (!parsedPage || parsedPage.pageNumber !== pageNumber) return;

    // If sentences are already ready for this exact page, play immediately
    if (sentences.length > 0 && (narrationSource === 'original' || (translatedPage && translatedPage.pageNumber === pageNumber))) {
      pendingChapterPlayRef.current = null;
      speakFromIndex(0);
      return;
    }

    // If the starting page of the chapter is blank/cover art with no text, advance to the next page within the chapter
    if (parsedPage.isBlank) {
      if (pageNumber < pending.endPage && pageNumber < numPages) {
        pendingChapterPlayRef.current = {
          ...pending,
          targetPage: pageNumber + 1,
        };
        onAdvancePage();
      } else {
        pendingChapterPlayRef.current = null;
        setAudioMessage(`No speakable text found in "${pending.title}".`);
      }
      return;
    }

    if (!isCurrentlyOnline()) {
      if (narrationSource === 'translated') {
        setAudioMessage(`Offline mode — playing "${pending.title}" original text.`);
        onNarrationSourceChange('original');
      } else {
        pendingChapterPlayRef.current = null;
      }
      return;
    }

    // Otherwise, auto-translate this chapter page and start audio immediately once translation completes
    pendingChapterPlayRef.current = null;
    setWaitingForTranslation(true);
    setAudioMessage(`Translating "${pending.title}" (Page ${pageNumber}) to play audio…`);
    onRequestTranslatePage();
  }, [
    pageNumber,
    numPages,
    targetLang,
    narrationSource,
    parsedPage,
    translatedPage,
    sentences.length,
    isTranslatingPage,
    isOnline,
  ]);

  // Notify parent when audio is preparing (translating or loading sentence audio)
  useEffect(() => {
    onPreparingChange?.(waitingForTranslation || isLoadingSentence || Boolean(pendingChapterPlayRef.current));
  }, [waitingForTranslation, isLoadingSentence, pageNumber, onPreparingChange]);

  const getSentenceAudioUrl = async (
    text: string,
    lang: LanguageCode,
    voiceProfileId: AiVoiceProfileId,
    signal?: AbortSignal,
    sentenceKind: SentenceProsodyKind = 'narration'
  ): Promise<{ url: string; source: 'ai' | 'free'; model: string }> => {
    const stylePref = voiceStylePrefRef.current;
    const expr = expressivenessRef.current;
    const effectiveKind: SentenceProsodyKind = adaptiveProsodyRef.current
      ? sentenceKind
      : 'narration';
    const cacheKey = `v6-neural-studio::${lang}::${stylePref}::${voiceProfileId}::${effectiveKind}::${expr}::${text}`;
    const existing = objectUrlCacheRef.current.get(cacheKey);
    if (existing) {
      return {
        ...existing,
        model: existing.source === 'ai' ? liveNeuralModel || 'gemini-3.8-flash-lite-tts' : 'free-mp3-fallback',
      };
    }

    if (signal?.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const pending = inFlightFetchRef.current.get(cacheKey);
    if (pending) {
      const resolved = await pending;
      if (signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      return {
        ...resolved,
        model: resolved.source === 'ai' ? liveNeuralModel || 'gemini-3.8-flash-lite-tts' : 'free-mp3-fallback',
      };
    }

    const fetchClip = async (): Promise<{ url: string; source: 'ai' | 'free'; model: string }> => {
      // 1. Check persistent offline Cache Storage first so previously heard / prefetched clips play offline instantly
      const cached = await getCachedTtsAudioBlob(cacheKey);
      if (cached) {
        return {
          url: URL.createObjectURL(cached.blob),
          source: cached.source,
          model: cached.source === 'ai' ? 'gemini-3.8-flash-lite-tts' : 'free-mp3-fallback',
        };
      }

      if (!isCurrentlyOnline()) {
        const fallbackKey = `v6-neural-studio::${lang}::free::${text}`;
        if (fallbackKey !== cacheKey) {
          const fallbackCached = await getCachedTtsAudioBlob(fallbackKey);
          if (fallbackCached) {
            return {
              url: URL.createObjectURL(fallbackCached.blob),
              source: fallbackCached.source,
              model: 'free-mp3-fallback',
            };
          }
        }
        throw new Error('OFFLINE_UNCACHED');
      }

      // 2. Always invoke /api/tts first when online so Gemini 3.8 Neural Teacher TTS runs directly
      try {
        const profile = getAiVoiceProfile(voiceProfileId);
        const prefOption = getVoiceStylePreferenceOption(stylePref);
        const langName = getLanguageOption(lang).name;
        const res = await synthesizePageAudio({
          text,
          voiceName: profile.voiceName,
          voiceStyle: `${prefOption.styleDirective}. ${profile.style}`,
          languageName: langName,
          targetLang: lang,
          sentenceKind: effectiveKind,
          modelTier: profile.modelTier,
          expressiveness: expr,
          signal,
        });
        const clipSource: 'ai' | 'free' = res.ext === 'wav' ? 'ai' : 'free';
        if (res.model && res.model.startsWith('gemini-')) {
          setLiveNeuralModel(res.model);
        }
        putCachedTtsAudioBlob(cacheKey, res.blob, clipSource).catch(() => {});
        const url = URL.createObjectURL(res.blob);
        return { url, source: clipSource, model: res.model || 'gemini-3.8-flash-tts' };
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') throw err;
        // Fall back to Free MP3 only if /api/tts completely failed
      }

      const blob = await fetchFreeTtsBlob(text, lang, signal);
      putCachedTtsAudioBlob(`v6-neural-studio::${lang}::free::${text}`, blob, 'free').catch(() => {});
      return { url: URL.createObjectURL(blob), source: 'free', model: 'free-mp3-fallback' };
    };

    const promise = fetchClip()
      .then((entry) => {
        const cache = objectUrlCacheRef.current;
        if (cache.size >= 16) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) {
            const oldest = cache.get(oldestKey);
            if (oldest?.url) {
              try {
                URL.revokeObjectURL(oldest.url);
              } catch {
                // ignore
              }
            }
            cache.delete(oldestKey);
          }
        }
        cache.set(cacheKey, { url: entry.url, source: entry.source });
        inFlightFetchRef.current.delete(cacheKey);
        return entry;
      })
      .catch((err) => {
        inFlightFetchRef.current.delete(cacheKey);
        throw err;
      });

    const shared = promise.then(({ url, source }) => ({ url, source }));
    // Attach a no-op rejection handler to the cached derived promise so aborting
    // playback never triggers an unhandledrejection (`DOMException: Aborted`).
    shared.catch(() => {});
    inFlightFetchRef.current.set(cacheKey, shared);
    return promise;
  };

  // Offline & Screen-Off Resilient Device Voice playback with local-voice preference + keep-alive + stall watchdog
  const speakWithDeviceVoice = (startIndex: number, session: number) => {
    if (!speechSupported) {
      setAudioMessage('Audio playback is unavailable in this browser.');
      onSpeakingChange(false);
      return;
    }

    getKeepAlive().start();

    // Pick best Web Speech voice — strictly preferring offline localService voices when offline
    const pickDeviceVoice = (preferLocalOnly: boolean): SpeechSynthesisVoice | null => {
      const liveList =
        sortedVoices.length > 0
          ? sortedVoices
          : (() => {
              try {
                const raw = window.speechSynthesis.getVoices();
                const prefix = langOption.speechLang.split('-')[0].toLowerCase();
                return raw.map((v) => ({
                  id: `${v.voiceURI || v.name}::${v.lang}`,
                  voice: v,
                  matchesLang: v.lang.toLowerCase().startsWith(prefix),
                }));
              } catch {
                return [];
              }
            })();

      const chosen = liveList.find((e) => e.id === voiceIdRef.current);
      if (preferLocalOnly) {
        if (chosen && chosen.voice.localService) return chosen.voice;
        const localMatching = liveList.find((e) => e.matchesLang && e.voice.localService);
        if (localMatching) return localMatching.voice;
        const anyLocal = liveList.find((e) => e.voice.localService);
        if (anyLocal) return anyLocal.voice;
        return chosen?.voice ?? liveList[0]?.voice ?? null;
      }

      if (chosen) return chosen.voice;
      const matching = liveList.find((e) => e.matchesLang);
      return matching?.voice ?? null;
    };

    // Periodic speechSynthesis.resume() prevents Chromium/Android from silently pausing long utterances when screen locks
    if (speechKeepAliveIntervalRef.current !== null) {
      window.clearInterval(speechKeepAliveIntervalRef.current);
    }
    speechKeepAliveIntervalRef.current = window.setInterval(() => {
      if (playSessionRef.current !== session) {
        clearSpeechTimers();
        return;
      }
      getKeepAlive().ensureRunning();
      try {
        if (window.speechSynthesis.paused || window.speechSynthesis.speaking) {
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore
      }
    }, 8000);

    const runDeviceStep = (idx: number, forceLocalVoice = !isCurrentlyOnline()) => {
      if (playSessionRef.current !== session) return;
      const list = sentencesRef.current;
      if (idx >= list.length) {
        clearSpeechTimers();
        onSpeakingChange(false);
        onActiveSentenceChange(null);
        if (autoAdvanceRef.current && pageNumberRef.current < numPagesRef.current) {
          pendingAutoContinueRef.current = true;
          onAdvancePage();
        }
        return;
      }

      const span = list[idx];
      onActiveSentenceChange(span.globalIndex);
      getKeepAlive().ensureRunning();

      if (speechWatchdogTimerRef.current !== null) {
        window.clearTimeout(speechWatchdogTimerRef.current);
        speechWatchdogTimerRef.current = null;
      }

      try {
        window.speechSynthesis.cancel();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      } catch {
        // ignore
      }

      const utter = new SpeechSynthesisUtterance(span.text);
      utter.lang = langOption.speechLang;
      utter.rate = rateRef.current;
      utter.pitch = pitchRef.current;
      utter.volume = clampVoiceVolume(volumeRef.current);

      const selectedVoice = pickDeviceVoice(forceLocalVoice);
      if (selectedVoice) {
        utter.voice = selectedVoice;
        if (selectedVoice.lang) {
          utter.lang = selectedVoice.lang;
        }
      }

      currentUtteranceRef.current = utter;
      let settled = false;

      const advanceNext = () => {
        if (settled || playSessionRef.current !== session) return;
        settled = true;
        if (speechWatchdogTimerRef.current !== null) {
          window.clearTimeout(speechWatchdogTimerRef.current);
          speechWatchdogTimerRef.current = null;
        }
        currentUtteranceRef.current = null;
        runDeviceStep(idx + 1, !isCurrentlyOnline());
      };

      // Stall watchdog: if mobile OS drops onend while display is off, automatically move to next sentence
      const estMs = (estimateSentenceBaseSeconds(span.text) / Math.max(0.5, rateRef.current)) * 1000;
      const watchdogMs = Math.max(15000, Math.min(90000, Math.round(estMs * 2.6 + 6000)));
      speechWatchdogTimerRef.current = window.setTimeout(() => {
        if (settled || playSessionRef.current !== session) return;
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
        advanceNext();
      }, watchdogMs);

      utter.onend = () => {
        advanceNext();
      };

      utter.onerror = (ev) => {
        if (settled || playSessionRef.current !== session) return;
        if (ev.error === 'interrupted' || ev.error === 'canceled') return;
        settled = true;
        if (speechWatchdogTimerRef.current !== null) {
          window.clearTimeout(speechWatchdogTimerRef.current);
          speechWatchdogTimerRef.current = null;
        }
        currentUtteranceRef.current = null;

        // If a cloud system voice failed (e.g. went offline), retry this same sentence with a local offline voice
        if (!forceLocalVoice) {
          runDeviceStep(idx, true);
          return;
        }

        // Skip bad sentence instead of halting the whole audiobook if more sentences follow
        if (idx + 1 < list.length) {
          runDeviceStep(idx + 1, true);
          return;
        }

        clearSpeechTimers();
        setAudioMessage(
          'Offline device voice could not speak this page. Install a local voice pack in device settings for best offline narration.'
        );
        onSpeakingChange(false);
      };

      window.speechSynthesis.speak(utter);
    };

    runDeviceStep(startIndex, !isCurrentlyOnline());
  };

  const speakFromIndex = (startIndex: number) => {
    const list = sentencesRef.current;
    if (list.length === 0) return;

    const clamped = Math.max(0, Math.min(list.length - 1, startIndex));
    const session = ++playSessionRef.current;
    pausedInPlaceRef.current = false;
    clearSpeechTimers();
    getKeepAlive().start();

    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }

    setAudioMessage(null);
    isSpeakingRef.current = true;
    onSpeakingChange(true);

    if (engineModeRef.current === 'device') {
      speakWithDeviceVoice(clamped, session);
      return;
    }

    const runHdStep = async (idx: number) => {
      if (playSessionRef.current !== session) return;
      const currentList = sentencesRef.current;
      if (idx >= currentList.length) {
        setIsLoadingSentence(false);
        onSpeakingChange(false);
        onActiveSentenceChange(null);
        if (autoAdvanceRef.current && pageNumberRef.current < numPagesRef.current) {
          pendingAutoContinueRef.current = true;
          onAdvancePage();
        }
        return;
      }

      const span = currentList[idx];
      onActiveSentenceChange(span.globalIndex);
      setIsLoadingSentence(true);
      getKeepAlive().ensureRunning();

      // Lightweight prefetch of up to 2 upcoming sentences so active sentence bandwidth stays fast
      if (isCurrentlyOnline()) {
        for (let ahead = 1; ahead <= 2; ahead++) {
          const nextSpan = currentList[idx + ahead];
          if (!nextSpan) break;
          const nextKind = detectSentenceProsody(
            nextSpan.text,
            blockKindByIdRef.current.get(nextSpan.blockId)
          );
          getSentenceAudioUrl(
            nextSpan.text,
            targetLangRef.current,
            aiVoiceProfileIdRef.current,
            undefined,
            nextKind
          ).catch(() => {});
        }
      }

      const spanKind = detectSentenceProsody(
        span.text,
        blockKindByIdRef.current.get(span.blockId)
      );
      setActiveProsodyKind(adaptiveProsodyRef.current ? spanKind : 'narration');

      try {
        const { url: audioUrl, source: clipSource } = await getSentenceAudioUrl(
          span.text,
          targetLangRef.current,
          aiVoiceProfileIdRef.current,
          controller.signal,
          spanKind
        );
        if (playSessionRef.current !== session) return;

        const audio = audioRef.current;
        if (!audio) {
          throw new Error('Audio element unavailable');
        }

        currentClipSourceRef.current = clipSource;
        const { effectiveRate, effectivePitch, effectiveVolume } = computeEffectiveTone(clipSource);

        audio.onended = null;
        audio.onerror = null;
        audio.onpause = null;
        audio.ontimeupdate = null;
        audio.src = audioUrl;
        // Preserve pitch on HTMLAudioElement so Web Audio shifter controls pitch independently
        audio.preservesPitch = true;
        audio.playbackRate = effectiveRate;
        audio.volume = effectiveVolume;
        audio.muted = effectiveVolume <= 0;

        const shifter = getPitchShifter();
        shifter?.setActive(true);
        shifter?.setPitch(effectivePitch);
        await shifter?.resume();

        setSentenceProgress(0);
        let lastProgressEmitAt = 0;
        let lastProgressBucket = -1;
        audio.ontimeupdate = () => {
          if (playSessionRef.current !== session) return;
          if (Number.isFinite(audio.duration) && audio.duration > 0) {
            const raw = Math.min(1, Math.max(0, audio.currentTime / audio.duration));
            const bucket = raw >= 0.98 ? 50 : Math.round(raw * 50);
            const now = performance.now();
            if (bucket !== lastProgressBucket && (now - lastProgressEmitAt >= 260 || bucket === 50)) {
              lastProgressBucket = bucket;
              lastProgressEmitAt = now;
              setSentenceProgress(bucket / 50);
            }
          }
        };

        audio.onpause = () => {
          if (
            playSessionRef.current !== session ||
            pausedInPlaceRef.current ||
            audio.ended
          ) {
            return;
          }
          // Auto-recover if mobile/desktop OS momentarily pauses playback when screen turns off
          if (unexpectedPauseTimerRef.current !== null) {
            window.clearTimeout(unexpectedPauseTimerRef.current);
          }
          unexpectedPauseTimerRef.current = window.setTimeout(() => {
            unexpectedPauseTimerRef.current = null;
            if (
              playSessionRef.current === session &&
              !pausedInPlaceRef.current &&
              audioRef.current === audio &&
              audio.paused &&
              !audio.ended
            ) {
              getKeepAlive().ensureRunning();
              pitchShifterRef.current?.resume().catch(() => {});
              audio.play().catch(() => {
                if (playSessionRef.current === session && speechSupported) {
                  speakWithDeviceVoice(idx, session);
                }
              });
            }
          }, 250);
        };

        audio.onended = () => {
          if (playSessionRef.current !== session) return;
          if (unexpectedPauseTimerRef.current !== null) {
            window.clearTimeout(unexpectedPauseTimerRef.current);
            unexpectedPauseTimerRef.current = null;
          }
          setSentenceProgress(1);
          runHdStep(idx + 1);
        };

        audio.onerror = () => {
          if (playSessionRef.current !== session) return;
          setIsLoadingSentence(false);
          speakWithDeviceVoice(idx, session);
        };

        await audio.play();
        if (playSessionRef.current === session) {
          setIsLoadingSentence(false);
        }
      } catch (err) {
        if (playSessionRef.current !== session) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setIsLoadingSentence(false);

        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setAudioMessage('Tap Listen once more to allow audio playback in your browser.');
          onSpeakingChange(false);
          return;
        }

        if (speechSupported) {
          if (!isCurrentlyOnline()) {
            setAudioMessage('Offline mode — continuing seamlessly with offline device voice.');
          }
          speakWithDeviceVoice(idx, session);
        } else {
          setAudioMessage(
            err instanceof Error ? err.message : 'Unable to play audio for this sentence.'
          );
          onSpeakingChange(false);
        }
      }
    };

    runHdStep(clamped);
  };

  // Auto-start playback once translation finishes if user tapped Listen or sought on an untranslated page
  useEffect(() => {
    if (waitingForTranslation && !isTranslatingPage && sentences.length > 0) {
      setWaitingForTranslation(false);
      const pendingSentence = pendingSentenceStartRef.current;
      const pending = pendingSeekRef.current;
      if (pendingSentence && pendingSentence.targetPage === pageNumber) {
        pendingSentenceStartRef.current = null;
        const clampedIdx = Math.min(
          sentences.length - 1,
          Math.max(0, pendingSentence.sentenceIndex)
        );
        speakFromIndex(clampedIdx);
      } else if (pending && pending.targetPage === pageNumber) {
        pendingSeekRef.current = null;
        const targetIdx = Math.min(
          sentences.length - 1,
          Math.max(0, Math.floor(pending.fraction * sentences.length))
        );
        speakFromIndex(targetIdx);
      } else {
        speakFromIndex(0);
      }
    } else if (waitingForTranslation && !isTranslatingPage && sentences.length === 0) {
      setWaitingForTranslation(false);
      // If translation failed because device went offline, immediately fall back to original text so playback continues
      if (!isCurrentlyOnline() && parsedPage && !parsedPage.isBlank && narrationSource === 'translated') {
        pendingAutoContinueRef.current = true;
        setAudioMessage('Offline mode — reading original text with offline voice.');
        onNarrationSourceChange('original');
      }
    }
  }, [waitingForTranslation, isTranslatingPage, sentences.length, pageNumber, parsedPage, narrationSource]);

  useEffect(() => {
    if (jumpRequest && sentences.length > 0) {
      speakFromIndex(jumpRequest.index);
    }
  }, [jumpRequest]);

  const unlockSingleAudioEl = (el: HTMLAudioElement | null, markMainUnlocked = false) => {
    if (!el) return;
    const silentUrl = getSilentUnlockWavUrl();
    if (!silentUrl) return;
    // Do not interrupt real audio that is already playing
    if (!el.paused && el.src && el.src !== silentUrl) {
      if (markMainUnlocked) audioUnlockedRef.current = true;
      return;
    }
    try {
      el.muted = false;
      el.src = silentUrl;
      const p = el.play();
      if (p && typeof p.then === 'function') {
        p.then(() => {
          if (el.src === silentUrl) {
            el.pause();
            el.currentTime = 0;
          }
          if (markMainUnlocked) audioUnlockedRef.current = true;
        }).catch(() => {});
      }
    } catch {
      // ignore unlock errors
    }
  };

  const unlockAudioElement = () => {
    getKeepAlive().unlock();
    pitchShifterRef.current?.resume().catch(() => {});
    if (!audioUnlockedRef.current) {
      unlockSingleAudioEl(audioRef.current, true);
    }
  };

  const handlePlayPause = () => {
    unlockAudioElement();

    if (sentences.length === 0) {
      if (parsedPage && !parsedPage.isBlank && !isTranslatingPage) {
        if (!isCurrentlyOnline() && narrationSource === 'translated') {
          pendingAutoContinueRef.current = true;
          setAudioMessage('Offline mode — reading original text with offline voice.');
          onNarrationSourceChange('original');
          return;
        }
        setWaitingForTranslation(true);
        setAudioMessage(
          `Translating Page ${pageNumber} into ${langOption.name} to start listening…`
        );
        onRequestTranslatePage();
      } else {
        setAudioMessage('No speakable text found on this page.');
      }
      return;
    }

    if (isSpeaking) {
      if (engineMode === 'hd' && audioRef.current && !isLoadingSentence) {
        pausedInPlaceRef.current = true;
        audioRef.current.pause();
        isSpeakingRef.current = false;
        onSpeakingChange(false);
      } else {
        stopPlayback(false);
      }
      return;
    }

    if (
      engineMode === 'hd' &&
      pausedInPlaceRef.current &&
      audioRef.current &&
      audioRef.current.src &&
      activeSentenceIndex !== null
    ) {
      pausedInPlaceRef.current = false;
      getKeepAlive().start();
      const { effectiveRate, effectivePitch, effectiveVolume } = computeEffectiveTone(
        currentClipSourceRef.current
      );
      audioRef.current.preservesPitch = true;
      audioRef.current.playbackRate = effectiveRate;
      audioRef.current.volume = effectiveVolume;
      audioRef.current.muted = effectiveVolume <= 0;
      const shifter = getPitchShifter();
      shifter?.setActive(true);
      shifter?.setPitch(effectivePitch);
      shifter?.resume().catch(() => {});
      onSpeakingChange(true);
      audioRef.current.play().catch(() => {
        speakFromIndex(activeSentenceIndex);
      });
      return;
    }

    const startAt = activeSentenceIndex !== null ? activeSentenceIndex : 0;
    speakFromIndex(startAt);
  };

  // Expose imperative controls so Chapter List Play/Pause buttons can unlock mobile audio synchronously on click
  if (controlRef) {
    controlRef.current = {
      unlockAudio: () => {
        unlockAudioElement();
      },
      pausePlayback: () => {
        pendingChapterPlayRef.current = null;
        pendingSentenceStartRef.current = null;
        pendingAutoContinueRef.current = false;
        setWaitingForTranslation(false);
        if (engineModeRef.current === 'hd' && audioRef.current && !isLoadingSentence) {
          pausedInPlaceRef.current = true;
          audioRef.current.pause();
          isSpeakingRef.current = false;
          onSpeakingChange(false);
        } else {
          stopPlayback(false);
        }
      },
      playCurrentPage: () => {
        pendingChapterPlayRef.current = null;
        pendingSentenceStartRef.current = null;
        setAutoAdvance(true);
        autoAdvanceRef.current = true;
        if (!isSpeaking) {
          handlePlayPause();
        }
      },
      playFromSentence: (sentenceIndex, targetPage) => {
        unlockAudioElement();
        pendingChapterPlayRef.current = null;
        setAutoAdvance(true);
        autoAdvanceRef.current = true;
        const destPage = targetPage ?? pageNumberRef.current;
        const safeIdx = Math.max(0, sentenceIndex);
        const hasMatchingTranslation = Boolean(
          translatedPage &&
            translatedPage.pageNumber === destPage &&
            translatedPage.lang === targetLang
        );
        if (
          destPage === pageNumberRef.current &&
          sentencesRef.current.length > 0 &&
          (narrationSource === 'original' || hasMatchingTranslation)
        ) {
          pendingSentenceStartRef.current = null;
          setWaitingForTranslation(false);
          speakFromIndex(Math.min(sentencesRef.current.length - 1, safeIdx));
          return;
        }

        pendingSentenceStartRef.current = {
          targetPage: destPage,
          sentenceIndex: safeIdx,
        };

        if (
          destPage === pageNumberRef.current &&
          narrationSource === 'translated' &&
          !hasMatchingTranslation &&
          parsedPage &&
          parsedPage.pageNumber === destPage &&
          !parsedPage.isBlank
        ) {
          if (!isCurrentlyOnline()) {
            setAudioMessage('Offline mode — resuming original text.');
            onNarrationSourceChange('original');
          } else {
            setWaitingForTranslation(true);
            if (!isTranslatingPage) {
              onRequestTranslatePage();
            }
          }
        }
      },
      queueChapterPlayback: (targetPage, endPage, chapterTitle) => {
        unlockAudioElement();
        pendingSentenceStartRef.current = null;
        setAutoAdvance(true);
        autoAdvanceRef.current = true;
        pendingChapterPlayRef.current = { targetPage, endPage, title: chapterTitle };
      },
    };
  }

  const handleSpeedChange = (newRate: number) => {
    const rounded = Math.round(newRate * 20) / 20;
    setRate(rounded);
    rateRef.current = rounded;
    if (engineMode === 'hd' && audioRef.current) {
      const { effectiveRate } = computeEffectiveTone(currentClipSourceRef.current);
      audioRef.current.preservesPitch = true;
      audioRef.current.playbackRate = effectiveRate;
    } else if (isSpeaking && activeSentenceIndex !== null) {
      speakFromIndex(activeSentenceIndex);
    }
  };

  const applyProfileAudioSettings = (profileId: AiVoiceProfileId) => {
    const loaded = loadVoiceProfileSettings(profileId);
    setPitch(loaded.pitch);
    pitchRef.current = loaded.pitch;
    setVolume(loaded.volume);
    volumeRef.current = loaded.volume;
    if (loaded.volume > 0) {
      lastNonZeroVolumeRef.current = loaded.volume;
    }
    if (audioRef.current) {
      audioRef.current.volume = loaded.volume;
      audioRef.current.muted = loaded.volume <= 0;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = loaded.volume;
      previewAudioRef.current.muted = loaded.volume <= 0;
    }
    if (engineModeRef.current === 'hd') {
      const { effectivePitch } = computeEffectiveTone(currentClipSourceRef.current);
      const shifter = getPitchShifter();
      shifter?.setPitch(effectivePitch);
    }
  };

  const handlePitchChange = (newPitch: number) => {
    const rounded = clampVoicePitch(newPitch);
    setPitch(rounded);
    pitchRef.current = rounded;
    saveVoiceProfileSettings(aiVoiceProfileIdRef.current, { pitch: rounded });
    if (engineMode === 'hd') {
      const { effectivePitch } = computeEffectiveTone(currentClipSourceRef.current);
      const shifter = getPitchShifter();
      shifter?.setPitch(effectivePitch);
      shifter?.resume().catch(() => {});
    } else if (isSpeaking && activeSentenceIndex !== null) {
      speakFromIndex(activeSentenceIndex);
    }
  };

  const handleVolumeChange = (newVolume: number) => {
    const clamped = clampVoiceVolume(newVolume);
    setVolume(clamped);
    volumeRef.current = clamped;
    if (clamped > 0) {
      lastNonZeroVolumeRef.current = clamped;
    }
    saveVoiceProfileSettings(aiVoiceProfileIdRef.current, { volume: clamped });
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped <= 0;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = clamped;
      previewAudioRef.current.muted = clamped <= 0;
    }
    if (engineMode === 'device' && isSpeaking && activeSentenceIndex !== null) {
      speakFromIndex(activeSentenceIndex);
    }
  };

  const handleToggleMute = () => {
    if (volumeRef.current > 0) {
      lastNonZeroVolumeRef.current = volumeRef.current;
      handleVolumeChange(0);
    } else {
      handleVolumeChange(lastNonZeroVolumeRef.current || activeVoiceProfile.defaultVolume || 1.0);
    }
  };

  const stopNeuralPreview = () => {
    previewSessionRef.current++;
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
      previewAbortRef.current = null;
    }
    const el = previewAudioRef.current;
    if (el) {
      el.onended = null;
      el.onerror = null;
      el.onplaying = null;
      el.pause();
      try {
        el.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setPreviewingNeuralId(null);
    setPreviewStatus('idle');
    setPreviewError(null);
  };

  const handleVoiceProfileChange = (nextProfileId: AiVoiceProfileId, closeAfterSelect = false) => {
    unlockAudioElement();
    stopNeuralPreview();
    setAiVoiceProfileId(nextProfileId);
    aiVoiceProfileIdRef.current = nextProfileId;
    applyProfileAudioSettings(nextProfileId);
    const syncedPref = getVoiceStylePreferenceFromProfile(nextProfileId);
    prevVoiceStylePrefRef.current = syncedPref;
    voiceStylePrefRef.current = syncedPref;
    onVoiceStylePreferenceChange?.(syncedPref);
    if (closeAfterSelect) {
      setNeuralMenuOpen(false);
    }

    const wasPlaying = isSpeakingRef.current;
    const resumeIdx = activeSentenceIndexRef.current ?? 0;

    // Automatically switch narration engine to Neural HD when user chooses a Neural TTS voice
    if (engineModeRef.current !== 'hd') {
      stopPlayback(false);
      setEngineMode('hd');
      engineModeRef.current = 'hd';
      if (wasPlaying && sentencesRef.current.length > 0) {
        setTimeout(() => speakFromIndex(resumeIdx), 30);
      }
      return;
    }

    // Re-synthesize current sentence immediately in the newly chosen Neural voice
    if (wasPlaying && activeSentenceIndexRef.current !== null) {
      speakFromIndex(activeSentenceIndexRef.current);
    } else {
      pausedInPlaceRef.current = false;
    }
  };

  const handleStylePreferenceSelect = (nextPref: VoiceStylePreference) => {
    unlockAudioElement();
    stopNeuralPreview();
    prevVoiceStylePrefRef.current = nextPref;
    voiceStylePrefRef.current = nextPref;
    onVoiceStylePreferenceChange?.(nextPref);

    const nextProfileId = getPreferredVoiceProfileForStyle(nextPref, aiVoiceProfileIdRef.current);
    setAiVoiceProfileId(nextProfileId);
    aiVoiceProfileIdRef.current = nextProfileId;
    applyProfileAudioSettings(nextProfileId);

    if (engineModeRef.current !== 'hd') {
      setEngineMode('hd');
      engineModeRef.current = 'hd';
    }
    if (isSpeakingRef.current && activeSentenceIndexRef.current !== null) {
      speakFromIndex(activeSentenceIndexRef.current);
    } else {
      pausedInPlaceRef.current = false;
    }
  };

  const handleExpressivenessChange = (nextExpr: TtsExpressiveness) => {
    unlockAudioElement();
    setExpressiveness(nextExpr);
    expressivenessRef.current = nextExpr;
    if (
      isSpeakingRef.current &&
      engineModeRef.current === 'hd' &&
      activeSentenceIndexRef.current !== null
    ) {
      speakFromIndex(activeSentenceIndexRef.current);
    }
  };

  const handleAdaptiveProsodyToggle = () => {
    unlockAudioElement();
    const next = !adaptiveProsodyRef.current;
    setAdaptiveProsody(next);
    adaptiveProsodyRef.current = next;
    if (
      isSpeakingRef.current &&
      engineModeRef.current === 'hd' &&
      activeSentenceIndexRef.current !== null
    ) {
      speakFromIndex(activeSentenceIndexRef.current);
    }
  };

  const handleStartListeningFromStudio = () => {
    unlockAudioElement();
    stopNeuralPreview();
    setNeuralMenuOpen(false);
    if (engineModeRef.current !== 'hd') {
      setEngineMode('hd');
      engineModeRef.current = 'hd';
    }
    if (isSpeakingRef.current) {
      const resumeIdx = activeSentenceIndexRef.current ?? 0;
      speakFromIndex(resumeIdx);
      return;
    }
    handlePlayPause();
  };

  const handlePreviewNeuralVoice = async (
    profileId: AiVoiceProfileId,
    e: React.MouseEvent
  ) => {
    e.stopPropagation();

    if (previewingNeuralId === profileId) {
      stopNeuralPreview();
      return;
    }

    stopNeuralPreview();
    if (isSpeakingRef.current) {
      stopPlayback(false);
    }

    const session = ++previewSessionRef.current;
    const profile = getAiVoiceProfile(profileId);

    // Synchronously unlock the mounted preview <audio> element INSIDE the tap gesture with a real 250ms silent PCM WAV
    const el = previewAudioRef.current;
    unlockSingleAudioEl(el, false);
    unlockAudioElement();

    const controller = new AbortController();
    previewAbortRef.current = controller;
    setPreviewingNeuralId(profileId);
    setPreviewStatus('loading');
    setPreviewError(null);

    // Native Urdu/Arabic voices preview in their authentic original language; other voices use the active reader language
    const previewLang: LanguageCode = profile.nativeLang ?? effectiveAudioLang;
    const sampleText = getTeacherSampleLine(previewLang, profile.name);
    const sampleKind: SentenceProsodyKind = 'question';

    try {
      const { url, source } = await getSentenceAudioUrl(
        sampleText,
        previewLang,
        profileId,
        controller.signal,
        sampleKind
      );
      if (controller.signal.aborted || previewSessionRef.current !== session) return;
      if (!el) {
        throw new Error('Preview audio element is unavailable.');
      }

      el.onplaying = () => {
        if (previewSessionRef.current === session) {
          setPreviewStatus('playing');
        }
      };
      el.onended = () => {
        if (previewSessionRef.current === session) {
          setPreviewingNeuralId(null);
          setPreviewStatus('idle');
        }
      };
      el.onerror = () => {
        if (previewSessionRef.current === session) {
          setPreviewingNeuralId(null);
          setPreviewStatus('idle');
          setPreviewError(`Unable to play ${profile.name} audio clip in this browser.`);
        }
      };

      const previewSettings = loadVoiceProfileSettings(profileId);
      const previewVolume =
        profileId === aiVoiceProfileIdRef.current
          ? clampVoiceVolume(volumeRef.current)
          : previewSettings.volume;
      el.muted = previewVolume <= 0;
      el.volume = previewVolume;
      el.src = url;
      el.preservesPitch = true;
      el.playbackRate =
        source === 'ai'
          ? rateRef.current
          : Math.max(0.5, Math.min(2.0, rateRef.current * profile.fallbackRate));
      el.load();
      await el.play();
      if (previewSessionRef.current === session) {
        setPreviewStatus('playing');
      }
    } catch (err) {
      if (controller.signal.aborted || previewSessionRef.current !== session) return;

      // Offline fallback: speak preview with local device voice instead of failing silently
      if (!isCurrentlyOnline() && speechSupported) {
        try {
          window.speechSynthesis.cancel();
          const previewSettings = loadVoiceProfileSettings(profileId);
          const utter = new SpeechSynthesisUtterance(sampleText);
          utter.lang = getLanguageOption(previewLang).speechLang;
          utter.rate = rateRef.current;
          utter.pitch = previewSettings.pitch;
          utter.volume = previewSettings.volume;
          utter.onstart = () => {
            if (previewSessionRef.current === session) setPreviewStatus('playing');
          };
          utter.onend = () => {
            if (previewSessionRef.current === session) {
              setPreviewingNeuralId(null);
              setPreviewStatus('idle');
            }
          };
          utter.onerror = () => {
            if (previewSessionRef.current === session) {
              setPreviewingNeuralId(null);
              setPreviewStatus('idle');
            }
          };
          window.speechSynthesis.speak(utter);
          setPreviewError('Offline — previewing with device voice.');
          return;
        } catch {
          // fall through to error message
        }
      }

      const msg =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? `Tap Test on ${profile.name} once more to allow browser audio playback.`
          : `Unable to preview ${profile.name} right now. Please try again.`;
      setPreviewError(msg);
      setPreviewingNeuralId(null);
      setPreviewStatus('idle');
    }
  };

  const handleResetTone = () => {
    const defaults = resetVoiceProfileSettings(aiVoiceProfileIdRef.current);
    handleSpeedChange(1.0);
    setPitch(defaults.pitch);
    pitchRef.current = defaults.pitch;
    setVolume(defaults.volume);
    volumeRef.current = defaults.volume;
    if (defaults.volume > 0) {
      lastNonZeroVolumeRef.current = defaults.volume;
    }
    if (audioRef.current) {
      audioRef.current.volume = defaults.volume;
      audioRef.current.muted = defaults.volume <= 0;
    }
    if (previewAudioRef.current) {
      previewAudioRef.current.volume = defaults.volume;
      previewAudioRef.current.muted = defaults.volume <= 0;
    }
    if (engineMode === 'hd') {
      const { effectivePitch } = computeEffectiveTone(currentClipSourceRef.current);
      const shifter = getPitchShifter();
      shifter?.setPitch(effectivePitch);
    } else if (isSpeaking && activeSentenceIndex !== null) {
      speakFromIndex(activeSentenceIndex);
    }
  };

  const handleEngineSwitch = (nextMode: SpeechEngineMode) => {
    if (nextMode === engineMode) return;
    const wasPlaying = isSpeaking;
    const resumeIdx = activeSentenceIndex ?? 0;
    stopPlayback(false);
    setEngineMode(nextMode);
    engineModeRef.current = nextMode;
    if (nextMode === 'device') {
      refreshSystemVoices();
    }
    if (wasPlaying && sentences.length > 0) {
      setTimeout(() => speakFromIndex(resumeIdx), 30);
    }
  };

  const handleSystemVoiceChange = (nextVoiceId: string) => {
    setSelectedVoiceId(nextVoiceId);
    voiceIdRef.current = nextVoiceId;
    try {
      const storageKey = `bhashabook-system-voice::${langOption.speechLang}`;
      if (nextVoiceId) {
        localStorage.setItem(storageKey, nextVoiceId);
      } else {
        localStorage.removeItem(storageKey);
      }
    } catch {
      // ignore storage errors
    }

    const wasPlaying = isSpeaking;
    const resumeIdx = activeSentenceIndex ?? 0;
    // Automatically switch narration engine to System Voice when a user chooses a Web Speech API voice
    if (engineModeRef.current !== 'device') {
      stopPlayback(false);
      setEngineMode('device');
      engineModeRef.current = 'device';
      if (wasPlaying && sentences.length > 0) {
        setTimeout(() => speakFromIndex(resumeIdx), 30);
      }
      return;
    }

    if (wasPlaying && activeSentenceIndex !== null) {
      speakFromIndex(activeSentenceIndex);
    }
  };

  const handlePreviewSystemVoice = () => {
    if (!speechSupported) return;
    refreshSystemVoices();
    const chosenEntry = sortedVoices.find((entry) => entry.id === voiceIdRef.current);
    const sampleSource =
      sentences[activeSentenceIndex ?? 0]?.text ||
      (langOption.code === 'hi'
        ? 'नमस्ते, यह आपकी चयनित सिस्टम आवाज़ का नमूना है।'
        : `Hello, this is a preview of ${chosenEntry?.voice.name || 'your selected system voice'}.`);
    const sampleText = sampleSource.slice(0, 90);

    try {
      if (isSpeaking) {
        stopPlayback(false);
      } else {
        window.speechSynthesis.cancel();
      }
      const utter = new SpeechSynthesisUtterance(sampleText);
      utter.lang = chosenEntry?.voice.lang || langOption.speechLang;
      utter.rate = rateRef.current;
      utter.pitch = pitchRef.current;
      utter.volume = clampVoiceVolume(volumeRef.current);
      if (chosenEntry) {
        utter.voice = chosenEntry.voice;
      }
      window.speechSynthesis.speak(utter);
    } catch {
      setAudioMessage('Unable to preview system voice in this browser.');
    }
  };

  // Referentially stable wrappers so React.memo(SystemVoiceSelect) never re-renders unnecessarily
  const handleSystemVoiceChangeRef = useRef(handleSystemVoiceChange);
  handleSystemVoiceChangeRef.current = handleSystemVoiceChange;
  const handlePreviewSystemVoiceRef = useRef(handlePreviewSystemVoice);
  handlePreviewSystemVoiceRef.current = handlePreviewSystemVoice;

  const onSystemVoiceChangeStable = useCallback((nextVoiceId: string) => {
    handleSystemVoiceChangeRef.current(nextVoiceId);
  }, []);

  const onPreviewSystemVoiceStable = useCallback(() => {
    handlePreviewSystemVoiceRef.current();
  }, []);

  const handleDownloadAudio = async () => {
    const useOriginal = narrationSource === 'original' || !translatedPage;
    const narrationText = useOriginal
      ? parsedPage
        ? parsedPage.blocks.map((b) => b.text).join('\n\n')
        : ''
      : buildAudiobookText(translatedPage);

    if (!narrationText.trim()) {
      setAudioMessage('No text available on this page to generate audio.');
      return;
    }

    setIsDownloadingAudio(true);
    setAudioMessage(null);
    try {
      const effectiveLang: LanguageCode =
        useOriginal || targetLang === 'orig' ? detectedOriginalLang : targetLang;
      const effectiveLangOption = getLanguageOption(effectiveLang);
      const prefOption = getVoiceStylePreferenceOption(voiceStylePrefRef.current);
      const { blob, ext, model } = await synthesizePageAudio({
        text: narrationText,
        voiceName: activeVoiceProfile.voiceName,
        voiceStyle: `${prefOption.styleDirective}. ${activeVoiceProfile.style}`,
        languageName: effectiveLangOption.name,
        targetLang: effectiveLang,
        sentenceKind: 'narration',
        modelTier: activeVoiceProfile.modelTier,
        expressiveness: expressivenessRef.current,
        timeoutMs: 75000,
      });
      if (model && model.startsWith('gemini-')) {
        setLiveNeuralModel(model);
      }
      const slug = bookTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 36);
      const fileName = `${slug || 'audiobook'}-p${pageNumber}-${effectiveLang}-${activeVoiceProfile.id}.${ext}`;
      downloadBlob(blob, fileName);
      setAudioMessage(
        `Downloaded ${fileName} (${activeVoiceProfile.name} · ${activeVoiceProfile.tagline})`
      );
    } catch (err) {
      setAudioMessage(
        err instanceof Error ? err.message : 'Unable to generate downloadable audio.'
      );
    } finally {
      setIsDownloadingAudio(false);
    }
  };

  const hasText = sentences.length > 0;
  const canTranslateAndPlay = Boolean(parsedPage && !parsedPage.isBlank);
  const canClickListen = hasText || canTranslateAndPlay;
  const currentPos = activeSentenceIndex !== null ? activeSentenceIndex + 1 : 0;
  const isCustomTone =
    Math.abs(rate - 1.0) > 0.01 ||
    Math.abs(pitch - activeVoiceProfile.defaultPitch) > 0.01 ||
    Math.abs(volume - activeVoiceProfile.defaultVolume) > 0.01;

  // Build speed-adjusted chapter timeline structure once per page/chapter/rate change
  // (decoupled from activeSentenceIndex & sentenceProgress so playback ticks cost <0.01ms)
  const chapterTimelineBase = useMemo(() => {
    const startPage = currentChapter ? Math.max(1, currentChapter.startPage) : pageNumber;
    const endPage = currentChapter
      ? Math.min(numPages, Math.max(startPage, currentChapter.endPage))
      : pageNumber;

    const speedDivisor = Math.max(0.5, rate);
    const sentenceBaseDurations = sentences.map((s) => estimateSentenceBaseSeconds(s.text));
    const sentenceDurationsSec = new Array<number>(sentenceBaseDurations.length);
    const sentenceStartsSec = new Array<number>(sentenceBaseDurations.length);
    const sentenceIndexMap = new Map<number, number>();

    let currentPageFromSentences = 0;
    let accumSentenceSec = 0;
    for (let i = 0; i < sentenceBaseDurations.length; i++) {
      const baseDur = sentenceBaseDurations[i];
      currentPageFromSentences += baseDur;
      const scaledDur = baseDur / speedDivisor;
      sentenceStartsSec[i] = accumSentenceSec;
      sentenceDurationsSec[i] = scaledDur;
      accumSentenceSec += scaledDur;
      sentenceIndexMap.set(sentences[i].globalIndex, i);
    }

    const parsedWordCount = parsedPage
      ? parsedPage.blocks.reduce(
          (acc, b) => acc + b.text.trim().split(/\s+/).filter(Boolean).length,
          0
        )
      : 0;
    const currentPageBaseSec =
      currentPageFromSentences > 0
        ? currentPageFromSentences
        : parsedWordCount > 0
        ? Math.max(8, parsedWordCount / 2.46)
        : 45;

    // Derive fallback average page duration from known translated pages in this chapter
    const knownDurations: number[] = [];
    if (currentPageBaseSec > 0) knownDurations.push(currentPageBaseSec);
    for (const [pgKey, wc] of Object.entries(chapterPageWordCounts)) {
      const pNum = Number(pgKey);
      if (pNum >= startPage && pNum <= endPage && pNum !== pageNumber && wc > 0) {
        knownDurations.push(Math.max(10, wc / 2.46));
      }
    }
    const avgPageBaseSec =
      knownDurations.length > 0
        ? knownDurations.reduce((a, b) => a + b, 0) / knownDurations.length
        : 55;

    const pages: Array<{ pageNumber: number; startSec: number; durationSec: number }> = [];
    let cursorSec = 0;

    for (let p = startPage; p <= endPage; p++) {
      let baseSec = avgPageBaseSec;
      if (p === pageNumber) {
        baseSec = currentPageBaseSec;
      } else if (chapterPageWordCounts[p] && chapterPageWordCounts[p] > 0) {
        baseSec = Math.max(8, chapterPageWordCounts[p] / 2.46);
      }
      const durationSec = Math.max(4, baseSec / speedDivisor);
      pages.push({ pageNumber: p, startSec: cursorSec, durationSec });
      cursorSec += durationSec;
    }

    const totalSec = Math.max(1, cursorSec);
    const currentPageSeg = pages.find((seg) => seg.pageNumber === pageNumber) ?? pages[0] ?? null;

    return {
      startPage,
      endPage,
      chapterLabel: currentChapter?.title || `Page ${pageNumber}`,
      pages,
      currentPageSeg,
      sentenceDurationsSec,
      sentenceStartsSec,
      sentenceIndexMap,
      totalSec,
    };
  }, [
    currentChapter,
    pageNumber,
    numPages,
    sentences,
    parsedPage,
    chapterPageWordCounts,
    rate,
  ]);

  // O(1) elapsed/remaining calculation on sentence progress ticks
  const chapterTimeline = useMemo(() => {
    let currentPageElapsedSec = 0;
    const currentPageSeg = chapterTimelineBase.currentPageSeg;
    if (currentPageSeg && activeSentenceIndex !== null) {
      const idxInList = chapterTimelineBase.sentenceIndexMap.get(activeSentenceIndex);
      if (idxInList !== undefined) {
        const scaledElapsed =
          chapterTimelineBase.sentenceStartsSec[idxInList] +
          chapterTimelineBase.sentenceDurationsSec[idxInList] *
            Math.min(1, Math.max(0, sentenceProgress));
        currentPageElapsedSec = Math.min(currentPageSeg.durationSec, scaledElapsed);
      }
    }

    const elapsedSec = Math.min(
      chapterTimelineBase.totalSec,
      Math.max(0, (currentPageSeg?.startSec ?? 0) + currentPageElapsedSec)
    );
    const remainingSec = Math.max(0, chapterTimelineBase.totalSec - elapsedSec);

    return {
      ...chapterTimelineBase,
      elapsedSec,
      remainingSec,
    };
  }, [chapterTimelineBase, activeSentenceIndex, sentenceProgress]);

  const commitSeek = (targetSec: number) => {
    const clampedSec = Math.max(0, Math.min(chapterTimeline.totalSec, targetSec));
    const seg =
      chapterTimeline.pages.find(
        (p) => clampedSec >= p.startSec && clampedSec <= p.startSec + p.durationSec
      ) ?? chapterTimeline.pages[chapterTimeline.pages.length - 1];
    if (!seg) return;

    const offsetInPage = Math.max(0, clampedSec - seg.startSec);
    const fraction = Math.min(0.999, Math.max(0, offsetInPage / Math.max(1, seg.durationSec)));

    // Seeking within the currently displayed page
    if (seg.pageNumber === pageNumber) {
      if (sentences.length === 0) {
        if (canTranslateAndPlay && !isTranslatingPage) {
          pendingSeekRef.current = { targetPage: pageNumber, fraction, autoPlay: true };
          if (!isCurrentlyOnline() && narrationSource === 'translated') {
            setAudioMessage('Offline mode — reading original text.');
            onNarrationSourceChange('original');
            return;
          }
          setWaitingForTranslation(true);
          onRequestTranslatePage();
        }
        return;
      }

      let accum = 0;
      let targetIdx = sentences.length - 1;
      let intraRatio = 0;
      for (let i = 0; i < chapterTimeline.sentenceDurationsSec.length; i++) {
        const dur = chapterTimeline.sentenceDurationsSec[i];
        if (offsetInPage <= accum + dur || i === chapterTimeline.sentenceDurationsSec.length - 1) {
          targetIdx = i;
          intraRatio = Math.min(0.95, Math.max(0, (offsetInPage - accum) / Math.max(0.2, dur)));
          break;
        }
        accum += dur;
      }

      const targetSpan = sentences[targetIdx];
      // Fast-path exact intra-sentence seek when already on that HD audio clip
      if (
        engineMode === 'hd' &&
        targetSpan &&
        targetSpan.globalIndex === activeSentenceIndex &&
        audioRef.current &&
        Number.isFinite(audioRef.current.duration) &&
        audioRef.current.duration > 0
      ) {
        audioRef.current.currentTime = intraRatio * audioRef.current.duration;
        setSentenceProgress(intraRatio);
        return;
      }

      unlockAudioElement();
      setSentenceProgress(0);
      speakFromIndex(targetIdx);
      return;
    }

    // Seeking to another page inside the current chapter
    if (onSeekToPage) {
      unlockAudioElement();
      pendingSeekRef.current = {
        targetPage: seg.pageNumber,
        fraction,
        autoPlay: true,
      };
      onSeekToPage(seg.pageNumber);
    }
  };

  const resolveTimelinePoint = (targetSec: number) => {
    const clampedSec = Math.max(0, Math.min(chapterTimeline.totalSec, targetSec));
    const percent = Math.min(100, Math.max(0, (clampedSec / Math.max(1, chapterTimeline.totalSec)) * 100));
    const seg =
      chapterTimeline.pages.find(
        (p) => clampedSec >= p.startSec && clampedSec <= p.startSec + p.durationSec
      ) ?? chapterTimeline.pages[chapterTimeline.pages.length - 1];
    const targetPage = seg?.pageNumber ?? pageNumber;

    let sentencePreview: string | null = null;
    if (seg && targetPage === pageNumber && sentences.length > 0) {
      const offsetInPage = Math.max(0, clampedSec - seg.startSec);
      let accum = 0;
      for (let i = 0; i < chapterTimeline.sentenceDurationsSec.length; i++) {
        const dur = chapterTimeline.sentenceDurationsSec[i];
        if (offsetInPage <= accum + dur || i === chapterTimeline.sentenceDurationsSec.length - 1) {
          const text = sentences[i]?.text?.trim() ?? '';
          if (text) {
            sentencePreview = text.length > 56 ? `${text.slice(0, 56).trim()}…` : text;
          }
          break;
        }
        accum += dur;
      }
    }

    return { sec: clampedSec, percent, pageNumber: targetPage, sentencePreview };
  };

  const clientXToTimelineSec = (clientX: number): number | null => {
    const track = timelineTrackRef.current;
    if (!track) return null;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return ratio * chapterTimeline.totalSec;
  };

  const isTimelineDisabled = !canClickListen && chapterTimeline.pages.length <= 1;

  const displayedElapsedSec = scrubSec !== null ? scrubSec : chapterTimeline.elapsedSec;
  const displayedRemainingSec = Math.max(0, chapterTimeline.totalSec - displayedElapsedSec);
  const progressPercent = Math.min(
    100,
    Math.max(0, (displayedElapsedSec / Math.max(1, chapterTimeline.totalSec)) * 100)
  );
  const activePageSeg = chapterTimelineBase.currentPageSeg;
  const previewSec = scrubSec !== null ? scrubSec : hoverSec;
  const previewInfo = previewSec !== null ? resolveTimelinePoint(previewSec) : null;
  const scrubTargetPage = previewInfo?.pageNumber ?? null;

  // Sentence tick positions for single-page timelines (only recomputes on page/rate change)
  const sentenceTickPercents = useMemo(() => {
    if (chapterTimelineBase.pages.length !== 1) return [];
    const count = chapterTimelineBase.sentenceDurationsSec.length;
    if (count < 2 || count > 36) return [];
    const total = Math.max(1, chapterTimelineBase.totalSec);
    const ticks: number[] = [];
    let accum = 0;
    for (let i = 0; i < count - 1; i++) {
      accum += chapterTimelineBase.sentenceDurationsSec[i];
      ticks.push((accum / total) * 100);
    }
    return ticks;
  }, [chapterTimelineBase]);

  const sleepDisplay =
    sleepSecondsLeft > 0
      ? `${Math.floor(sleepSecondsLeft / 60)}:${String(sleepSecondsLeft % 60).padStart(2, '0')}`
      : null;

  // Keep Media Session metadata, position state & lock-screen / Bluetooth controls in sync
  const mediaHandlersRef = useRef({
    onPlay: () => {},
    onPause: () => {},
    onStop: () => {},
    onPreviousTrack: () => {},
    onNextTrack: () => {},
    onSeekBackward: () => {},
    onSeekForward: () => {},
  });

  mediaHandlersRef.current = {
    onPlay: () => {
      if (!isSpeakingRef.current) {
        handlePlayPause();
      }
    },
    onPause: () => {
      if (isSpeakingRef.current) {
        handlePlayPause();
      }
    },
    onStop: () => {
      pendingAutoContinueRef.current = false;
      pendingChapterPlayRef.current = null;
      stopPlayback(true);
    },
    onPreviousTrack: () => {
      const idx = activeSentenceIndexRef.current ?? 0;
      if (idx > 0 && sentencesRef.current.length > 0) {
        speakFromIndex(idx - 1);
      } else if (pageNumberRef.current > 1 && onSeekToPage) {
        pendingSeekRef.current = {
          targetPage: pageNumberRef.current - 1,
          fraction: 0,
          autoPlay: true,
        };
        onSeekToPage(pageNumberRef.current - 1);
      }
    },
    onNextTrack: () => {
      const idx = activeSentenceIndexRef.current ?? -1;
      if (idx + 1 < sentencesRef.current.length) {
        speakFromIndex(idx + 1);
      } else if (pageNumberRef.current < numPagesRef.current) {
        pendingAutoContinueRef.current = true;
        onAdvancePage();
      }
    },
    onSeekBackward: () => {
      commitSeek(Math.max(0, chapterTimeline.elapsedSec - 15));
    },
    onSeekForward: () => {
      commitSeek(Math.min(chapterTimeline.totalSec, chapterTimeline.elapsedSec + 15));
    },
  };

  useEffect(() => {
    return registerMediaSessionHandlers({
      onPlay: () => mediaHandlersRef.current.onPlay(),
      onPause: () => mediaHandlersRef.current.onPause(),
      onStop: () => mediaHandlersRef.current.onStop(),
      onPreviousTrack: () => mediaHandlersRef.current.onPreviousTrack(),
      onNextTrack: () => mediaHandlersRef.current.onNextTrack(),
      onSeekBackward: () => mediaHandlersRef.current.onSeekBackward(),
      onSeekForward: () => mediaHandlersRef.current.onSeekForward(),
    });
  }, []);

  useEffect(() => {
    const state: 'playing' | 'paused' | 'none' = isSpeaking
      ? 'playing'
      : activeSentenceIndex !== null
      ? 'paused'
      : 'none';
    updateMediaSessionState({
      title: `${bookTitle} · Page ${pageNumber}`,
      artist: bookAuthor || 'BhashaBook Audiobook',
      album: chapterTimeline.chapterLabel,
      artworkUrl: bookCoverUrl,
      playbackState: state,
      durationSec: chapterTimeline.totalSec,
      positionSec: chapterTimeline.elapsedSec,
      playbackRate: rate,
    });
  }, [
    bookTitle,
    bookAuthor,
    bookCoverUrl,
    pageNumber,
    chapterTimeline.chapterLabel,
    chapterTimeline.totalSec,
    Math.floor(chapterTimeline.elapsedSec),
    isSpeaking,
    activeSentenceIndex,
    rate,
  ]);

  const isNeuralEngineActive = aiAvailable || Boolean(liveNeuralModel);

  return (
    <div className="no-print sticky bottom-0 z-20 shrink-0 border-t border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#141312]">
      <audio ref={audioRef} playsInline preload="auto" className="hidden" />
      <audio ref={previewAudioRef} playsInline preload="auto" className="hidden" />

      {audioMessage && (
        <div className="px-4 py-1.5 text-xs bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-b border-amber-200/70 dark:border-amber-900/50 flex items-center justify-between gap-2">
          <span className="truncate">{audioMessage}</span>
          <button
            type="button"
            onClick={() => setAudioMessage(null)}
            className="text-xs underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Visual Chapter Audio Timeline & Click-to-Seek Progress Bar */}
      <div className="border-b border-stone-200/75 sepia:border-[#DFD4BC]/80 dark:border-stone-800/80">
        <div className="w-full px-4 sm:px-6 pt-2.5 pb-2 flex items-center gap-3">
          {/* Elapsed Time & Chapter Context */}
          <div className="flex items-center gap-2 shrink-0 min-w-0">
            <span className="font-mono-num tabular-nums text-[11px] font-medium text-stone-700 dark:text-stone-300 w-10 sm:w-11 text-right">
              {formatAudioDuration(displayedElapsedSec)}
            </span>
            <span
              title={chapterTimeline.chapterLabel}
              className="hidden md:inline-block text-[11px] text-stone-500 dark:text-stone-400 truncate max-w-[180px]"
            >
              {scrubSec !== null && scrubTargetPage !== null && scrubTargetPage !== pageNumber
                ? `Seek to Page ${scrubTargetPage}`
                : chapterTimeline.chapterLabel}
            </span>
          </div>

          {/* Interactive Visual Timeline Rail (Click-to-Seek, Drag-to-Scrub, Keyboard Accessible) */}
          <div
            ref={timelineTrackRef}
            role="slider"
            tabIndex={isTimelineDisabled ? -1 : 0}
            aria-label={`Seek chapter audio timeline (${chapterTimeline.chapterLabel})`}
            aria-disabled={isTimelineDisabled}
            aria-valuemin={0}
            aria-valuemax={Math.round(chapterTimeline.totalSec)}
            aria-valuenow={Math.round(displayedElapsedSec)}
            aria-valuetext={`${formatAudioDuration(displayedElapsedSec)} of ${formatAudioDuration(chapterTimeline.totalSec)}, ${formatAudioDuration(displayedRemainingSec)} remaining in ${chapterTimeline.chapterLabel}`}
            onPointerDown={(e) => {
              if (isTimelineDisabled || e.button !== 0) return;
              const nextSec = clientXToTimelineSec(e.clientX);
              if (nextSec === null) return;
              e.preventDefault();
              isDraggingTimelineRef.current = true;
              setScrubSec(nextSec);
              scrubSecRef.current = nextSec;
              try {
                e.currentTarget.setPointerCapture(e.pointerId);
              } catch {
                // ignore pointer capture fallback
              }
            }}
            onPointerMove={(e) => {
              if (isTimelineDisabled) return;
              const nextSec = clientXToTimelineSec(e.clientX);
              if (nextSec === null) return;
              if (isDraggingTimelineRef.current) {
                setScrubSec(nextSec);
                scrubSecRef.current = nextSec;
              } else {
                const quantizedSec = Math.round(nextSec);
                setHoverSec((prev) => (prev === quantizedSec ? prev : quantizedSec));
              }
            }}
            onPointerUp={(e) => {
              if (!isDraggingTimelineRef.current) return;
              isDraggingTimelineRef.current = false;
              const releaseSec = clientXToTimelineSec(e.clientX) ?? scrubSecRef.current;
              setScrubSec(null);
              scrubSecRef.current = null;
              try {
                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              } catch {
                // ignore
              }
              if (releaseSec !== null) {
                commitSeek(releaseSec);
              }
            }}
            onPointerCancel={() => {
              isDraggingTimelineRef.current = false;
              setScrubSec(null);
              scrubSecRef.current = null;
            }}
            onPointerLeave={() => {
              if (!isDraggingTimelineRef.current) {
                setHoverSec(null);
              }
            }}
            onKeyDown={(e) => {
              if (isTimelineDisabled) return;
              const base = chapterTimeline.elapsedSec;
              let target: number | null = null;
              if (e.key === 'ArrowRight' || e.key === 'ArrowUp') target = base + 5;
              else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') target = base - 5;
              else if (e.key === 'PageUp') target = base + 15;
              else if (e.key === 'PageDown') target = base - 15;
              else if (e.key === 'Home') target = 0;
              else if (e.key === 'End') target = chapterTimeline.totalSec;
              if (target !== null) {
                e.preventDefault();
                commitSeek(target);
              }
            }}
            className={`relative flex-1 h-6 flex items-center select-none touch-none group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700/60 dark:focus-visible:ring-amber-400/60 rounded ${
              isTimelineDisabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
            }`}
          >
            {/* Floating Hover / Scrub Preview Tooltip */}
            {previewInfo && !isTimelineDisabled && (
              <div
                style={{
                  left: `${Math.min(92, Math.max(8, previewInfo.percent))}%`,
                }}
                className="pointer-events-none absolute -top-9 -translate-x-1/2 z-30 max-w-[260px] px-2.5 py-1 rounded-md bg-stone-900 dark:bg-stone-100 text-stone-50 dark:text-stone-900 shadow-md text-[11px] leading-tight whitespace-nowrap flex items-center gap-1.5"
              >
                <span className="font-mono-num tabular-nums font-semibold">
                  {formatAudioDuration(previewInfo.sec)}
                </span>
                {chapterTimeline.pages.length > 1 && (
                  <span className="text-stone-300 dark:text-stone-600">
                    · p.{previewInfo.pageNumber}
                  </span>
                )}
                {previewInfo.sentencePreview && (
                  <span className="hidden sm:inline text-stone-300 dark:text-stone-600 truncate max-w-[165px]">
                    · {previewInfo.sentencePreview}
                  </span>
                )}
              </div>
            )}

            {/* Base Timeline Track */}
            <div className="w-full h-1.5 group-hover:h-2 transition-[height] duration-150 rounded-full bg-stone-200/90 sepia:bg-[#DFD4BC] dark:bg-stone-800 overflow-hidden relative">
              {/* Highlight Current Page Band inside Multi-Page Chapter */}
              {activePageSeg && chapterTimeline.pages.length > 1 && (
                <div
                  aria-hidden="true"
                  style={{
                    left: `${(activePageSeg.startSec / Math.max(1, chapterTimeline.totalSec)) * 100}%`,
                    width: `${(activePageSeg.durationSec / Math.max(1, chapterTimeline.totalSec)) * 100}%`,
                  }}
                  className="absolute top-0 bottom-0 bg-amber-700/15 dark:bg-amber-400/15 pointer-events-none"
                />
              )}

              {/* Subtle Hover Target Fill */}
              {hoverSec !== null && scrubSec === null && previewInfo && (
                <div
                  aria-hidden="true"
                  style={{ width: `${previewInfo.percent}%` }}
                  className="absolute inset-y-0 left-0 bg-stone-400/35 dark:bg-stone-500/35 pointer-events-none"
                />
              )}

              {/* Filled Chapter Progress */}
              <div
                style={{ width: `${progressPercent}%` }}
                className="relative h-full bg-amber-700 dark:bg-amber-500 transition-[width] duration-150 ease-out"
              />

              {/* Multi-Page Chapter Segment Boundary Ticks */}
              {chapterTimeline.pages.length > 1 && chapterTimeline.pages.length <= 28 && (
                <>
                  {chapterTimeline.pages.slice(1).map((seg) => (
                    <span
                      key={seg.pageNumber}
                      aria-hidden="true"
                      style={{
                        left: `${(seg.startSec / Math.max(1, chapterTimeline.totalSec)) * 100}%`,
                      }}
                      className="absolute top-0 bottom-0 w-px bg-[#FAF9F5]/90 sepia:bg-[#F4ECD8]/90 dark:bg-[#141312]/75 pointer-events-none"
                    />
                  ))}
                </>
              )}

              {/* Single-Page Sentence Rhythm Ticks */}
              {sentenceTickPercents.length > 0 && (
                <>
                  {sentenceTickPercents.map((pct, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      style={{ left: `${pct}%` }}
                      className="absolute top-0 bottom-0 w-px bg-stone-400/35 dark:bg-stone-600/40 pointer-events-none"
                    />
                  ))}
                </>
              )}
            </div>

            {/* Hover Guide Hairline */}
            {hoverSec !== null && scrubSec === null && previewInfo && !isTimelineDisabled && (
              <span
                aria-hidden="true"
                style={{ left: `${previewInfo.percent}%` }}
                className="absolute top-1 bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-stone-600/70 dark:bg-stone-300/70 pointer-events-none"
              />
            )}

            {/* Visual Playhead / Scrubber Thumb */}
            <span
              aria-hidden="true"
              style={{ left: `${progressPercent}%` }}
              className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-amber-700 dark:bg-amber-400 ring-2 ring-[#FAF9F5] sepia:ring-[#F4ECD8] dark:ring-[#141312] shadow-sm pointer-events-none transition-transform duration-150 ${
                scrubSec !== null ? 'scale-125' : 'scale-95 group-hover:scale-115'
              }`}
            />
          </div>

          {/* Remaining Duration, Total Duration & Chapter Progress */}
          <div className="flex items-center gap-1.5 shrink-0 font-mono-num tabular-nums text-[11px] whitespace-nowrap">
            <span
              title={`Remaining duration in "${chapterTimeline.chapterLabel}" at ${rate.toFixed(2).replace(/0$/, '')}x speed`}
              className="font-medium text-stone-700 dark:text-stone-300"
            >
              -{formatAudioDuration(displayedRemainingSec)}
            </span>
            <span className="hidden sm:inline text-stone-400 dark:text-stone-500">
              / {formatAudioDuration(chapterTimeline.totalSec)}
            </span>
            <span className="hidden md:inline text-stone-400 dark:text-stone-500">
              · {Math.round(progressPercent)}%
            </span>
            {chapterTimeline.endPage > chapterTimeline.startPage && (
              <span className="hidden lg:inline text-stone-400 dark:text-stone-500">
                · p.{scrubTargetPage ?? pageNumber}/{chapterTimeline.endPage}
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        {/* Left Zone: Aligned Playback Transport */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label="Audio playback controls"
            className="inline-flex items-center gap-1.5"
          >
            <button
              type="button"
              disabled={!hasText}
              onClick={() => {
                unlockAudioElement();
                speakFromIndex(Math.max(0, (activeSentenceIndex ?? 0) - 1));
              }}
              aria-label="Previous sentence"
              title="Previous sentence"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1B1A18] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-35 transition-colors cursor-pointer shrink-0"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!canClickListen || waitingForTranslation}
              onClick={handlePlayPause}
              aria-label={isSpeaking ? 'Pause audiobook' : 'Play audiobook'}
              className="h-10 min-w-[106px] px-4 inline-flex items-center justify-center gap-2 rounded-lg text-sm font-semibold bg-amber-700 hover:bg-amber-800 text-white disabled:opacity-35 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {waitingForTranslation || isLoadingSentence ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>{waitingForTranslation ? 'Translating…' : 'Loading…'}</span>
                </>
              ) : isSpeaking ? (
                <>
                  <Pause className="w-4 h-4 shrink-0" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 shrink-0" />
                  <span>Listen</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!hasText}
              onClick={() => {
                unlockAudioElement();
                speakFromIndex(
                  Math.min(sentences.length - 1, (activeSentenceIndex ?? -1) + 1)
                );
              }}
              aria-label="Next sentence"
              title="Next sentence"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1B1A18] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-35 transition-colors cursor-pointer shrink-0"
            >
              <SkipForward className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!isSpeaking && activeSentenceIndex === null}
              onClick={() => stopPlayback(true)}
              aria-label="Stop playback"
              title="Stop playback"
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1B1A18] text-stone-600 hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-30 transition-colors cursor-pointer shrink-0"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          </div>

          <span className="hidden sm:inline-block font-mono-num tabular-nums text-xs text-stone-500 dark:text-stone-400 whitespace-nowrap pl-1">
            {hasText
              ? `${currentPos}/${sentences.length}`
              : canTranslateAndPlay
              ? 'Ready'
              : 'No text'}
          </span>
        </div>

        {/* Center Zone: Distinct Speed & Pitch Sliders + Volume */}
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3 min-w-0 flex-1">
          {/* Speed Slider Module */}
          <label className="inline-flex items-center gap-2.5 h-9 px-3 rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#F5F3EE]/85 sepia:bg-[#EFE5CE]/80 dark:bg-[#1B1A18] text-xs text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
            <span className="font-medium text-stone-600 dark:text-stone-400 min-w-[38px]">
              Speed
            </span>
            <input
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={rate}
              onChange={(e) => handleSpeedChange(parseFloat(e.target.value))}
              aria-label="Playback speed"
              className="w-20 sm:w-24 accent-amber-700 cursor-pointer"
            />
            <span className="font-mono-num tabular-nums w-9 text-right text-stone-900 dark:text-stone-100 font-medium">
              {rate.toFixed(2).replace(/0$/, '')}x
            </span>
          </label>

          {/* Pitch Slider Module (persisted per voice profile) */}
          <label className="inline-flex items-center gap-2.5 h-9 px-3 rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#F5F3EE]/85 sepia:bg-[#EFE5CE]/80 dark:bg-[#1B1A18] text-xs text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
            <span className="font-medium text-stone-600 dark:text-stone-400 min-w-[32px]">
              Pitch
            </span>
            <input
              type="range"
              min={0.5}
              max={1.8}
              step={0.05}
              value={pitch}
              onChange={(e) => handlePitchChange(parseFloat(e.target.value))}
              aria-label={`Playback pitch for ${activeVoiceProfile.name}`}
              className="w-20 sm:w-24 accent-amber-700 cursor-pointer"
            />
            <span className="font-mono-num tabular-nums w-9 text-right text-stone-900 dark:text-stone-100 font-medium">
              {pitch.toFixed(2).replace(/0$/, '')}x
            </span>
          </label>

          {/* Volume Slider with Mute Toggle */}
          <div className="hidden md:inline-flex items-center gap-2 h-9 px-2.5 rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#F5F3EE]/85 sepia:bg-[#EFE5CE]/80 dark:bg-[#1B1A18] text-xs text-stone-700 dark:text-stone-300 whitespace-nowrap shrink-0">
            <button
              type="button"
              onClick={handleToggleMute}
              title={volume <= 0 ? 'Unmute audio' : 'Mute audio'}
              aria-label={volume <= 0 ? 'Unmute audio' : 'Mute audio'}
              className="h-6 w-6 inline-flex items-center justify-center rounded text-stone-600 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer shrink-0"
            >
              {volume <= 0 ? (
                <VolumeX className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
              ) : volume < 0.5 ? (
                <Volume1 className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => handleVolumeChange(parseFloat(e.target.value))}
              aria-label={`Playback volume for ${activeVoiceProfile.name}`}
              className="w-16 xl:w-20 accent-amber-700 cursor-pointer"
            />
            <span className="font-mono-num tabular-nums w-8 text-right text-stone-800 dark:text-stone-200">
              {Math.round(volume * 100)}%
            </span>
          </div>

          {isCustomTone && (
            <button
              type="button"
              onClick={handleResetTone}
              title={`Reset speed, pitch (${activeVoiceProfile.defaultPitch.toFixed(2).replace(/0$/, '')}x), and volume (${Math.round(activeVoiceProfile.defaultVolume * 100)}%) to ${activeVoiceProfile.name} defaults`}
              aria-label="Reset speed, pitch, and volume to voice profile defaults"
              className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 sepia:border-[#DFD4BC] dark:border-stone-800 text-xs font-medium text-stone-600 hover:text-stone-950 dark:text-stone-300 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>

        {/* Right Zone: Voice Engine, Active Voice Selector, Source, Timer & Audio Export */}
        <div className="flex flex-wrap items-center justify-end gap-2 shrink-0">
          {/* Engine Toggle: Neural TTS vs System Voice */}
          <div
            role="group"
            aria-label="Speech engine"
            className="inline-flex items-center rounded-lg border border-stone-300/90 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] p-1 gap-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => handleEngineSwitch('hd')}
              aria-pressed={engineMode === 'hd'}
              title={
                aiAvailable
                  ? 'Neural studio TTS voices with free HD fallback'
                  : 'Natural multi-language HD audio with neural voice profiles'
              }
              className={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                engineMode === 'hd'
                  ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
              }`}
            >
              Neural
            </button>
            <button
              type="button"
              disabled={!speechSupported}
              onClick={() => handleEngineSwitch('device')}
              aria-pressed={engineMode === 'device'}
              title={
                speechSupported
                  ? `System voices via Web Speech API (${sortedVoices.length} available)`
                  : 'Web Speech API is not supported in this browser'
              }
              className={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap disabled:opacity-40 transition-colors ${
                engineMode === 'device'
                  ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
              }`}
            >
              System
            </button>
          </div>

          {/* Active Voice Selector (shows Neural Studio in Neural mode, System dropdown in System mode) */}
          <div ref={neuralDropdownRef} className="relative shrink-0">
            {engineMode === 'hd' ? (
              <button
                ref={neuralTriggerRef}
                type="button"
                onClick={() => {
                  unlockAudioElement();
                  setPreviewError(null);
                  setNeuralMenuOpen((prev) => !prev);
                }}
                aria-haspopup="dialog"
                aria-expanded={neuralMenuOpen}
                aria-label="Choose neural TTS voice and teaching style"
                title={`Neural TTS Voice: ${activeVoiceProfile.name} (${activeVoiceProfile.tagline}) — ${activeVoiceProfile.description}`}
                className="h-9 px-3 inline-flex items-center gap-1.5 rounded-lg border border-amber-700/50 dark:border-amber-500/50 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-stone-900 dark:text-stone-100 text-xs font-medium hover:border-amber-700 dark:hover:border-amber-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-500" />
                <span className="truncate max-w-[140px] sm:max-w-[175px]">
                  {activeVoiceProfile.name} · {activeVoiceProfile.tagline}
                </span>
                {isSpeaking && activeProsodyKind && (
                  <span className="hidden 2xl:inline text-[11px] text-amber-800 dark:text-amber-400 font-normal">
                    · {PROSODY_LABELS[activeProsodyKind]}
                  </span>
                )}
                <ChevronDown
                  className={`w-3.5 h-3.5 text-stone-400 transition-transform shrink-0 ${
                    neuralMenuOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>
            ) : (
              speechSupported && (
                <SystemVoiceSelect
                  selectedVoiceId={selectedVoiceId}
                  engineMode={engineMode}
                  speechLang={langOption.speechLang}
                  langName={langOption.name}
                  sortedVoicesCount={sortedVoices.length}
                  matchingVoices={matchingVoices}
                  otherVoices={otherVoices}
                  voicesLoaded={voicesLoaded}
                  onRefreshVoices={refreshSystemVoices}
                  onChangeVoice={onSystemVoiceChangeStable}
                  onPreviewVoice={onPreviewSystemVoiceStable}
                />
              )
            )}

            {neuralMenuOpen &&
              typeof document !== 'undefined' &&
              createPortal(
                <div className="no-print fixed inset-0 z-[70] pointer-events-none">
                  {/* Mobile Backdrop Dimmer (tapping closes sheet cleanly) */}
                  <div
                    aria-hidden="true"
                    onClick={() => {
                      stopNeuralPreview();
                      setNeuralMenuOpen(false);
                    }}
                    className="sm:hidden fixed inset-0 bg-black/45 backdrop-blur-[1px] pointer-events-auto"
                  />

                  {/* Responsive Sheet (Bottom Sheet on Mobile, Anchored Popover on Desktop) */}
                  <div
                    ref={neuralPortalRef}
                    role="dialog"
                    aria-label="Neural TTS Voice Studio"
                    style={
                      desktopMenuPos && typeof window !== 'undefined' && window.innerWidth >= 640
                        ? {
                            left: `${desktopMenuPos.left}px`,
                            bottom: `${desktopMenuPos.bottom}px`,
                          }
                        : undefined
                    }
                    className="pointer-events-auto fixed inset-x-0 bottom-0 sm:inset-x-auto sm:w-[404px] max-h-[84dvh] sm:max-h-[min(600px,calc(100vh-110px))] flex flex-col rounded-t-2xl sm:rounded-xl border-t sm:border border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 bg-[#FAF9F5] sepia:bg-[#FBF6E9] dark:bg-[#191816] shadow-2xl overflow-hidden"
                  >
                    {/* Mobile Drag Handle */}
                    <div className="sm:hidden pt-2.5 pb-1 flex justify-center shrink-0">
                      <span className="w-10 h-1 rounded-full bg-stone-300 dark:bg-stone-700" />
                    </div>

                    {/* Studio Header */}
                    <div className="px-4 pt-2 sm:pt-3 pb-2.5 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 space-y-2.5 shrink-0">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-stone-950 sepia:text-[#2F241A] dark:text-stone-50 truncate">
                            Neural Voice Studio
                          </h3>
                          <p className="text-[11px] text-amber-800 dark:text-amber-400 truncate">
                            {isNeuralEngineActive
                              ? 'Gemini 3.8 Neural · Original Human Voices'
                              : isOnline
                              ? 'Gemini 3.8 Neural · Urdu, Arabic & Global Ready'
                              : 'Offline Cached & Device Voice'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            stopNeuralPreview();
                            setNeuralMenuOpen(false);
                          }}
                          aria-label="Close voice studio"
                          className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer shrink-0"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {/* Studio Mode Switcher: Voices vs Urdu/Arabic Original Voice Translator */}
                      <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-stone-200/75 sepia:bg-[#EBE0C7] dark:bg-stone-800/80">
                        <button
                          type="button"
                          onClick={() => setStudioMode('voices')}
                          className={`h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            studioMode === 'voices'
                              ? 'bg-white sepia:bg-[#FBF6E9] dark:bg-stone-950 text-stone-950 dark:text-stone-50 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200'
                          }`}
                        >
                          <AudioLines className="w-3.5 h-3.5 shrink-0" />
                          <span>Original Voices</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopNeuralPreview();
                            setStudioMode('translator');
                          }}
                          className={`h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            studioMode === 'translator'
                              ? 'bg-white sepia:bg-[#FBF6E9] dark:bg-stone-950 text-stone-950 dark:text-stone-50 shadow-xs'
                              : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200'
                          }`}
                        >
                          <Languages className="w-3.5 h-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
                          <span>Urdu / Arabic</span>
                        </button>
                      </div>

                      {studioMode === 'voices' && (
                        <>
                          {/* Delivery Style (Teacher / Narrator / Energetic) */}
                          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-stone-200/70 sepia:bg-[#EBE0C7] dark:bg-stone-800/80">
                            {VOICE_STYLE_PREFERENCES.map((opt) => {
                              const active = voiceStylePreference === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleStylePreferenceSelect(opt.id)}
                                  className={`h-8 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                    active
                                      ? 'bg-white sepia:bg-[#FBF6E9] dark:bg-stone-950 text-stone-950 dark:text-stone-50 shadow-xs'
                                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>

                          {/* Expressiveness & Adaptive Intonation Row */}
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <div className="inline-flex items-center gap-1">
                              <span className="text-stone-500 dark:text-stone-400 mr-0.5 whitespace-nowrap">
                                Tone:
                              </span>
                              {(
                                [
                                  { id: 'calm', label: 'Calm' },
                                  { id: 'balanced', label: 'Balanced' },
                                  { id: 'expressive', label: 'Teacher' },
                                ] as const
                              ).map((lvl) => (
                                <button
                                  key={lvl.id}
                                  type="button"
                                  onClick={() => handleExpressivenessChange(lvl.id)}
                                  className={`h-7 px-2 rounded text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                    expressiveness === lvl.id
                                      ? 'bg-amber-700 text-white'
                                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/70 dark:hover:bg-stone-800'
                                  }`}
                                >
                                  {lvl.label}
                                </button>
                              ))}
                            </div>

                            <button
                              type="button"
                              onClick={handleAdaptiveProsodyToggle}
                              aria-pressed={adaptiveProsody}
                              title="Automatically adjust vocal rise-and-fall for headings, questions, lists, and explanations"
                              className={`h-7 px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                adaptiveProsody
                                  ? 'border-amber-700/60 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-300'
                                  : 'border-stone-300 dark:border-stone-700 text-stone-500 dark:text-stone-400'
                              }`}
                            >
                              Auto-Tone: {adaptiveProsody ? 'On' : 'Off'}
                            </button>
                          </div>

                          {/* Single-Line Scrollable Voice Filter Tabs (Includes Urdu & Arabic Original Voices) */}
                          <div className="flex items-center gap-1 overflow-x-auto pb-0.5 -mx-1 px-1">
                            {(
                              [
                                'all',
                                'Urdu',
                                'Arabic',
                                'Teacher',
                                'Female',
                                'Male',
                                'Expressive',
                                'Natural',
                                'Calm',
                                'Deep',
                              ] as const
                            ).map((tab) => (
                              <button
                                key={tab}
                                type="button"
                                onClick={() => setNeuralFilter(tab)}
                                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                                  neuralFilter === tab
                                    ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                                    : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/70 dark:hover:bg-stone-800'
                                }`}
                              >
                                {tab === 'all' ? 'All' : tab}
                              </button>
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    {studioMode === 'translator' ? (
                      <StudioUrduArabicTranslator
                        aiAvailable={aiAvailable}
                        isOnline={isOnline}
                        activePageSampleText={
                          (activeSentenceIndex !== null && sentences[activeSentenceIndex]?.text) ||
                          parsedPage?.blocks
                            .slice(0, 3)
                            .map((b) => b.text)
                            .join(' ') ||
                          ''
                        }
                        playbackRate={rate}
                        volume={volume}
                        expressiveness={expressiveness}
                        onStopOtherPlayback={() => {
                          stopNeuralPreview();
                          if (isSpeakingRef.current) stopPlayback(false);
                        }}
                        onApplyBookLanguageAndVoice={(lang, profileId) => {
                          handleVoiceProfileChange(profileId, false);
                          onChangeTargetLang?.(lang);
                          onNarrationSourceChange('translated');
                          setStudioMode('voices');
                          setNeuralMenuOpen(false);
                        }}
                      />
                    ) : (
                      <>
                        {/* Inline Preview Feedback Banner (Always Visible Inside Studio) */}
                        {(previewError || previewingNeuralId) && (
                          <div
                            className={`px-4 py-2 text-xs border-b flex items-center justify-between gap-2 shrink-0 ${
                              previewError
                                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 border-amber-200/70 dark:border-amber-900/50'
                                : 'bg-stone-100/90 sepia:bg-[#F1E6CC] dark:bg-stone-800/70 text-stone-800 dark:text-stone-200 border-stone-200 dark:border-stone-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {previewError ? (
                                <span className="truncate">{previewError}</span>
                              ) : previewStatus === 'loading' ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 dark:text-amber-400 shrink-0" />
                                  <span className="truncate">
                                    Generating {getAiVoiceProfile(previewingNeuralId).name} original voice (
                                    {
                                      getLanguageOption(
                                        getAiVoiceProfile(previewingNeuralId).nativeLang ??
                                          effectiveAudioLang
                                      ).name
                                    }
                                    )…
                                  </span>
                                </>
                              ) : (
                                <>
                                  <AudioLines className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                                  <span className="truncate">
                                    Playing {getAiVoiceProfile(previewingNeuralId).name} original voice (
                                    {
                                      getLanguageOption(
                                        getAiVoiceProfile(previewingNeuralId).nativeLang ??
                                          effectiveAudioLang
                                      ).name
                                    }
                                    )
                                  </span>
                                </>
                              )}
                            </div>
                            {previewingNeuralId && (
                              <button
                                type="button"
                                onClick={stopNeuralPreview}
                                className="text-xs font-medium text-amber-800 dark:text-amber-400 underline shrink-0 cursor-pointer"
                              >
                                Stop
                              </button>
                            )}
                          </div>
                        )}

                        {/* Scrollable Neural Voice Profile List */}
                        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-stone-200/70 sepia:divide-[#DFD4BC]/80 dark:divide-stone-800/80">
                          {filteredNeuralVoices.map((profile) => {
                            const isSelected = profile.id === aiVoiceProfileId;
                            const isPreviewing = previewingNeuralId === profile.id;
                            const isLoadingPreview = isPreviewing && previewStatus === 'loading';
                            const isPlayingPreview = isPreviewing && previewStatus === 'playing';

                            return (
                              <div
                                key={profile.id}
                                role="button"
                                tabIndex={0}
                                aria-pressed={isSelected}
                                onClick={() => handleVoiceProfileChange(profile.id, false)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' || e.key === ' ') {
                                    e.preventDefault();
                                    handleVoiceProfileChange(profile.id, false);
                                  }
                                }}
                                className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                                  isSelected
                                    ? 'bg-amber-50/90 sepia:bg-[#EFE3C8] dark:bg-amber-950/30'
                                    : 'hover:bg-stone-100/80 sepia:hover:bg-[#F3E9D2] dark:hover:bg-stone-800/60'
                                }`}
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="text-sm font-semibold text-stone-950 sepia:text-[#2F241A] dark:text-stone-50">
                                      {profile.name}
                                    </span>
                                    {profile.nativeScriptLabel && (
                                      <span
                                        className={`text-xs font-semibold text-stone-700 dark:text-stone-300 ${
                                          profile.nativeLang === 'ur' ? 'font-urdu' : 'font-arabic'
                                        }`}
                                      >
                                        {profile.nativeScriptLabel}
                                      </span>
                                    )}
                                    <span className="text-xs font-medium text-amber-800 dark:text-amber-400">
                                      {profile.tagline}
                                    </span>
                                    {isSelected && (
                                      <Check className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-xs leading-snug text-stone-600 sepia:text-[#6E5A47] dark:text-stone-400">
                                    {profile.description}
                                  </p>
                                  <div className="mt-1 flex items-center gap-1.5 text-[11px] font-mono-num tabular-nums text-stone-500 dark:text-stone-400">
                                    <span>
                                      Pitch{' '}
                                      {(isSelected ? pitch : loadVoiceProfileSettings(profile.id).pitch)
                                        .toFixed(2)
                                        .replace(/0$/, '')}
                                      x
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Vol{' '}
                                      {Math.round(
                                        (isSelected
                                          ? volume
                                          : loadVoiceProfileSettings(profile.id).volume) * 100
                                      )}
                                      %
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={(e) => handlePreviewNeuralVoice(profile.id, e)}
                                  title={
                                    isPreviewing
                                      ? `Stop ${profile.name} preview`
                                      : `Listen to ${profile.name} (${profile.tagline}) sample`
                                  }
                                  aria-label={
                                    isPreviewing
                                      ? `Stop ${profile.name} preview`
                                      : `Preview ${profile.name} neural voice`
                                  }
                                  className={`min-h-[40px] min-w-[78px] px-3 inline-flex items-center justify-center gap-1.5 rounded-lg border text-xs font-medium shrink-0 cursor-pointer transition-colors whitespace-nowrap ${
                                    isPreviewing
                                      ? 'border-amber-700 bg-amber-700 text-white'
                                      : 'border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#22211E] text-stone-800 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800'
                                  }`}
                                >
                                  {isLoadingPreview ? (
                                    <>
                                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      <span>Wait</span>
                                    </>
                                  ) : isPlayingPreview ? (
                                    <>
                                      <Square className="w-3 h-3 fill-current" />
                                      <span>Stop</span>
                                    </>
                                  ) : (
                                    <>
                                      <Play className="w-3.5 h-3.5" />
                                      <span>Test</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    )}

                    {/* Studio Footer CTA Bar */}
                    <div className="px-4 py-3 border-t border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#F5F3EC] sepia:bg-[#F2E6CC] dark:bg-[#141312] flex items-center justify-between gap-2.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          stopNeuralPreview();
                          setNeuralMenuOpen(false);
                        }}
                        className="h-10 px-3.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                      >
                        Done
                      </button>

                      <button
                        type="button"
                        disabled={!canClickListen || waitingForTranslation}
                        onClick={handleStartListeningFromStudio}
                        className="flex-1 h-10 px-4 rounded-lg bg-amber-700 hover:bg-amber-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                        <span className="truncate">
                          {isSpeaking
                            ? `Speaking · ${activeVoiceProfile.name}`
                            : `Listen with ${activeVoiceProfile.name}`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>,
                document.body
              )}
          </div>

          {/* Original EN vs Translated Narration Source */}
          <div
            role="group"
            aria-label="Narration source"
            className="hidden xl:inline-flex items-center rounded-lg border border-stone-300/90 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] p-1 gap-0.5 shrink-0"
          >
            <button
              type="button"
              onClick={() => onNarrationSourceChange('translated')}
              aria-pressed={narrationSource === 'translated'}
              title="Read translated text aloud"
              className={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                narrationSource === 'translated'
                  ? 'bg-amber-700 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
              }`}
            >
              Translated
            </button>
            <button
              type="button"
              onClick={() => onNarrationSourceChange('original')}
              aria-pressed={narrationSource === 'original'}
              title="Read original English text aloud"
              className={`h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap transition-colors ${
                narrationSource === 'original'
                  ? 'bg-amber-700 text-white'
                  : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
              }`}
            >
              Original
            </button>
          </div>

          {/* Sleep Timer */}
          <label
            title="Sleep Timer — automatically pauses narration"
            className="hidden lg:inline-flex items-center gap-1.5 text-xs text-stone-600 dark:text-stone-400 whitespace-nowrap shrink-0"
          >
            <Timer
              className={`w-3.5 h-3.5 shrink-0 ${
                sleepSecondsLeft > 0
                  ? 'text-amber-700 dark:text-amber-400'
                  : 'text-stone-400 dark:text-stone-500'
              }`}
            />
            <select
              aria-label="Audiobook sleep timer"
              value={sleepTimerMinutes}
              onChange={(e) => {
                const mins = parseInt(e.target.value, 10) || 0;
                setSleepTimerMinutes(mins);
                setSleepSecondsLeft(mins * 60);
              }}
              className="h-9 px-2.5 rounded-lg border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-xs font-mono-num text-stone-800 dark:text-stone-200 focus:outline-none focus:border-amber-700 cursor-pointer"
            >
              <option value={0}>Sleep: Off</option>
              <option value={5}>5 min</option>
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>60 min</option>
            </select>
            {sleepDisplay && (
              <span className="font-mono-num text-xs font-medium text-amber-800 dark:text-amber-400">
                {sleepDisplay}
              </span>
            )}
          </label>

          <label className="hidden 2xl:inline-flex items-center gap-1.5 h-9 px-2.5 text-xs text-stone-600 dark:text-stone-400 cursor-pointer whitespace-nowrap select-none">
            <input
              type="checkbox"
              checked={autoAdvance}
              onChange={(e) => setAutoAdvance(e.target.checked)}
              className="rounded border-stone-300 dark:border-stone-600 accent-amber-700"
            />
            Auto-next
          </label>

          {/* Download Audio (MP3 / WAV) */}
          <button
            type="button"
            disabled={!canClickListen || isDownloadingAudio}
            onClick={handleDownloadAudio}
            title={
              aiAvailable
                ? `Generate & download page audiobook with ${activeVoiceProfile.name} (${activeVoiceProfile.tagline})`
                : `Generate & download page audiobook (${activeVoiceProfile.name} · ${activeVoiceProfile.tagline})`
            }
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isDownloadingAudio ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isDownloadingAudio ? 'Saving…' : 'Audio'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const AudiobookBar = React.memo(AudiobookBarInner);
