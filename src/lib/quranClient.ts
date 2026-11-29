import { parseJsonResponseSafe, sanitizeUserFacingError, translatePageBlocks } from './translatorClient';
import type { LanguageCode, TextBlock, TranslationEngine } from '../types';

export interface QuranReciterOption {
  id: string;
  name: string;
  arabicName: string;
  style: string;
}

export const QURAN_RECITERS: QuranReciterOption[] = [
  {
    id: 'ar.alafasy',
    name: 'Mishary Rashid Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    style: 'Murattal',
  },
  {
    id: 'ar.husary',
    name: 'Mahmoud Khalil Al-Husary',
    arabicName: 'محمود خليل الحصري',
    style: 'Tajweed Standard',
  },
  {
    id: 'ar.husarymujawwad',
    name: 'Al-Husary (Mujawwad)',
    arabicName: 'الحصري (مجود)',
    style: 'Mujawwad',
  },
  {
    id: 'ar.abdurrahmaansudais',
    name: 'Abdurrahman As-Sudais',
    arabicName: 'عبد الرحمن السديس',
    style: 'Masjid al-Haram',
  },
  {
    id: 'ar.mahermuaiqly',
    name: 'Maher Al Muaiqly',
    arabicName: 'ماهر المعيقلي',
    style: 'Masjid al-Haram',
  },
  {
    id: 'ar.shaatree',
    name: 'Abu Bakr Ash-Shaatree',
    arabicName: 'أبو بكر الشاطري',
    style: 'Murattal',
  },
  {
    id: 'ar.abdulsamad',
    name: 'Abdul Basit Abdul Samad',
    arabicName: 'عبد الباسط عبد الصمد',
    style: 'Classic',
  },
  {
    id: 'ar.abdullahbasfar',
    name: 'Abdullah Basfar',
    arabicName: 'عبد الله بصفر',
    style: 'Murattal',
  },
  {
    id: 'ar.hudhaify',
    name: 'Ali Al-Hudhaify',
    arabicName: 'علي الحذيفي',
    style: 'Masjid an-Nabawi',
  },
];

export interface QuranSurahSummary {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  numberOfAyahs: number;
  revelationType: string;
}

export interface QuranAyah {
  number: number; // Global 1..6236
  numberInSurah: number;
  juz: number;
  page: number;
  ruku: number;
  sajda: boolean;
  arabicText: string;
  tajweedText: string;
  translationText: string;
  transliterationText: string;
  audioUrl: string;
  audioProxyUrl: string;
}

export interface QuranSurahDetail {
  number: number;
  name: string;
  englishName: string;
  englishNameTranslation: string;
  revelationType: string;
  numberOfAyahs: number;
  reciter: string;
  lang: string;
  translationSource: string;
  needsClientTranslation: boolean;
  ayahs: QuranAyah[];
}

export interface QuranBookmarkItem {
  surahNumber: number;
  surahEnglishName: string;
  surahArabicName: string;
  ayahInSurah: number;
  arabicSnippet: string;
  savedAt: number;
}

export type TajweedRuleCategory = 'plain' | 'ghunnah' | 'madd' | 'qalqalah' | 'silent';

export interface TajweedSegment {
  text: string;
  rule: TajweedRuleCategory;
  code?: string;
}

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toArabicIndicNumber(n: number): string {
  return String(Math.max(0, Math.floor(n)))
    .split('')
    .map((ch) => {
      const d = ch.charCodeAt(0) - 48;
      return d >= 0 && d <= 9 ? ARABIC_INDIC_DIGITS[d] : ch;
    })
    .join('');
}

const BISMILLAH_PREFIX_RE =
  /^\uFEFF?\s*بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/u;

// Strip duplicate leading Bismillah from Ayah 1 of Surahs 2..114 (except Surah 9) when banner is shown
export function stripLeadingBismillahArabic(surahNumber: number, ayahInSurah: number, text: string): string {
  if (surahNumber === 1 || surahNumber === 9 || ayahInSurah !== 1) return text;
  return text.replace(BISMILLAH_PREFIX_RE, '').trim() || text;
}

export function stripLeadingBismillahTajweed(surahNumber: number, ayahInSurah: number, tajweedText: string): string {
  if (surahNumber === 1 || surahNumber === 9 || ayahInSurah !== 1) return tajweedText;
  // In quran-tajweed, Bismillah ends right after "رَّح[p[ِي]مِ" or "رَّحِيمِ"
  const match = tajweedText.match(
    /^[\uFEFF\s]*بِسْمِ[\s\S]{0,120}?رَّح(?:\[[^\]]+\[)?ِي(?:\])?مِ\s*/u
  );
  if (match && match[0].length < tajweedText.length) {
    return tajweedText.slice(match[0].length).trim();
  }
  return stripLeadingBismillahArabic(surahNumber, ayahInSurah, tajweedText);
}

function mapTajweedCodeToCategory(code: string): TajweedRuleCategory {
  const c = code.toLowerCase();
  // Ghunnah, Ikhfa, Idgham with Ghunnah, Iqlab (classic green in Tajweed Mushafs)
  if (c === 'g' || c === 'f' || c === 'a' || c === 'i' || c === 'c' || c === 'w') {
    return 'ghunnah';
  }
  // Madd (prolongation — classic crimson/rose in Tajweed Mushafs)
  if (c === 'm' || c === 'o' || c === 'p' || c === 'n') {
    return 'madd';
  }
  // Qalqalah (echoing — classic blue/teal)
  if (c === 'q') {
    return 'qalqalah';
  }
  // Hamzatul Wasl, Lam Shamsiyah, Silent letters, Idgham without Ghunnah (subtle muted gray)
  if (c === 'h' || c === 'l' || c === 's' || c === 'u') {
    return 'silent';
  }
  return 'plain';
}

/**
 * Safely parses AlQuran Cloud `quran-tajweed` bracket notation (`[code[:id][text]`)
 * into plain React-renderable segments with zero raw HTML.
 */
export function parseTajweedSegments(input: string): TajweedSegment[] {
  if (!input) return [];
  const segments: TajweedSegment[] = [];
  const regex = /\[([a-z])(?::\d+)?\[([^\]]*)\]/gi;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      const plain = input.slice(lastIndex, match.index);
      if (plain) segments.push({ text: plain, rule: 'plain' });
    }
    const code = match[1];
    const inner = match[2];
    if (inner) {
      segments.push({
        text: inner,
        rule: mapTajweedCodeToCategory(code),
        code,
      });
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < input.length) {
    const tail = input.slice(lastIndex);
    if (tail) segments.push({ text: tail, rule: 'plain' });
  }

  return segments;
}

let cachedSurahs: QuranSurahSummary[] | null = null;
const surahDetailCache = new Map<string, QuranSurahDetail>();
const translatedAyahCache = new Map<string, string[]>();

export async function fetchQuranSurahList(signal?: AbortSignal): Promise<QuranSurahSummary[]> {
  if (cachedSurahs) return cachedSurahs;
  const res = await fetch('/api/quran/surahs', {
    headers: { Accept: 'application/json' },
    signal,
  });
  const parsed = await parseJsonResponseSafe<{ surahs?: QuranSurahSummary[]; error?: string }>(res);
  if (!res.ok || !parsed.ok || !Array.isArray(parsed.data?.surahs)) {
    throw new Error(
      parsed.data?.error
        ? sanitizeUserFacingError(parsed.data.error)
        : 'Unable to load the 114 Surahs list right now.'
    );
  }
  cachedSurahs = parsed.data.surahs;
  return cachedSurahs;
}

export async function fetchQuranSurahDetail(params: {
  surahNumber: number;
  reciter: string;
  lang: LanguageCode;
  includeTransliteration?: boolean;
  signal?: AbortSignal;
}): Promise<QuranSurahDetail> {
  const translitFlag = params.includeTransliteration === false ? '0' : '1';
  const cacheKey = `${params.surahNumber}|${params.reciter}|${params.lang}|${translitFlag}`;
  const hit = surahDetailCache.get(cacheKey);
  if (hit) return hit;

  const qs = new URLSearchParams({
    reciter: params.reciter,
    lang: params.lang,
    translit: translitFlag,
  });

  const res = await fetch(`/api/quran/surah/${params.surahNumber}?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
    signal: params.signal,
  });
  const parsed = await parseJsonResponseSafe<QuranSurahDetail & { error?: string }>(res);
  if (!res.ok || !parsed.ok || !parsed.data || !Array.isArray(parsed.data.ayahs)) {
    throw new Error(
      parsed.data?.error
        ? sanitizeUserFacingError(parsed.data.error)
        : `Unable to load Surah ${params.surahNumber}.`
    );
  }

  if (surahDetailCache.size >= 40) {
    const oldest = surahDetailCache.keys().next().value;
    if (oldest !== undefined) surahDetailCache.delete(oldest);
  }
  surahDetailCache.set(cacheKey, parsed.data);
  return parsed.data;
}

/**
 * Translates Sahih International English verse meanings into any BhashaBook language
 * that doesn't have a direct native edition on AlQuran Cloud (e.g., Hinglish, Marathi,
 * Gujarati, Punjabi, Telugu, Kannada, Odia, Nepali, Sanskrit, Vietnamese, etc.).
 */
export async function translateQuranAyahsToTargetLang(params: {
  surahNumber: number;
  ayahs: QuranAyah[];
  targetLang: LanguageCode;
  engine: TranslationEngine;
  signal?: AbortSignal;
  onBatchUpdate?: (translatedByIndex: string[]) => void;
}): Promise<string[]> {
  const cacheKey = `${params.surahNumber}::${params.targetLang}::${params.engine}`;
  const cached = translatedAyahCache.get(cacheKey);
  if (cached && cached.length === params.ayahs.length) {
    return cached;
  }

  const out = params.ayahs.map((a) => a.translationText);
  const CHUNK_SIZE = 14;
  for (let start = 0; start < params.ayahs.length; start += CHUNK_SIZE) {
    if (params.signal?.aborted) break;
    const chunk = params.ayahs.slice(start, start + CHUNK_SIZE);
    const blocks: TextBlock[] = chunk.map((a, idx) => ({
      id: `q-${params.surahNumber}-${start + idx}`,
      kind: 'paragraph',
      text: a.translationText,
      yPercent: idx,
      fontSize: 14,
    }));
    const res = await translatePageBlocks({
      bookId: `quran-surah-${params.surahNumber}`,
      bookTitle: `Surah ${params.surahNumber}`,
      parsedPage: {
        pageNumber: Math.floor(start / CHUNK_SIZE) + 1,
        width: 800,
        height: 1100,
        blocks,
        figures: [],
        isBlank: false,
      },
      targetLang: params.targetLang,
      engine: params.engine,
      translationStyle: 'faithful',
      preserveTerms: false,
      customTerms: [],
      signal: params.signal,
    });
    for (let i = 0; i < res.blocks.length; i++) {
      const translated = res.blocks[i]?.translatedText;
      if (translated) {
        out[start + i] = translated;
      }
    }
    params.onBatchUpdate?.([...out]);
  }

  if (!params.signal?.aborted) {
    if (translatedAyahCache.size >= 25) {
      const oldest = translatedAyahCache.keys().next().value;
      if (oldest !== undefined) translatedAyahCache.delete(oldest);
    }
    translatedAyahCache.set(cacheKey, out);
  }
  return out;
}

const QURAN_BOOKMARKS_KEY = 'bhashabook-quran-bookmarks-v1';
const QURAN_STATE_KEY = 'bhashabook-quran-state-v1';

export function loadQuranBookmarks(): QuranBookmarkItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(QURAN_BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveQuranBookmarks(items: QuranBookmarkItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QURAN_BOOKMARKS_KEY, JSON.stringify(items.slice(0, 120)));
  } catch {
    // ignore storage quota errors
  }
}

export interface QuranSavedPrefs {
  surahNumber: number;
  ayahIndex: number;
  reciter: string;
  viewMode: 'ayah' | 'mushaf';
  showTajweed: boolean;
  showTranslation: boolean;
  showTransliteration: boolean;
  arabicFontSize: number;
  speakTranslationAfterArabic: boolean;
}

export function loadQuranPrefs(): Partial<QuranSavedPrefs> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(QURAN_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveQuranPrefs(prefs: QuranSavedPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(QURAN_STATE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Heuristic check to detect when an uploaded PDF in the Reader is a Quran / Surah PDF
 * so we can offer a one-tap shortcut to the zero-mistake Quran Studio.
 */
export function looksLikeQuranBook(title?: string, sampleText?: string): boolean {
  const combined = `${title ?? ''} ${(sampleText ?? '').slice(0, 800)}`;
  if (!combined.trim()) return false;
  return /\b(quran|qur'an|koran|mushaf|tajweed|para\s*\d+|sipara|surah|al-?fatiha|al-?baqara|yaseen|yasin|rahman)\b|القرآن|القران|سورة\s+الفاتحة|بِسْمِ\s+ٱ?للَّ?هِ\s+ٱ?لرَّ?حْمَ/i.test(
    combined
  );
}
