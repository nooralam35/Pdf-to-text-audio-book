import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AudioLines, Check, Loader2, Play, Square } from 'lucide-react';
import { getLanguageOption } from '../lib/languages';
import { sanitizeUserFacingError, synthesizePageAudio } from '../lib/translatorClient';
import {
  getAiVoiceProfile,
  getPreferredVoiceProfileForStyle,
  VOICE_STYLE_PREFERENCES,
  type VoiceStylePreference,
} from '../lib/voiceProfiles';
import type { LanguageCode } from '../types';

interface VoiceStylePreviewListProps {
  value: VoiceStylePreference;
  onChange: (style: VoiceStylePreference) => void;
  targetLang: LanguageCode;
  isOnline: boolean;
  onBeforePreview?: () => void;
}

function getStylePreviewSample(
  style: VoiceStylePreference,
  lang: LanguageCode
): string {
  if (lang === 'hi') {
    if (style === 'teacher') {
      return 'नमस्ते! आइए इस विषय को शांत लय, स्पष्ट विराम और आसान उदाहरण के साथ समझते हैं।';
    }
    if (style === 'narrator') {
      return 'गहरी शाम की शांति में कहानी का नया अध्याय खुलता है, हर शब्द में एक सहज प्रवाह के साथ।';
    }
    return 'शानदार! आज का यह अध्याय बहुत रोचक है — आइए पूरे उत्साह के साथ इसे समझें!';
  }
  if (lang === 'hinglish') {
    if (style === 'teacher') {
      return 'Namaste! Aaiye is concept ko bilkul aasaan tareeke aur clear pauses ke saath samajhte hain.';
    }
    if (style === 'narrator') {
      return 'Is kahani ka agla hissa dhire-dhire aage badhta hai, bilkul ek sukoon bhare audiobook ki tarah.';
    }
    return 'Shandaar! Aaj ka yeh chapter bahut interesting hai — chaliye puri energy ke saath shuru karein!';
  }
  if (lang === 'ur') {
    if (style === 'teacher') {
      return 'السلام علیکم! آئیے اس سبق کو واضح وقفوں اور ایک تجربہ کار استاد کے انداز میں سمجھتے ہیں۔';
    }
    if (style === 'narrator') {
      return 'کتاب کا نیا باب نہایت پرسکون اور دلکش لہجے میں شروع ہوتا ہے۔';
    }
    return 'بہت خوب! آج کا یہ باب بے حد دلچسپ ہے — آئیے پورے شوق کے ساتھ آغاز کریں!';
  }
  if (lang === 'ar') {
    if (style === 'teacher') {
      return 'مرحباً! دعونا نفهم هذا الدرس بوضوح ووقفات هادئة بأسلوب معلم خبير.';
    }
    if (style === 'narrator') {
      return 'يبدأ هذا الفصل بهدوء وانسيابية، كقصة تُروى بصوت دافئ ومتزن.';
    }
    return 'رائع! هذا الفصل مشوّق للغاية — هيا نبدأ بحماس وحيوية!';
  }
  if (lang === 'bn') {
    if (style === 'teacher') {
      return 'নমস্কার! আসুন আজকের অধ্যায়টি স্পষ্ট বিরতি ও সহজ ব্যাখ্যার সাথে বুঝে নিই।';
    }
    if (style === 'narrator') {
      return 'গল্পের নতুন অধ্যায় শুরু হচ্ছে শান্ত ও সাবলীল কণ্ঠে।';
    }
    return 'দারুণ! আজকের অধ্যায়টি খুবই আকর্ষণীয় — চলুন উৎসাহের সাথে শুরু করি!';
  }
  if (lang === 'mr') {
    if (style === 'teacher') {
      return 'नमस्कार! चला हा धडा स्पष्ट विराम आणि सोप्या उदाहरणासह समजून घेऊया.';
    }
    if (style === 'narrator') {
      return 'पुस्तकाचे नवे प्रकरण शांत आणि सहज ओघवत्या आवाजात सुरू होते.';
    }
    return 'छान! आजचा हा धडा खूप रंजक आहे — चला उत्साहाने सुरुवात करूया!';
  }

  // Crisp English default tailored to each narration persona
  if (style === 'teacher') {
    return 'Welcome! Let us walk through this concept step by step, with clear pauses and a steady teaching rhythm.';
  }
  if (style === 'narrator') {
    return 'As the next chapter begins, every sentence unfolds with calm, polished audiobook warmth.';
  }
  return 'Ready to dive in? This section is packed with exciting ideas — let us explore them with lively energy!';
}

const VoiceStylePreviewListInner: React.FC<VoiceStylePreviewListProps> = ({
  value,
  onChange,
  targetLang,
  isOnline,
  onBeforePreview,
}) => {
  const [previewingStyle, setPreviewingStyle] = useState<VoiceStylePreference | null>(null);
  const [previewStatus, setPreviewStatus] = useState<'idle' | 'loading' | 'playing'>('idle');
  const [previewError, setPreviewError] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sessionRef = useRef(0);
  const cacheRef = useRef<Map<string, string>>(new Map());

  const stopPreview = useCallback(() => {
    sessionRef.current += 1;
    abortRef.current?.abort();
    abortRef.current = null;
    const el = audioRef.current;
    if (el) {
      el.onplaying = null;
      el.onended = null;
      el.onerror = null;
      el.pause();
      el.currentTime = 0;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore speechSynthesis cancel issues
      }
    }
    setPreviewingStyle(null);
    setPreviewStatus('idle');
  }, []);

  useEffect(() => {
    const cache = cacheRef.current;
    return () => {
      stopPreview();
      for (const url of cache.values()) {
        URL.revokeObjectURL(url);
      }
      cache.clear();
    };
  }, [stopPreview]);

  const handlePreviewStyle = useCallback(
    async (styleId: VoiceStylePreference, e: React.MouseEvent) => {
      e.stopPropagation();

      if (previewingStyle === styleId) {
        stopPreview();
        return;
      }

      stopPreview();
      onBeforePreview?.();

      const session = ++sessionRef.current;
      const effectiveLang: LanguageCode = targetLang === 'orig' ? 'en' : targetLang;
      const langOption = getLanguageOption(effectiveLang);
      const styleOpt =
        VOICE_STYLE_PREFERENCES.find((o) => o.id === styleId) ?? VOICE_STYLE_PREFERENCES[0];
      const profileId = getPreferredVoiceProfileForStyle(styleId);
      const profile = getAiVoiceProfile(profileId);
      const sampleText = getStylePreviewSample(styleId, effectiveLang);
      const cacheKey = `${styleId}::${effectiveLang}`;

      setPreviewingStyle(styleId);
      setPreviewError(null);

      const playBlobUrl = async (url: string) => {
        const el = audioRef.current;
        if (!el) throw new Error('Audio preview element unavailable.');
        el.src = url;
        el.volume = 1;
        el.playbackRate = 1;
        el.onplaying = () => {
          if (sessionRef.current === session) {
            setPreviewStatus('playing');
          }
        };
        el.onended = () => {
          if (sessionRef.current === session) {
            setPreviewingStyle(null);
            setPreviewStatus('idle');
          }
        };
        el.onerror = () => {
          if (sessionRef.current === session) {
            setPreviewingStyle(null);
            setPreviewStatus('idle');
            setPreviewError('Could not play this voice sample in your browser.');
          }
        };
        el.load();
        await el.play();
        if (sessionRef.current === session) {
          setPreviewStatus('playing');
        }
      };

      const cachedUrl = cacheRef.current.get(cacheKey);
      if (cachedUrl) {
        setPreviewStatus('playing');
        try {
          await playBlobUrl(cachedUrl);
          return;
        } catch {
          cacheRef.current.delete(cacheKey);
          URL.revokeObjectURL(cachedUrl);
        }
      }

      if (!isOnline) {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(sampleText);
            utter.lang = langOption.speechLang;
            utter.rate = styleId === 'energetic' ? 1.08 : styleId === 'narrator' ? 0.96 : 1.0;
            utter.onstart = () => {
              if (sessionRef.current === session) setPreviewStatus('playing');
            };
            utter.onend = () => {
              if (sessionRef.current === session) {
                setPreviewingStyle(null);
                setPreviewStatus('idle');
              }
            };
            utter.onerror = () => {
              if (sessionRef.current === session) {
                setPreviewingStyle(null);
                setPreviewStatus('idle');
              }
            };
            window.speechSynthesis.speak(utter);
            return;
          } catch {
            // fall through to offline notice
          }
        }
        setPreviewingStyle(null);
        setPreviewStatus('idle');
        setPreviewError('Connect to the internet to preview AI neural narration voices.');
        return;
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setPreviewStatus('loading');

      try {
        const res = await synthesizePageAudio({
          text: sampleText,
          voiceName: profile.voiceName,
          voiceStyle: `${profile.style}. ${styleOpt.styleDirective}`,
          languageName: langOption.name,
          targetLang: effectiveLang,
          sentenceKind: styleId === 'energetic' ? 'exclamation' : 'narration',
          modelTier: 'flash',
          expressiveness:
            styleId === 'narrator' ? 'balanced' : 'expressive',
          timeoutMs: 22000,
          signal: controller.signal,
        });

        if (controller.signal.aborted || sessionRef.current !== session) return;

        const blobUrl = URL.createObjectURL(res.blob);
        if (cacheRef.current.size >= 12) {
          const oldestKey = cacheRef.current.keys().next().value;
          if (oldestKey) {
            const oldUrl = cacheRef.current.get(oldestKey);
            if (oldUrl) URL.revokeObjectURL(oldUrl);
            cacheRef.current.delete(oldestKey);
          }
        }
        cacheRef.current.set(cacheKey, blobUrl);

        await playBlobUrl(blobUrl);
      } catch (err) {
        if (controller.signal.aborted || sessionRef.current !== session) return;
        setPreviewingStyle(null);
        setPreviewStatus('idle');
        setPreviewError(
          sanitizeUserFacingError(err, 'Could not generate AI voice sample right now.')
        );
      }
    },
    [previewingStyle, stopPreview, onBeforePreview, targetLang, isOnline]
  );

  const effectiveLangLabel = getLanguageOption(targetLang === 'orig' ? 'en' : targetLang).name;

  return (
    <div className="pt-2 border-t border-stone-200 dark:border-stone-800 space-y-2">
      <audio ref={audioRef} className="hidden" preload="auto" playsInline />

      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
          Voice Preference
        </span>
        <span className="text-[10px] text-stone-400 dark:text-stone-500 inline-flex items-center gap-1">
          {previewingStyle && previewStatus === 'playing' ? (
            <>
              <AudioLines className="w-3 h-3 text-amber-700 dark:text-amber-400" />
              <span className="text-amber-700 dark:text-amber-400 font-medium">
                Playing sample ({effectiveLangLabel})
              </span>
            </>
          ) : (
            <span>AI Audiobook Style</span>
          )}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label="Audiobook AI voice style preference"
        className="space-y-1.5"
      >
        {VOICE_STYLE_PREFERENCES.map((opt) => {
          const isActive = value === opt.id;
          const isPreviewing = previewingStyle === opt.id;
          const isLoading = isPreviewing && previewStatus === 'loading';
          const isPlaying = isPreviewing && previewStatus === 'playing';

          return (
            <div
              key={opt.id}
              className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors ${
                isActive
                  ? 'border-amber-700/70 bg-amber-50/80 sepia:bg-[#EFE3C8] dark:bg-amber-950/30'
                  : 'border-stone-200 dark:border-stone-800 bg-white/70 sepia:bg-[#FBF6E9]/70 dark:bg-[#191816] hover:bg-stone-50 dark:hover:bg-stone-800/50'
              }`}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isActive}
                onClick={() => onChange(opt.id)}
                className="flex-1 min-w-0 text-left cursor-pointer focus:outline-none"
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className={`text-xs font-semibold ${
                      isActive
                        ? 'text-amber-900 dark:text-amber-300'
                        : 'text-stone-800 dark:text-stone-100'
                    }`}
                  >
                    {opt.label}
                  </span>
                  {isActive && (
                    <Check className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                  )}
                </div>
                <p className="text-[10px] leading-snug text-stone-500 dark:text-stone-400 line-clamp-1 mt-0.5">
                  {opt.description}
                </p>
              </button>

              <button
                type="button"
                onClick={(e) => handlePreviewStyle(opt.id, e)}
                aria-label={
                  isPreviewing
                    ? `Stop ${opt.label} voice preview`
                    : `Preview ${opt.label} AI narration voice`
                }
                title={
                  isPreviewing
                    ? `Stop ${opt.label} preview`
                    : `Hear a brief ${opt.label} AI narration sample in ${effectiveLangLabel}`
                }
                className={`h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors cursor-pointer whitespace-nowrap ${
                  isPreviewing
                    ? 'border-amber-700 bg-amber-700 text-white'
                    : 'border-stone-300 dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#22211E] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-3 h-3 animate-spin" />
                    <span>Wait</span>
                  </>
                ) : isPlaying ? (
                  <>
                    <Square className="w-2.5 h-2.5 fill-current" />
                    <span>Stop</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3" />
                    <span>Preview</span>
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {previewError && (
        <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-snug">
          {previewError}
        </p>
      )}
    </div>
  );
};

export const VoiceStylePreviewList = React.memo(VoiceStylePreviewListInner);
