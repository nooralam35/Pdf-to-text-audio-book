import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Headphones,
  Languages,
  List,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { getLanguageOption, LANGUAGES } from '../lib/languages';
import {
  fetchQuranSurahDetail,
  fetchQuranSurahList,
  loadQuranBookmarks,
  loadQuranPrefs,
  parseTajweedSegments,
  QURAN_RECITERS,
  saveQuranBookmarks,
  saveQuranPrefs,
  stripLeadingBismillahArabic,
  stripLeadingBismillahTajweed,
  toArabicIndicNumber,
  translateQuranAyahsToTargetLang,
  type QuranAyah,
  type QuranBookmarkItem,
  type QuranSurahDetail,
  type QuranSurahSummary,
  type TajweedRuleCategory,
} from '../lib/quranClient';
import type { LanguageCode, TranslationEngine } from '../types';

interface QuranStudioViewProps {
  targetLang: LanguageCode;
  onChangeTargetLang: (lang: LanguageCode) => void;
  engine: TranslationEngine;
}

type RepeatMode = 'off' | 'ayah3' | 'ayahLoop' | 'autoSurah';
type QuranViewMode = 'mushaf' | 'ayah';

const QUICK_SURAHS: Array<{ number: number; label: string }> = [
  { number: 1, label: '1. Al-Fatihah' },
  { number: 2, label: '2. Al-Baqarah' },
  { number: 18, label: '18. Al-Kahf' },
  { number: 36, label: '36. Ya-Sin' },
  { number: 55, label: '55. Ar-Rahman' },
  { number: 56, label: '56. Al-Waqiah' },
  { number: 67, label: '67. Al-Mulk' },
  { number: 112, label: '112. Al-Ikhlas' },
];

const TAJWEED_COLOR_CLASS: Record<TajweedRuleCategory, string> = {
  plain: '',
  ghunnah: 'text-emerald-700 dark:text-emerald-400',
  madd: 'text-rose-700 dark:text-rose-400',
  qalqalah: 'text-sky-700 dark:text-sky-400',
  silent: 'text-stone-400 dark:text-stone-500',
};

const TajweedArabicText: React.FC<{
  surahNumber: number;
  ayahInSurah: number;
  arabicText: string;
  tajweedText: string;
  showTajweed: boolean;
}> = React.memo(({ surahNumber, ayahInSurah, arabicText, tajweedText, showTajweed }) => {
  const displayArabic = useMemo(
    () => stripLeadingBismillahArabic(surahNumber, ayahInSurah, arabicText),
    [surahNumber, ayahInSurah, arabicText]
  );

  const segments = useMemo(() => {
    if (!showTajweed) return null;
    const cleaned = stripLeadingBismillahTajweed(surahNumber, ayahInSurah, tajweedText);
    return parseTajweedSegments(cleaned);
  }, [showTajweed, surahNumber, ayahInSurah, tajweedText]);

  if (!showTajweed || !segments || segments.length === 0) {
    return <>{displayArabic}</>;
  }

  return (
    <>
      {segments.map((seg, idx) =>
        seg.rule === 'plain' ? (
          <React.Fragment key={idx}>{seg.text}</React.Fragment>
        ) : (
          <span key={idx} className={TAJWEED_COLOR_CLASS[seg.rule]}>
            {seg.text}
          </span>
        )
      )}
    </>
  );
});

const QuranAyahCard: React.FC<{
  surahNumber: number;
  ayah: QuranAyah;
  ayahIndex: number;
  translatedText: string;
  isActive: boolean;
  isPlayingThis: boolean;
  isBookmarked: boolean;
  isCopied: boolean;
  showTajweed: boolean;
  showTranslation: boolean;
  showTransliteration: boolean;
  arabicFontSize: number;
  langCssClass: string;
  langRtl: boolean;
  onPlayAyah: (idx: number) => void;
  onToggleBookmark: (ayah: QuranAyah) => void;
  onCopyAyah: (ayah: QuranAyah, translated: string) => void;
  registerCardRef: (idx: number, el: HTMLDivElement | null) => void;
}> = React.memo(
  ({
    surahNumber,
    ayah,
    ayahIndex,
    translatedText,
    isActive,
    isPlayingThis,
    isBookmarked,
    isCopied,
    showTajweed,
    showTranslation,
    showTransliteration,
    arabicFontSize,
    langCssClass,
    langRtl,
    onPlayAyah,
    onToggleBookmark,
    onCopyAyah,
    registerCardRef,
  }) => {
    const refCallback = useCallback(
      (el: HTMLDivElement | null) => registerCardRef(ayahIndex, el),
      [registerCardRef, ayahIndex]
    );

    return (
      <article
        ref={refCallback}
        className={`rounded-lg border p-4 sm:p-5 transition-colors ${
          isActive
            ? 'border-emerald-700/70 dark:border-emerald-500/70 bg-emerald-50/45 sepia:bg-[#EFE6CE] dark:bg-emerald-950/20 shadow-sm'
            : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816]'
        }`}
      >
        {/* Ayah Toolbar */}
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-100 sepia:border-[#E6DAC0] dark:border-stone-800/80">
          <div className="flex items-center gap-2 text-xs text-stone-500 dark:text-stone-400 font-mono-num">
            <span
              className={`inline-flex items-center justify-center px-2 py-0.5 rounded font-semibold ${
                isActive
                  ? 'bg-emerald-700 text-white'
                  : 'bg-stone-100 sepia:bg-[#EDE3CB] dark:bg-stone-800 text-stone-700 dark:text-stone-300'
              }`}
            >
              {surahNumber}:{ayah.numberInSurah}
            </span>
            <span>Juz {ayah.juz}</span>
            <span aria-hidden="true">·</span>
            <span>Mushaf p.{ayah.page}</span>
            {ayah.sajda && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-amber-800 dark:text-amber-400 font-medium">Sajdah</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onPlayAyah(ayahIndex)}
              aria-label={
                isPlayingThis
                  ? `Pause Ayah ${ayah.numberInSurah}`
                  : `Listen to Ayah ${ayah.numberInSurah} in Arabic`
              }
              className={`h-8 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                isPlayingThis
                  ? 'bg-emerald-700 text-white hover:bg-emerald-800'
                  : 'border border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-emerald-700/60 hover:text-emerald-800 dark:hover:text-emerald-400'
              }`}
            >
              {isPlayingThis ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlayingThis ? 'Playing' : 'Listen'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(ayah)}
              title={isBookmarked ? 'Remove ayah bookmark' : 'Bookmark this ayah'}
              aria-label={
                isBookmarked
                  ? `Remove bookmark for Ayah ${ayah.numberInSurah}`
                  : `Bookmark Ayah ${ayah.numberInSurah}`
              }
              className={`h-8 w-8 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${
                isBookmarked
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-amber-800 dark:hover:text-amber-400'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>

            <button
              type="button"
              onClick={() => onCopyAyah(ayah, translatedText)}
              title="Copy Arabic verse & translation"
              aria-label={`Copy Ayah ${ayah.numberInSurah}`}
              className="h-8 w-8 inline-flex items-center justify-center rounded-md border border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
            >
              {isCopied ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Arabic Quranic Verse (Authentic Uthmani / Color Tajweed) */}
        <p
          dir="rtl"
          onClick={() => onPlayAyah(ayahIndex)}
          style={{ fontSize: `${arabicFontSize}px`, lineHeight: 2.3 }}
          className="font-quran text-right mt-4 text-stone-950 sepia:text-[#23190E] dark:text-stone-50 cursor-pointer select-text"
        >
          <TajweedArabicText
            surahNumber={surahNumber}
            ayahInSurah={ayah.numberInSurah}
            arabicText={ayah.arabicText}
            tajweedText={ayah.tajweedText}
            showTajweed={showTajweed}
          />{' '}
          <span
            aria-label={`Ayah ${ayah.numberInSurah}`}
            className="inline-block text-amber-800 dark:text-amber-400 font-normal mx-1 select-none"
            style={{ fontSize: `${Math.max(18, Math.round(arabicFontSize * 0.78))}px` }}
          >
            ﴿{toArabicIndicNumber(ayah.numberInSurah)}﴾
          </span>
        </p>

        {/* Optional Roman Transliteration */}
        {showTransliteration && ayah.transliterationText && (
          <p className="mt-2.5 text-xs sm:text-[13px] italic text-stone-500 sepia:text-[#665540] dark:text-stone-400 leading-relaxed">
            {ayah.transliterationText}
          </p>
        )}

        {/* Translation in Chosen Language */}
        {showTranslation && translatedText && (
          <p
            dir={langRtl ? 'rtl' : 'ltr'}
            className={`mt-3 pt-3 border-t border-stone-100 sepia:border-[#E6DAC0] dark:border-stone-800/80 text-sm sm:text-[15px] text-stone-800 sepia:text-[#3B2F23] dark:text-stone-200 leading-relaxed ${langCssClass}`}
          >
            {translatedText}
          </p>
        )}
      </article>
    );
  }
);

const QuranStudioViewInner: React.FC<QuranStudioViewProps> = ({
  targetLang,
  onChangeTargetLang,
  engine,
}) => {
  const initialPrefs = useMemo(() => loadQuranPrefs(), []);

  const [surahs, setSurahs] = useState<QuranSurahSummary[]>([]);
  const [isLoadingSurahs, setIsLoadingSurahs] = useState(true);
  const [surahSearch, setSurahSearch] = useState('');
  const [sidebarTab, setSidebarTab] = useState<'surahs' | 'bookmarks'>('surahs');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const [selectedSurahNum, setSelectedSurahNum] = useState<number>(
    initialPrefs.surahNumber && initialPrefs.surahNumber >= 1 && initialPrefs.surahNumber <= 114
      ? initialPrefs.surahNumber
      : 1
  );
  const [reciter, setReciter] = useState<string>(initialPrefs.reciter || 'ar.alafasy');
  const [viewMode, setViewMode] = useState<QuranViewMode>(initialPrefs.viewMode || 'mushaf');
  const [showTajweed, setShowTajweed] = useState<boolean>(initialPrefs.showTajweed ?? true);
  const [showTranslation, setShowTranslation] = useState<boolean>(
    initialPrefs.showTranslation ?? true
  );
  const [showTransliteration, setShowTransliteration] = useState<boolean>(
    initialPrefs.showTransliteration ?? false
  );
  const [arabicFontSize, setArabicFontSize] = useState<number>(
    initialPrefs.arabicFontSize && initialPrefs.arabicFontSize >= 20 && initialPrefs.arabicFontSize <= 44
      ? initialPrefs.arabicFontSize
      : 30
  );
  const [speakTranslationAfterArabic, setSpeakTranslationAfterArabic] = useState<boolean>(
    initialPrefs.speakTranslationAfterArabic ?? false
  );

  const [surahDetail, setSurahDetail] = useState<QuranSurahDetail | null>(null);
  const [translatedOverrides, setTranslatedOverrides] = useState<string[] | null>(null);
  const [isTranslatingCustomLang, setIsTranslatingCustomLang] = useState(false);
  const [isLoadingSurah, setIsLoadingSurah] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [bookmarks, setBookmarks] = useState<QuranBookmarkItem[]>(() => loadQuranBookmarks());
  const [copiedAyahNum, setCopiedAyahNum] = useState<number | null>(null);

  // Audio Recitation State
  const [activeAyahIndex, setActiveAyahIndex] = useState<number>(
    typeof initialPrefs.ayahIndex === 'number' && initialPrefs.ayahIndex >= 0
      ? initialPrefs.ayahIndex
      : 0
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBufferingAudio, setIsBufferingAudio] = useState(false);
  const [isSpeakingTranslation, setIsSpeakingTranslation] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0); // 0..1
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('autoSurah');
  const [audioError, setAudioError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadAudioRef = useRef<HTMLAudioElement | null>(null);
  const ayahCardRefs = useRef<Record<number, HTMLElement | null>>({});
  const repeatCountRef = useRef(0);
  const autoPlayNextSurahRef = useRef(false);
  const playSessionRef = useRef(0);
  const activeAyahIndexRef = useRef(activeAyahIndex);
  activeAyahIndexRef.current = activeAyahIndex;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const repeatModeRef = useRef(repeatMode);
  repeatModeRef.current = repeatMode;
  const speakTranslationRef = useRef(speakTranslationAfterArabic);
  speakTranslationRef.current = speakTranslationAfterArabic;

  const langOption = getLanguageOption(targetLang);
  const reciterMeta = useMemo(
    () => QURAN_RECITERS.find((r) => r.id === reciter) ?? QURAN_RECITERS[0],
    [reciter]
  );

  // Persist user preferences cleanly
  useEffect(() => {
    saveQuranPrefs({
      surahNumber: selectedSurahNum,
      ayahIndex: activeAyahIndex,
      reciter,
      viewMode,
      showTajweed,
      showTranslation,
      showTransliteration,
      arabicFontSize,
      speakTranslationAfterArabic,
    });
  }, [
    selectedSurahNum,
    activeAyahIndex,
    reciter,
    viewMode,
    showTajweed,
    showTranslation,
    showTransliteration,
    arabicFontSize,
    speakTranslationAfterArabic,
  ]);

  // Stop any playing audio & speech synthesis cleanly
  const stopPlayback = useCallback(() => {
    playSessionRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.ontimeupdate = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
    setIsPlaying(false);
    setIsBufferingAudio(false);
    setIsSpeakingTranslation(false);
    setAudioProgress(0);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, [stopPlayback]);

  // Load 114-Surah index once
  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingSurahs(true);
    fetchQuranSurahList(controller.signal)
      .then((list) => {
        if (!controller.signal.aborted) setSurahs(list);
      })
      .catch(() => {
        // Non-fatal — user can still navigate surahs via prev/next & quick chips
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingSurahs(false);
      });
    return () => controller.abort();
  }, []);

  // Load selected Surah (Arabic Uthmani + Tajweed + Qari Audio + Verified Translation)
  useEffect(() => {
    const controller = new AbortController();
    stopPlayback();
    setIsLoadingSurah(true);
    setError(null);
    setAudioError(null);
    setTranslatedOverrides(null);
    setIsTranslatingCustomLang(false);

    fetchQuranSurahDetail({
      surahNumber: selectedSurahNum,
      reciter,
      lang: targetLang,
      includeTransliteration: true,
      signal: controller.signal,
    })
      .then((detail) => {
        if (controller.signal.aborted) return;
        setSurahDetail(detail);
        setActiveAyahIndex((prev) =>
          prev >= 0 && prev < detail.ayahs.length ? prev : 0
        );

        // If the user selected a language without a direct AlQuran Cloud edition (e.g. Hinglish, Marathi, Gujarati, Punjabi, Telugu...),
        // translate the verified Sahih International meaning cleanly through BhashaBook's translation engine!
        if (detail.needsClientTranslation && targetLang !== 'orig') {
          setIsTranslatingCustomLang(true);
          translateQuranAyahsToTargetLang({
            surahNumber: detail.number,
            ayahs: detail.ayahs,
            targetLang,
            engine,
            signal: controller.signal,
            onBatchUpdate: (partial) => {
              if (!controller.signal.aborted) {
                setTranslatedOverrides(partial);
              }
            },
          })
            .then((fullTranslated) => {
              if (!controller.signal.aborted) {
                setTranslatedOverrides(fullTranslated);
              }
            })
            .catch(() => {
              // Keep verified English Sahih fallback silently
            })
            .finally(() => {
              if (!controller.signal.aborted) {
                setIsTranslatingCustomLang(false);
              }
            });
        }
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Unable to load Surah right now.');
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingSurah(false);
        }
      });

    return () => controller.abort();
  }, [selectedSurahNum, reciter, targetLang, engine, stopPlayback]);

  const effectiveTranslations = useMemo(() => {
    if (!surahDetail) return [];
    if (translatedOverrides && translatedOverrides.length === surahDetail.ayahs.length) {
      return translatedOverrides;
    }
    return surahDetail.ayahs.map((a) => a.translationText);
  }, [surahDetail, translatedOverrides]);

  const effectiveTranslationsRef = useRef<string[]>(effectiveTranslations);
  effectiveTranslationsRef.current = effectiveTranslations;
  const surahDetailRef = useRef<QuranSurahDetail | null>(surahDetail);
  surahDetailRef.current = surahDetail;

  // Speak translated meaning using browser SpeechSynthesis after Qari finishes the Arabic ayah (optional toggle)
  const speakTranslationForAyah = useCallback(
    (ayahIdx: number, sessionId: number): Promise<void> => {
      return new Promise((resolve) => {
        if (
          !speakTranslationRef.current ||
          targetLang === 'orig' ||
          typeof window === 'undefined' ||
          !('speechSynthesis' in window)
        ) {
          resolve();
          return;
        }
        const text = (effectiveTranslationsRef.current[ayahIdx] || '').trim();
        if (!text) {
          resolve();
          return;
        }

        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = langOption.speechLang || 'en-US';
          utter.rate = Math.max(0.8, Math.min(1.25, playbackRateRef.current));
          setIsSpeakingTranslation(true);
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            setIsSpeakingTranslation(false);
            resolve();
          };
          utter.onend = done;
          utter.onerror = done;
          // Safety guard in case speechSynthesis stalls on some mobile browsers
          const guardTimer = window.setTimeout(() => {
            if (playSessionRef.current !== sessionId) return;
            done();
          }, Math.max(8000, Math.min(35000, text.length * 140)));
          const origDone = done;
          utter.onend = () => {
            window.clearTimeout(guardTimer);
            origDone();
          };
          utter.onerror = () => {
            window.clearTimeout(guardTimer);
            origDone();
          };
          window.speechSynthesis.speak(utter);
        } catch {
          setIsSpeakingTranslation(false);
          resolve();
        }
      });
    },
    [targetLang, langOption.speechLang]
  );

  // Core mistake-free Qari Ayah Player (with direct CDN + allowlisted proxy fallback & next-ayah preload)
  const playAyahAtIndex = useCallback(
    (idx: number, resetRepeatCounter = true) => {
      const detail = surahDetailRef.current;
      if (!detail || idx < 0 || idx >= detail.ayahs.length) {
        stopPlayback();
        return;
      }

      const ayah = detail.ayahs[idx];
      const sessionId = ++playSessionRef.current;
      if (resetRepeatCounter) {
        repeatCountRef.current = 0;
      }

      setActiveAyahIndex(idx);
      setAudioError(null);
      setIsPlaying(true);
      setIsBufferingAudio(true);
      setIsSpeakingTranslation(false);
      setAudioProgress(0);

      // Smoothly bring active ayah into view
      window.requestAnimationFrame(() => {
        ayahCardRefs.current[idx]?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });

      // Preload next ayah MP3 in background for zero gap between ayahs
      const nextAyah = detail.ayahs[idx + 1];
      if (nextAyah) {
        if (!preloadAudioRef.current) {
          preloadAudioRef.current = new Audio();
        }
        preloadAudioRef.current.preload = 'auto';
        preloadAudioRef.current.src = nextAyah.audioUrl;
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      audio.playbackRate = playbackRateRef.current;

      let triedProxy = false;

      const startSource = (src: string) => {
        audio.src = src;
        audio.playbackRate = playbackRateRef.current;
        audio.load();
        const playPromise = audio.play();
        if (playPromise) {
          playPromise.catch(() => {
            if (playSessionRef.current !== sessionId) return;
            if (!triedProxy && ayah.audioProxyUrl) {
              triedProxy = true;
              startSource(ayah.audioProxyUrl);
            } else {
              setIsPlaying(false);
              setIsBufferingAudio(false);
              setAudioError('Tap Play to start Qari recitation audio.');
            }
          });
        }
      };

      audio.oncanplay = () => {
        if (playSessionRef.current !== sessionId) return;
        setIsBufferingAudio(false);
      };

      audio.ontimeupdate = () => {
        if (playSessionRef.current !== sessionId) return;
        if (audio.duration && Number.isFinite(audio.duration) && audio.duration > 0) {
          setAudioProgress(Math.min(1, audio.currentTime / audio.duration));
        }
      };

      audio.onerror = () => {
        if (playSessionRef.current !== sessionId) return;
        if (!triedProxy && ayah.audioProxyUrl) {
          triedProxy = true;
          startSource(ayah.audioProxyUrl);
          return;
        }
        setIsBufferingAudio(false);
        setIsPlaying(false);
        setAudioError('Could not stream this ayah audio. Check connection and try again.');
      };

      audio.onended = async () => {
        if (playSessionRef.current !== sessionId) return;
        setAudioProgress(1);

        // Optional spoken translation after authentic Arabic Qari recitation
        if (speakTranslationRef.current) {
          await speakTranslationForAyah(idx, sessionId);
          if (playSessionRef.current !== sessionId) return;
        }

        const mode = repeatModeRef.current;
        if (mode === 'ayahLoop') {
          playAyahAtIndex(idx, false);
          return;
        }
        if (mode === 'ayah3' && repeatCountRef.current < 2) {
          repeatCountRef.current += 1;
          playAyahAtIndex(idx, false);
          return;
        }

        repeatCountRef.current = 0;
        const currDetail = surahDetailRef.current;
        if (currDetail && idx + 1 < currDetail.ayahs.length) {
          playAyahAtIndex(idx + 1, true);
        } else if (mode === 'autoSurah' && currDetail && currDetail.number < 114) {
          autoPlayNextSurahRef.current = true;
          setActiveAyahIndex(0);
          setSelectedSurahNum(currDetail.number + 1);
        } else {
          stopPlayback();
        }
      };

      startSource(ayah.audioUrl);
    },
    [stopPlayback, speakTranslationForAyah]
  );

  // Auto-continue playback seamlessly when auto-advancing to the next Surah
  useEffect(() => {
    if (autoPlayNextSurahRef.current && surahDetail && !isLoadingSurah) {
      autoPlayNextSurahRef.current = false;
      playAyahAtIndex(0, true);
    }
  }, [surahDetail, isLoadingSurah, playAyahAtIndex]);

  // Apply playbackRate live when user adjusts speed
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  const handleTogglePlayPause = useCallback(() => {
    if (!surahDetail || surahDetail.ayahs.length === 0) return;
    if (isPlaying) {
      stopPlayback();
    } else {
      playAyahAtIndex(activeAyahIndexRef.current, true);
    }
  }, [surahDetail, isPlaying, stopPlayback, playAyahAtIndex]);

  const handleCardPlayClick = useCallback(
    (idx: number) => {
      if (isPlaying && activeAyahIndexRef.current === idx) {
        stopPlayback();
      } else {
        playAyahAtIndex(idx, true);
      }
    },
    [isPlaying, stopPlayback, playAyahAtIndex]
  );

  const handlePrevAyah = useCallback(() => {
    const prev = Math.max(0, activeAyahIndexRef.current - 1);
    if (isPlaying) {
      playAyahAtIndex(prev, true);
    } else {
      setActiveAyahIndex(prev);
      ayahCardRefs.current[prev]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [isPlaying, playAyahAtIndex]);

  const handleNextAyah = useCallback(() => {
    if (!surahDetail) return;
    const next = Math.min(surahDetail.ayahs.length - 1, activeAyahIndexRef.current + 1);
    if (isPlaying) {
      playAyahAtIndex(next, true);
    } else {
      setActiveAyahIndex(next);
      ayahCardRefs.current[next]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [surahDetail, isPlaying, playAyahAtIndex]);

  const handleSelectSurah = useCallback((num: number, targetAyahIndex = 0) => {
    autoPlayNextSurahRef.current = false;
    setSelectedSurahNum(num);
    setActiveAyahIndex(targetAyahIndex);
    setMobileDrawerOpen(false);
  }, []);

  const bookmarkedKeySet = useMemo(() => {
    const set = new Set<string>();
    for (const b of bookmarks) {
      set.add(`${b.surahNumber}:${b.ayahInSurah}`);
    }
    return set;
  }, [bookmarks]);

  const handleToggleBookmark = useCallback(
    (ayah: QuranAyah) => {
      const detail = surahDetailRef.current;
      if (!detail) return;
      setBookmarks((prev) => {
        const exists = prev.some(
          (b) => b.surahNumber === detail.number && b.ayahInSurah === ayah.numberInSurah
        );
        const next = exists
          ? prev.filter(
              (b) => !(b.surahNumber === detail.number && b.ayahInSurah === ayah.numberInSurah)
            )
          : [
              {
                surahNumber: detail.number,
                surahEnglishName: detail.englishName,
                surahArabicName: detail.name,
                ayahInSurah: ayah.numberInSurah,
                arabicSnippet: stripLeadingBismillahArabic(
                  detail.number,
                  ayah.numberInSurah,
                  ayah.arabicText
                ).slice(0, 68),
                savedAt: Date.now(),
              },
              ...prev,
            ];
        saveQuranBookmarks(next);
        return next;
      });
    },
    []
  );

  const handleCopyAyah = useCallback((ayah: QuranAyah, translated: string) => {
    const detail = surahDetailRef.current;
    if (!detail) return;
    const text = [
      `${detail.englishName} (${detail.number}:${ayah.numberInSurah})`,
      stripLeadingBismillahArabic(detail.number, ayah.numberInSurah, ayah.arabicText),
      translated || '',
    ]
      .filter(Boolean)
      .join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedAyahNum(ayah.numberInSurah);
    window.setTimeout(() => setCopiedAyahNum(null), 1600);
  }, []);

  const registerCardRef = useCallback((idx: number, el: HTMLElement | null) => {
    ayahCardRefs.current[idx] = el;
  }, []);

  const filteredSurahs = useMemo(() => {
    const q = surahSearch.trim().toLowerCase();
    if (!q) return surahs;
    return surahs.filter(
      (s) =>
        String(s.number) === q ||
        s.englishName.toLowerCase().includes(q) ||
        s.englishNameTranslation.toLowerCase().includes(q) ||
        s.name.includes(surahSearch.trim())
    );
  }, [surahs, surahSearch]);

  const activeAyah = surahDetail?.ayahs[activeAyahIndex] ?? null;
  const activeAyahTranslation = effectiveTranslations[activeAyahIndex] ?? '';
  const showBismillahBanner = Boolean(
    surahDetail && surahDetail.number !== 1 && surahDetail.number !== 9
  );

  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) =>
      prev === 'autoSurah'
        ? 'ayah3'
        : prev === 'ayah3'
        ? 'ayahLoop'
        : prev === 'ayahLoop'
        ? 'off'
        : 'autoSurah'
    );
  }, []);

  const repeatLabel =
    repeatMode === 'autoSurah'
      ? 'Auto Surah'
      : repeatMode === 'ayah3'
      ? 'Repeat 3×'
      : repeatMode === 'ayahLoop'
      ? 'Loop Ayah'
      : 'Single';

  const sidebarContent = (
    <div className="h-full flex flex-col bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#111110] border-r border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800">
      <div className="p-3.5 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 p-0.5 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] w-full">
            <button
              type="button"
              onClick={() => setSidebarTab('surahs')}
              className={`flex-1 h-7 rounded text-xs font-medium cursor-pointer transition-colors ${
                sidebarTab === 'surahs'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              114 Surahs
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('bookmarks')}
              className={`flex-1 h-7 rounded text-xs font-medium cursor-pointer transition-colors ${
                sidebarTab === 'bookmarks'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              Saved ({bookmarks.length})
            </button>
          </div>
          {mobileDrawerOpen && (
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(false)}
              aria-label="Close Surah directory"
              className="lg:hidden h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-md text-stone-500 hover:bg-stone-200/70 dark:hover:bg-stone-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {sidebarTab === 'surahs' && (
          <div className="relative">
            <Search
              aria-hidden="true"
              className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={surahSearch}
              onChange={(e) => setSurahSearch(e.target.value)}
              placeholder="Search Surah name or #…"
              aria-label="Search Surahs"
              className="w-full h-8 pl-8 pr-7 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-emerald-700"
            />
            {surahSearch && (
              <button
                type="button"
                onClick={() => setSurahSearch('')}
                aria-label="Clear Surah search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-stone-200/60 sepia:divide-[#E6DAC0] dark:divide-stone-800/70">
        {sidebarTab === 'surahs' ? (
          isLoadingSurahs && surahs.length === 0 ? (
            <div className="p-6 flex items-center justify-center gap-2 text-xs text-stone-500">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
              <span>Loading 114 Surahs…</span>
            </div>
          ) : (
            filteredSurahs.map((s) => {
              const active = s.number === selectedSurahNum;
              return (
                <button
                  key={s.number}
                  type="button"
                  onClick={() => handleSelectSurah(s.number, 0)}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-50/90 sepia:bg-[#EBE1C7] dark:bg-emerald-950/35'
                      : 'hover:bg-stone-100/80 sepia:hover:bg-[#EFE6CE] dark:hover:bg-stone-900/70'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-md shrink-0 inline-flex items-center justify-center text-[11px] font-mono-num font-semibold ${
                        active
                          ? 'bg-emerald-800 text-white'
                          : 'bg-stone-200/70 sepia:bg-[#E4D8BE] dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {s.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {s.englishName}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {s.englishNameTranslation} · {s.numberOfAyahs} Ayahs
                      </p>
                    </div>
                  </div>
                  <span
                    dir="rtl"
                    className="font-quran text-base text-emerald-900 dark:text-emerald-300 shrink-0"
                  >
                    {s.name.replace(/^سُورَةُ\s+/u, '')}
                  </span>
                </button>
              );
            })
          )
        ) : bookmarks.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400 space-y-1.5">
            <Bookmark className="w-5 h-5 mx-auto text-stone-400" />
            <p className="font-medium text-stone-700 dark:text-stone-300">No saved ayahs yet</p>
            <p>Tap the bookmark icon on any ayah to resume your recitation here.</p>
          </div>
        ) : (
          bookmarks.map((bm) => (
            <button
              key={`${bm.surahNumber}:${bm.ayahInSurah}`}
              type="button"
              onClick={() => handleSelectSurah(bm.surahNumber, Math.max(0, bm.ayahInSurah - 1))}
              className="w-full px-3.5 py-3 text-left hover:bg-stone-100/80 dark:hover:bg-stone-900/70 transition-colors cursor-pointer space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-stone-900 dark:text-stone-100">
                  {bm.surahEnglishName} ({bm.surahNumber}:{bm.ayahInSurah})
                </span>
                <span className="font-quran text-sm text-emerald-800 dark:text-emerald-400">
                  {bm.surahArabicName}
                </span>
              </div>
              <p dir="rtl" className="font-quran text-sm text-stone-600 dark:text-stone-400 truncate">
                {bm.arabicSnippet}
              </p>
            </button>
          ))
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#090908]">
      <div className="flex-1 flex min-h-0 max-w-[1680px] w-full mx-auto">
        {/* Desktop 114-Surah Sidebar */}
        <aside className="hidden lg:block w-72 xl:w-80 shrink-0 h-[calc(100vh-132px)] sticky top-14 overflow-hidden">
          {sidebarContent}
        </aside>

        {/* Mobile Surah Directory Drawer */}
        {mobileDrawerOpen && (
          <div className="lg:hidden fixed inset-0 z-50 flex">
            <div className="w-80 max-w-[88vw] h-full shadow-2xl">{sidebarContent}</div>
            <button
              type="button"
              aria-label="Close Surah drawer"
              onClick={() => setMobileDrawerOpen(false)}
              className="flex-1 bg-black/45"
            />
          </div>
        )}

        {/* Main Quran Mushaf & Translation Studio */}
        <main className="flex-1 min-w-0 px-3 sm:px-6 py-5 pb-32 space-y-5">
          {/* Studio Top Controls Bar */}
          <section className="rounded-lg border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(true)}
                  className="lg:hidden h-9 px-2.5 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200 cursor-pointer shrink-0"
                >
                  <List className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Surahs</span>
                </button>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="font-display text-lg sm:text-xl font-semibold text-stone-950 sepia:text-[#2E241A] dark:text-stone-50 truncate">
                      Al-Quran Studio
                    </h1>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded border border-emerald-700/30 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300">
                      Authentic Tajweed &amp; Qari Audio
                    </span>
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                    Zero-mistake verified Arabic Mushaf recitation with instant translation in any
                    language
                  </p>
                </div>
              </div>

              {/* View Mode Switcher: Mushaf Page vs Ayah + Translation */}
              <div className="inline-flex rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#121110] p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('mushaf')}
                  className={`h-8 px-3 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    viewMode === 'mushaf'
                      ? 'bg-emerald-800 text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Mushaf View</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('ayah')}
                  className={`h-8 px-3 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                    viewMode === 'ayah'
                      ? 'bg-emerald-800 text-white'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
                  }`}
                >
                  <Languages className="w-3.5 h-3.5" />
                  <span>Ayah + Translation</span>
                </button>
              </div>
            </div>

            {/* Reciter, Translation Language & Display Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
              {/* Qari Reciter Picker */}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                  <Headphones className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                  <span>Qari Reciter (Arabic)</span>
                </span>
                <select
                  aria-label="Select Quran Reciter"
                  value={reciter}
                  onChange={(e) => setReciter(e.target.value)}
                  className="h-9 px-2.5 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#141312] text-xs font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-700 cursor-pointer"
                >
                  {QURAN_RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.style})
                    </option>
                  ))}
                </select>
              </label>

              {/* Translation Language Picker (ALL 34 BhashaBook Languages!) */}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                  <Languages className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                  <span>Translation Language</span>
                </span>
                <select
                  aria-label="Select Quran Translation Language"
                  value={targetLang}
                  onChange={(e) => onChangeTargetLang(e.target.value as LanguageCode)}
                  className="h-9 px-2.5 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#141312] text-xs font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-700 cursor-pointer"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.code === 'orig' ? 'Arabic Only (No Translation)' : `${l.name} (${l.nativeName})`}
                    </option>
                  ))}
                </select>
              </label>

              {/* Listening Mode (Arabic Only vs Arabic + Spoken Translation) */}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400 inline-flex items-center gap-1">
                  <Volume2 className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />
                  <span>Listening Mode</span>
                </span>
                <select
                  aria-label="Select Listening Mode"
                  value={speakTranslationAfterArabic ? 'bilingual' : 'arabic'}
                  onChange={(e) => setSpeakTranslationAfterArabic(e.target.value === 'bilingual')}
                  className="h-9 px-2.5 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#141312] text-xs font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:border-emerald-700 cursor-pointer"
                >
                  <option value="arabic">Arabic Qari Recitation Only</option>
                  <option value="bilingual">
                    Arabic Qari + {langOption.name} Meaning Audio
                  </option>
                </select>
              </label>

              {/* Display Toggles & Arabic Font Size */}
              <div className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  Mushaf Display
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    aria-pressed={showTajweed}
                    onClick={() => setShowTajweed((v) => !v)}
                    className={`h-9 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      showTajweed
                        ? 'border-emerald-700 bg-emerald-700 text-white'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    Tajweed
                  </button>
                  <button
                    type="button"
                    aria-pressed={showTransliteration}
                    onClick={() => setShowTransliteration((v) => !v)}
                    className={`h-9 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      showTransliteration
                        ? 'border-amber-700 bg-amber-700 text-white'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    Pronounce
                  </button>
                  <button
                    type="button"
                    aria-pressed={showTranslation}
                    onClick={() => setShowTranslation((v) => !v)}
                    className={`h-9 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
                      showTranslation
                        ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                        : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    }`}
                  >
                    Meaning
                  </button>
                  <div className="inline-flex items-center rounded-md border border-stone-300 dark:border-stone-700 h-9">
                    <button
                      type="button"
                      onClick={() => setArabicFontSize((s) => Math.max(20, s - 2))}
                      aria-label="Decrease Arabic font size"
                      className="h-full px-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-1.5 text-[11px] font-mono-num text-stone-600 dark:text-stone-300">
                      {arabicFontSize}
                    </span>
                    <button
                      type="button"
                      onClick={() => setArabicFontSize((s) => Math.min(44, s + 2))}
                      aria-label="Increase Arabic font size"
                      className="h-full px-2 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Quick Surah Shortcuts + Tajweed Color Key */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-100 sepia:border-[#E6DAC0] dark:border-stone-800">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {QUICK_SURAHS.map((qs) => {
                  const active = qs.number === selectedSurahNum;
                  return (
                    <button
                      key={qs.number}
                      type="button"
                      onClick={() => handleSelectSurah(qs.number, 0)}
                      className={`h-7 px-2.5 rounded-md border text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        active
                          ? 'border-emerald-700 bg-emerald-700 text-white'
                          : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-emerald-700/60'
                      }`}
                    >
                      {qs.label}
                    </button>
                  );
                })}
              </div>

              {showTajweed && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-700 dark:bg-emerald-400" />
                    Ghunnah / Ikhfa
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-rose-700 dark:bg-rose-400" />
                    Madd
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-sky-700 dark:bg-sky-400" />
                    Qalqalah
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-stone-400" />
                    Silent / Wasl
                  </span>
                </div>
              )}
            </div>
          </section>

          {/* Error State */}
          {error && (
            <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/80 dark:bg-red-950/30 p-4 flex items-center justify-between gap-3">
              <p className="text-sm text-red-900 dark:text-red-200">{error}</p>
              <button
                type="button"
                onClick={() => setSelectedSurahNum((n) => n)}
                className="h-8 px-3 rounded-md bg-stone-900 text-white text-xs font-medium cursor-pointer shrink-0"
              >
                Retry
              </button>
            </div>
          )}

          {/* Loading State */}
          {isLoadingSurah || !surahDetail ? (
            <div className="rounded-xl border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-14 flex flex-col items-center justify-center gap-3 text-stone-500">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-700 dark:text-emerald-400" />
              <p className="text-sm font-medium">
                Loading authentic Arabic Mushaf, Tajweed &amp; {reciterMeta.name} audio…
              </p>
            </div>
          ) : (
            <>
              {/* Ornamental Mushaf Surah Header Banner */}
              <section className="rounded-xl border-2 border-emerald-800/35 dark:border-emerald-600/35 bg-gradient-to-b from-[#FFFCF3] to-[#F6EFE0] sepia:from-[#FAF2DC] sepia:to-[#EFE4C7] dark:from-[#161B18] dark:to-[#121413] p-5 sm:p-6 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={surahDetail.number <= 1}
                    onClick={() => handleSelectSurah(Math.max(1, surahDetail.number - 1), 0)}
                    className="h-8 px-2.5 rounded-md border border-emerald-800/25 dark:border-emerald-500/30 text-xs font-medium text-emerald-950 dark:text-emerald-200 hover:bg-emerald-800/10 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev Surah</span>
                  </button>

                  <div className="text-center space-y-1">
                    <p
                      dir="rtl"
                      className="font-quran text-2xl sm:text-3xl font-bold text-emerald-950 dark:text-emerald-200"
                    >
                      {surahDetail.name}
                    </p>
                    <p className="text-xs sm:text-sm font-semibold text-stone-800 dark:text-stone-200">
                      Surah {surahDetail.number}: {surahDetail.englishName} —{' '}
                      {surahDetail.englishNameTranslation}
                    </p>
                    <p className="text-[11px] text-stone-500 dark:text-stone-400 font-mono-num">
                      {surahDetail.revelationType} · {surahDetail.numberOfAyahs} Ayahs ·{' '}
                      {surahDetail.needsClientTranslation && targetLang !== 'orig'
                        ? isTranslatingCustomLang
                          ? `Translating into ${langOption.name}…`
                          : `${langOption.name} Translation`
                        : surahDetail.translationSource}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={surahDetail.number >= 114}
                    onClick={() => handleSelectSurah(Math.min(114, surahDetail.number + 1), 0)}
                    className="h-8 px-2.5 rounded-md border border-emerald-800/25 dark:border-emerald-500/30 text-xs font-medium text-emerald-950 dark:text-emerald-200 hover:bg-emerald-800/10 disabled:opacity-35 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <span>Next Surah</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Bismillah Centerpiece Banner */}
                {showBismillahBanner && (
                  <div className="mt-4 pt-4 border-t border-amber-700/20 dark:border-emerald-700/30 text-center">
                    <p
                      dir="rtl"
                      className="font-quran text-2xl sm:text-3xl text-amber-900 dark:text-amber-300"
                    >
                      بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ
                    </p>
                  </div>
                )}

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      isPlaying ? stopPlayback() : playAyahAtIndex(activeAyahIndex, true)
                    }
                    className="h-9 px-4 rounded-md bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>
                      {isPlaying
                        ? `Pause Recitation (Ayah ${activeAyahIndex + 1})`
                        : `Listen to Surah (${reciterMeta.name})`}
                    </span>
                  </button>
                  {isTranslatingCustomLang && (
                    <span className="inline-flex items-center gap-1.5 text-xs text-amber-800 dark:text-amber-300">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                      <span>Preparing {langOption.name} translation…</span>
                    </span>
                  )}
                </div>
              </section>

              {/* VIEW MODE 1: Classic Framed Mushaf Page View (Inspired by Color-Coded Tajweed Mushaf) */}
              {viewMode === 'mushaf' ? (
                <div className="space-y-4">
                  {/* Ornamental Double-Bordered Mushaf Page */}
                  <section className="rounded-xl p-2 sm:p-3 bg-gradient-to-br from-emerald-800/80 via-amber-600/60 to-emerald-900/80 shadow-md">
                    <div className="rounded-lg border-2 border-amber-600/50 bg-[#FFFDF6] sepia:bg-[#F9F1DC] dark:bg-[#141614] px-4 sm:px-8 py-6 sm:py-8">
                      <p
                        dir="rtl"
                        style={{ fontSize: `${arabicFontSize}px`, lineHeight: 2.45 }}
                        className="font-quran text-justify text-stone-950 sepia:text-[#23190E] dark:text-stone-50"
                      >
                        {surahDetail.ayahs.map((ayah, idx) => {
                          const active = idx === activeAyahIndex;
                          return (
                            <span
                              key={ayah.number}
                              ref={(el) => registerCardRef(idx, el)}
                              onClick={() => handleCardPlayClick(idx)}
                              role="button"
                              tabIndex={0}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  handleCardPlayClick(idx);
                                }
                              }}
                              title={`Click to recite Ayah ${ayah.numberInSurah} in Arabic`}
                              className={`rounded px-1 transition-colors cursor-pointer ${
                                active
                                  ? 'bg-emerald-200/70 dark:bg-emerald-800/45 ring-1 ring-emerald-700/40'
                                  : 'hover:bg-amber-100/70 dark:hover:bg-stone-800/70'
                              }`}
                            >
                              <TajweedArabicText
                                surahNumber={surahDetail.number}
                                ayahInSurah={ayah.numberInSurah}
                                arabicText={ayah.arabicText}
                                tajweedText={ayah.tajweedText}
                                showTajweed={showTajweed}
                              />{' '}
                              <span
                                className="inline-block text-amber-800 dark:text-amber-400 font-normal mx-1 select-none"
                                style={{
                                  fontSize: `${Math.max(18, Math.round(arabicFontSize * 0.76))}px`,
                                }}
                              >
                                ﴿{toArabicIndicNumber(ayah.numberInSurah)}﴾
                              </span>{' '}
                            </span>
                          );
                        })}
                      </p>
                    </div>
                  </section>

                  {/* Synchronized Companion Translation Panel for Active Ayah */}
                  {activeAyah && (showTranslation || showTransliteration) && (
                    <section className="rounded-lg border border-emerald-700/40 dark:border-emerald-500/40 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-4 sm:p-5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-emerald-900 dark:text-emerald-300 font-mono-num">
                          Active Ayah {surahDetail.number}:{activeAyah.numberInSurah} ·{' '}
                          {targetLang === 'orig' ? 'Arabic' : langOption.name}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleToggleBookmark(activeAyah)}
                            className="h-7 px-2.5 rounded border border-stone-200 dark:border-stone-700 text-xs inline-flex items-center gap-1 text-stone-700 dark:text-stone-300 hover:border-amber-700 cursor-pointer"
                          >
                            <Bookmark
                              className={`w-3.5 h-3.5 ${
                                bookmarkedKeySet.has(
                                  `${surahDetail.number}:${activeAyah.numberInSurah}`
                                )
                                  ? 'fill-current text-amber-700'
                                  : ''
                              }`}
                            />
                            <span>Bookmark</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCopyAyah(activeAyah, activeAyahTranslation)}
                            className="h-7 px-2.5 rounded border border-stone-200 dark:border-stone-700 text-xs inline-flex items-center gap-1 text-stone-700 dark:text-stone-300 hover:border-stone-400 cursor-pointer"
                          >
                            {copiedAyahNum === activeAyah.numberInSurah ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>Copy</span>
                          </button>
                        </div>
                      </div>

                      {showTransliteration && activeAyah.transliterationText && (
                        <p className="text-xs sm:text-[13px] italic text-stone-500 dark:text-stone-400">
                          {activeAyah.transliterationText}
                        </p>
                      )}

                      {showTranslation && activeAyahTranslation && (
                        <p
                          dir={langOption.rtl ? 'rtl' : 'ltr'}
                          className={`text-sm sm:text-base text-stone-900 sepia:text-[#3B2F23] dark:text-stone-100 leading-relaxed ${langOption.cssClass}`}
                        >
                          {activeAyahTranslation}
                        </p>
                      )}
                    </section>
                  )}
                </div>
              ) : (
                /* VIEW MODE 2: Ayah-by-Ayah Translation Cards */
                <section className="space-y-3">
                  {surahDetail.ayahs.map((ayah, idx) => (
                    <QuranAyahCard
                      key={ayah.number}
                      surahNumber={surahDetail.number}
                      ayah={ayah}
                      ayahIndex={idx}
                      translatedText={effectiveTranslations[idx] ?? ''}
                      isActive={idx === activeAyahIndex}
                      isPlayingThis={isPlaying && idx === activeAyahIndex}
                      isBookmarked={bookmarkedKeySet.has(
                        `${surahDetail.number}:${ayah.numberInSurah}`
                      )}
                      isCopied={copiedAyahNum === ayah.numberInSurah}
                      showTajweed={showTajweed}
                      showTranslation={showTranslation}
                      showTransliteration={showTransliteration}
                      arabicFontSize={arabicFontSize}
                      langCssClass={langOption.cssClass}
                      langRtl={Boolean(langOption.rtl)}
                      onPlayAyah={handleCardPlayClick}
                      onToggleBookmark={handleToggleBookmark}
                      onCopyAyah={handleCopyAyah}
                      registerCardRef={registerCardRef}
                    />
                  ))}
                </section>
              )}
            </>
          )}
        </main>
      </div>

      {/* Sticky Bottom Authentic Qari Recitation Player */}
      <footer className="no-print sticky bottom-0 z-30 border-t border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#FAF9F5]/95 sepia:bg-[#F4ECD8]/95 dark:bg-[#0D0D0C]/95 backdrop-blur-md">
        {/* Live Ayah Audio Progress Strip */}
        <div className="h-1 w-full bg-stone-200/70 dark:bg-stone-800">
          <div
            className="h-full bg-emerald-700 dark:bg-emerald-500 transition-[width] duration-150"
            style={{ width: `${Math.round(audioProgress * 100)}%` }}
          />
        </div>

        <div className="max-w-[1680px] mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          {/* Now Reciting Info */}
          <div className="min-w-0 flex-1 sm:flex-initial sm:max-w-xs">
            <p className="text-xs font-semibold text-stone-950 dark:text-stone-100 truncate">
              {surahDetail
                ? `${surahDetail.englishName} · Ayah ${activeAyahIndex + 1} / ${surahDetail.numberOfAyahs}`
                : 'Al-Quran Recitation'}
            </p>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
              {audioError ? (
                <span className="text-red-600 dark:text-red-400">{audioError}</span>
              ) : isSpeakingTranslation ? (
                `Speaking ${langOption.name} translation…`
              ) : (
                `${reciterMeta.name} · ${reciterMeta.arabicName}`
              )}
            </p>
          </div>

          {/* Transport Controls */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!surahDetail || activeAyahIndex <= 0}
              onClick={handlePrevAyah}
              aria-label="Previous Ayah"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              <SkipBack className="w-4 h-4" />
            </button>

            <button
              type="button"
              disabled={!surahDetail || isLoadingSurah}
              onClick={handleTogglePlayPause}
              aria-label={isPlaying ? 'Pause Quran recitation' : 'Play Quran recitation'}
              className="h-10 px-4 rounded-md bg-emerald-800 hover:bg-emerald-900 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-50 cursor-pointer transition-colors"
            >
              {isBufferingAudio ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isPlaying ? (
                <Pause className="w-4 h-4" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              <span>{isPlaying ? 'Pause' : 'Recite'}</span>
            </button>

            <button
              type="button"
              disabled={!surahDetail || activeAyahIndex >= surahDetail.ayahs.length - 1}
              onClick={handleNextAyah}
              aria-label="Next Ayah"
              className="h-9 w-9 inline-flex items-center justify-center rounded-md border border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>

          {/* Speed & Repeat Controls */}
          <div className="flex items-center gap-2">
            <select
              aria-label="Recitation playback speed"
              value={String(playbackRate)}
              onChange={(e) => setPlaybackRate(parseFloat(e.target.value) || 1)}
              className="h-8 px-2 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#191816] text-xs font-mono-num text-stone-800 dark:text-stone-200 cursor-pointer"
            >
              <option value="0.75">0.75×</option>
              <option value="0.9">0.9×</option>
              <option value="1">1.0×</option>
              <option value="1.15">1.15×</option>
              <option value="1.25">1.25×</option>
            </select>

            <button
              type="button"
              onClick={cycleRepeatMode}
              title="Cycle repeat mode (Auto Next Surah, Repeat Ayah 3x, Loop Ayah, Single)"
              className={`h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                repeatMode !== 'off'
                  ? 'border-emerald-700/60 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-300'
                  : 'border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-300'
              }`}
            >
              <Repeat className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{repeatLabel}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export const QuranStudioView = React.memo(QuranStudioViewInner);
