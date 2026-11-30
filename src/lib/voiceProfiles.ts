export type GeminiPrebuiltVoiceName = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type NeuralVoiceGender = 'Female' | 'Male';

export type NeuralVoiceCategory =
  | 'Urdu'
  | 'Arabic'
  | 'Teacher'
  | 'Expressive'
  | 'Natural'
  | 'Calm'
  | 'Deep';

export type NeuralTtsModelTier = 'flash' | 'lite';

export type SentenceProsodyKind =
  | 'heading'
  | 'question'
  | 'exclamation'
  | 'list'
  | 'caption'
  | 'narration';

export type AiVoiceProfileId =
  | 'urdu-female'
  | 'urdu-male'
  | 'arabic-female'
  | 'arabic-male'
  | 'female-teacher'
  | 'male-teacher'
  | 'female-expressive'
  | 'male-expressive'
  | 'female-natural'
  | 'male-natural'
  | 'female-calm'
  | 'male-deep';

export interface VoiceProfileAudioSettings {
  pitch: number;
  volume: number;
}

export interface AiVoiceProfile {
  id: AiVoiceProfileId;
  /** Gemini neural prebuilt voice sent to /api/tts */
  voiceName: GeminiPrebuiltVoiceName;
  /** Flagship expressive model ('flash' -> gemini-3.8-flash-tts) or fast lite neural model ('lite' -> gemini-3.8-flash-lite-tts) */
  modelTier: NeuralTtsModelTier;
  name: string;
  gender: NeuralVoiceGender;
  category: NeuralVoiceCategory;
  /** Concise gender & delivery label shown in dropdown */
  tagline: string;
  description: string;
  /** Expressive vocal direction passed to Gemini Neural TTS speechMetadata.style */
  style: string;
  /** Optional native language specialization for authentic Urdu / Arabic original voices */
  nativeLang?: 'ur' | 'ar';
  /** Native script label shown beside the voice badge (e.g. اردو / العربية) */
  nativeScriptLabel?: string;
  /** Default personalized playback pitch for this voice profile (0.5 .. 1.8) */
  defaultPitch: number;
  /** Default personalized playback volume for this voice profile (0.0 .. 1.0) */
  defaultVolume: number;
  /** Subtle acoustic timbre multiplier used only when free HD fallback is active */
  fallbackPitch: number;
  fallbackRate: number;
}

export const AI_VOICE_PROFILES: AiVoiceProfile[] = [
  {
    id: 'urdu-female',
    voiceName: 'Kore',
    modelTier: 'flash',
    name: 'Zainab',
    gender: 'Female',
    category: 'Urdu',
    tagline: 'Female · Urdu Original',
    nativeLang: 'ur',
    nativeScriptLabel: 'اردو',
    description:
      'Authentic native Urdu translator & narrator with graceful Fasih pronunciation, warm intonation, and natural Adab cadence',
    style:
      'Authentic native Urdu female narrator and translator speaking pure Fasih Urdu with warm human resonance, crisp pronunciation of qaf (ق), khay (خ), ghain (غ), and ayn (ع), graceful literary Adab rhythm, and clear pauses at Urdu punctuation — completely natural original voice, never robotic',
    defaultPitch: 1.0,
    defaultVolume: 1.0,
    fallbackPitch: 1.0,
    fallbackRate: 0.98,
  },
  {
    id: 'urdu-male',
    voiceName: 'Charon',
    modelTier: 'flash',
    name: 'Tariq',
    gender: 'Male',
    category: 'Urdu',
    tagline: 'Male · Urdu Original',
    nativeLang: 'ur',
    nativeScriptLabel: 'اردو',
    description:
      'Dignified native Urdu scholar & translator with deep resonant voice, refined diction, and clear literary pauses',
    style:
      'Dignified native Urdu male scholar, broadcaster, and translator with deep warm baritone, authentic Lucknow-Delhi and Pakistani Fasih Urdu diction, crisp qaf/khay/ghain articulation, expressive pitch rise-and-fall, and poised pauses — completely natural original human voice',
    defaultPitch: 0.95,
    defaultVolume: 1.0,
    fallbackPitch: 0.9,
    fallbackRate: 0.96,
  },
  {
    id: 'arabic-female',
    voiceName: 'Zephyr',
    modelTier: 'flash',
    name: 'Layla',
    gender: 'Female',
    category: 'Arabic',
    tagline: 'Female · Arabic Original',
    nativeLang: 'ar',
    nativeScriptLabel: 'العربية',
    description:
      'Authentic native Arabic (Fusha) translator with crisp Arabic makharij, poised rhythm, and warm human clarity',
    style:
      'Authentic native Arabic female translator and narrator speaking eloquent Modern Standard and Classical Fusha Arabic with crisp Arabic makharij (ع، ح، ق، ض، ط), warm human expressiveness, natural breathing pauses, and clear rhythmic flow — original studio voice, never robotic',
    defaultPitch: 1.02,
    defaultVolume: 1.0,
    fallbackPitch: 1.04,
    fallbackRate: 0.97,
  },
  {
    id: 'arabic-male',
    voiceName: 'Fenrir',
    modelTier: 'flash',
    name: 'Umar',
    gender: 'Male',
    category: 'Arabic',
    tagline: 'Male · Arabic Original',
    nativeLang: 'ar',
    nativeScriptLabel: 'العربية',
    description:
      'Resonant native Arabic (Fusha) scholar & broadcaster with exact Arabic phonetics, deep warmth, and calm authority',
    style:
      'Authentic native Arabic male scholar, translator, and eloquent Fusha broadcaster with deep resonant baritone, exact Arabic makharij and emphatic consonants (ع، ح، خ، ق، ص، ض، ط), dignified melodic cadence, and natural pauses — pure original human voice',
    defaultPitch: 0.94,
    defaultVolume: 1.0,
    fallbackPitch: 0.9,
    fallbackRate: 0.96,
  },
  {
    id: 'female-teacher',
    voiceName: 'Kore',
    modelTier: 'flash',
    name: 'Meera',
    gender: 'Female',
    category: 'Teacher',
    tagline: 'Female · Teacher',
    description:
      'Experienced educator with natural vocal rise-and-fall, thoughtful pauses, and engaging rhythm',
    style:
      'Warm, experienced female teacher explaining a book aloud to a student: expressive vocal rise and fall (intonation), unhurried conversational rhythm, gentle emphasis on key concepts, natural micro-pauses at punctuation, never flat or monotonous',
    defaultPitch: 1.0,
    defaultVolume: 1.0,
    fallbackPitch: 1.0,
    fallbackRate: 1.0,
  },
  {
    id: 'male-teacher',
    voiceName: 'Charon',
    modelTier: 'flash',
    name: 'Aarav',
    gender: 'Male',
    category: 'Teacher',
    tagline: 'Male · Teacher',
    description:
      'Seasoned professor with rich modulation, clear pauses, and motivating classroom cadence',
    style:
      'Seasoned, encouraging male professor teaching with natural storytelling rhythm: expressive pitch variation, warm authoritative clarity, deliberate pauses before key ideas, lively human intonation, never flat or robotic',
    defaultPitch: 0.95,
    defaultVolume: 1.0,
    fallbackPitch: 0.9,
    fallbackRate: 0.98,
  },
  {
    id: 'female-expressive',
    voiceName: 'Zephyr',
    modelTier: 'flash',
    name: 'Zephyr',
    gender: 'Female',
    category: 'Expressive',
    tagline: 'Female · Expressive',
    description: 'Vibrant storyteller with lively intonation, warmth, and emotional phrasing',
    style:
      'Expressive, vibrant female mentor and storyteller with rich vocal inflection, dynamic rise and fall, warm curiosity, and natural conversational cadence',
    defaultPitch: 1.05,
    defaultVolume: 0.95,
    fallbackPitch: 1.1,
    fallbackRate: 1.03,
  },
  {
    id: 'male-expressive',
    voiceName: 'Puck',
    modelTier: 'flash',
    name: 'Puck',
    gender: 'Male',
    category: 'Expressive',
    tagline: 'Male · Expressive',
    description: 'Energetic, charismatic mentor voice with vivid emphasis and natural flow',
    style:
      'Charismatic, enthusiastic male mentor explaining concepts with vivid emphasis, natural conversational rise and fall, upbeat warmth, and human breathing rhythm',
    defaultPitch: 1.02,
    defaultVolume: 0.95,
    fallbackPitch: 0.98,
    fallbackRate: 1.04,
  },
  {
    id: 'female-natural',
    voiceName: 'Kore',
    modelTier: 'flash',
    name: 'Kore',
    gender: 'Female',
    category: 'Natural',
    tagline: 'Female · Natural',
    description: 'Balanced, warm conversational voice with organic cadence for long reading',
    style:
      'Natural, warm, conversational female educator and audiobook narrator with gentle vocal rise and fall, organic phrasing pauses, and relaxed human rhythm',
    defaultPitch: 1.0,
    defaultVolume: 0.95,
    fallbackPitch: 1.0,
    fallbackRate: 1.0,
  },
  {
    id: 'male-natural',
    voiceName: 'Fenrir',
    modelTier: 'flash',
    name: 'Fenrir',
    gender: 'Male',
    category: 'Natural',
    tagline: 'Male · Natural',
    description: 'Articulate, conversational narrator with natural pauses and crisp diction',
    style:
      'Natural, articulate male educator and narrator with expressive intonation, warm conversational cadence, crisp diction, and natural breathing rhythm',
    defaultPitch: 0.95,
    defaultVolume: 1.0,
    fallbackPitch: 0.92,
    fallbackRate: 1.0,
  },
  {
    id: 'female-calm',
    voiceName: 'Zephyr',
    modelTier: 'lite',
    name: 'Aria',
    gender: 'Female',
    category: 'Calm',
    tagline: 'Female · Calm',
    description: 'Gentle, soothing mentor voice with melodic cadence for evening listening',
    style:
      'Soft, soothing, warm female mentor with gentle melodic rise and fall, unhurried evening storytelling cadence, and comforting pauses',
    defaultPitch: 1.02,
    defaultVolume: 0.85,
    fallbackPitch: 1.06,
    fallbackRate: 0.95,
  },
  {
    id: 'male-deep',
    voiceName: 'Charon',
    modelTier: 'flash',
    name: 'Charon',
    gender: 'Male',
    category: 'Deep',
    tagline: 'Male · Deep',
    description: 'Resonant lecture and documentary baritone with deliberate rhetorical cadence',
    style:
      'Deep, resonant male lecturer and documentary narrator with thoughtful vocal modulation, deliberate rhetorical pauses, and compelling rhythm',
    defaultPitch: 0.9,
    defaultVolume: 1.0,
    fallbackPitch: 0.84,
    fallbackRate: 0.95,
  },
];

const LEGACY_VOICE_MAP: Record<string, AiVoiceProfileId> = {
  Kore: 'female-teacher',
  Zephyr: 'female-calm',
  Fenrir: 'male-natural',
  Puck: 'male-expressive',
  Charon: 'male-teacher',
};

export function getAiVoiceProfile(id: string | null | undefined): AiVoiceProfile {
  const defaultProfile =
    AI_VOICE_PROFILES.find((v) => v.id === 'female-teacher') ?? AI_VOICE_PROFILES[0];
  if (!id) return defaultProfile;
  const mappedId = LEGACY_VOICE_MAP[id] ?? id;
  return AI_VOICE_PROFILES.find((v) => v.id === mappedId) ?? defaultProfile;
}

const VOICE_PROFILE_AUDIO_STORAGE_KEY = 'bhashabook-voice-profile-audio-v1';

export function clampVoicePitch(pitch: number): number {
  if (!Number.isFinite(pitch)) return 1.0;
  return Math.max(0.5, Math.min(1.8, Math.round(pitch * 20) / 20));
}

export function clampVoiceVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1.0;
  return Math.max(0, Math.min(1, Math.round(volume * 100) / 100));
}

function readAllVoiceProfileAudioSettings(): Partial<
  Record<AiVoiceProfileId, Partial<VoiceProfileAudioSettings>>
> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(VOICE_PROFILE_AUDIO_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function loadVoiceProfileSettings(
  profileId: AiVoiceProfileId
): VoiceProfileAudioSettings {
  const profile = getAiVoiceProfile(profileId);
  const all = readAllVoiceProfileAudioSettings();
  const saved = all[profile.id];
  return {
    pitch:
      typeof saved?.pitch === 'number'
        ? clampVoicePitch(saved.pitch)
        : profile.defaultPitch,
    volume:
      typeof saved?.volume === 'number'
        ? clampVoiceVolume(saved.volume)
        : profile.defaultVolume,
  };
}

export function saveVoiceProfileSettings(
  profileId: AiVoiceProfileId,
  settings: Partial<VoiceProfileAudioSettings>
): VoiceProfileAudioSettings {
  const profile = getAiVoiceProfile(profileId);
  const current = loadVoiceProfileSettings(profile.id);
  const next: VoiceProfileAudioSettings = {
    pitch:
      typeof settings.pitch === 'number'
        ? clampVoicePitch(settings.pitch)
        : current.pitch,
    volume:
      typeof settings.volume === 'number'
        ? clampVoiceVolume(settings.volume)
        : current.volume,
  };
  if (typeof window !== 'undefined') {
    try {
      const all = readAllVoiceProfileAudioSettings();
      all[profile.id] = next;
      localStorage.setItem(VOICE_PROFILE_AUDIO_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // ignore storage errors
    }
  }
  return next;
}

export function resetVoiceProfileSettings(
  profileId: AiVoiceProfileId
): VoiceProfileAudioSettings {
  const profile = getAiVoiceProfile(profileId);
  if (typeof window !== 'undefined') {
    try {
      const all = readAllVoiceProfileAudioSettings();
      delete all[profile.id];
      localStorage.setItem(VOICE_PROFILE_AUDIO_STORAGE_KEY, JSON.stringify(all));
    } catch {
      // ignore storage errors
    }
  }
  return {
    pitch: profile.defaultPitch,
    volume: profile.defaultVolume,
  };
}

export function detectSentenceProsody(
  text: string,
  blockKind?: string
): SentenceProsodyKind {
  const trimmed = text.trim();
  if (blockKind === 'heading') return 'heading';
  if (blockKind === 'caption') return 'caption';
  if (blockKind === 'list') return 'list';
  if (/[?؟]["'”’)\]]*$/.test(trimmed)) return 'question';
  if (/[!]["'”’)\]]*$/.test(trimmed)) return 'exclamation';
  if (/^(\d+[.)]|[-•▪*]|\([a-z0-9]+\))\s+/i.test(trimmed)) return 'list';
  if (trimmed.length <= 64 && !/[.।۔,]$/.test(trimmed)) return 'heading';
  return 'narration';
}

export type VoiceStylePreference = 'teacher' | 'narrator' | 'energetic';

export interface VoiceStylePreferenceOption {
  id: VoiceStylePreference;
  label: string;
  description: string;
  styleDirective: string;
}

export const VOICE_STYLE_PREFERENCES: VoiceStylePreferenceOption[] = [
  {
    id: 'teacher',
    label: 'Teacher',
    description: 'Warm, experienced educator cadence with natural rise-and-fall and clear pauses',
    styleDirective:
      'Deliver like an experienced, patient teacher explaining ideas clearly to a student with natural pitch modulation and thoughtful pauses',
  },
  {
    id: 'narrator',
    label: 'Narrator',
    description: 'Smooth, composed audiobook storytelling with refined pacing and studio warmth',
    styleDirective:
      'Deliver like a polished literary audiobook narrator with smooth flowing cadence, poised studio warmth, and rich storytelling depth',
  },
  {
    id: 'energetic',
    label: 'Energetic',
    description: 'Upbeat, charismatic delivery with lively emphasis and dynamic inflection',
    styleDirective:
      'Deliver with bright, enthusiastic, charismatic energy, vivid vocal emphasis, and lively conversational momentum',
  },
];

export function getVoiceStylePreferenceOption(
  pref: VoiceStylePreference | string | null | undefined
): VoiceStylePreferenceOption {
  return (
    VOICE_STYLE_PREFERENCES.find((o) => o.id === pref) ?? VOICE_STYLE_PREFERENCES[0]
  );
}

export function getPreferredVoiceProfileForStyle(
  pref: VoiceStylePreference,
  currentProfileId?: AiVoiceProfileId
): AiVoiceProfileId {
  const isMale = currentProfileId ? getAiVoiceProfile(currentProfileId).gender === 'Male' : false;
  if (pref === 'teacher') return isMale ? 'male-teacher' : 'female-teacher';
  if (pref === 'narrator') return isMale ? 'male-natural' : 'female-natural';
  return isMale ? 'male-expressive' : 'female-expressive';
}

export function getVoiceStylePreferenceFromProfile(
  profileId: AiVoiceProfileId
): VoiceStylePreference {
  const profile = getAiVoiceProfile(profileId);
  if (profile.category === 'Teacher') return 'teacher';
  if (profile.category === 'Expressive') return 'energetic';
  return 'narrator';
}

