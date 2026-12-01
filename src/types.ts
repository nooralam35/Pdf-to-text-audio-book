export type LanguageCode =
  | 'orig'
  | 'hi'
  | 'sa'
  | 'hinglish'
  | 'mr'
  | 'ur'
  | 'ar'
  | 'fa'
  | 'bn'
  | 'ta'
  | 'te'
  | 'gu'
  | 'pa'
  | 'kn'
  | 'ml'
  | 'or'
  | 'ne'
  | 'en'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'ru'
  | 'es'
  | 'fr'
  | 'de'
  | 'pt'
  | 'it'
  | 'tr'
  | 'id'
  | 'th'
  | 'vi'
  | 'he'
  | 'uk';

export type OcrScriptMode =
  | 'auto'
  | 'devanagari'
  | 'persoarabic'
  | 'bengali'
  | 'tamil'
  | 'telugu'
  | 'gujarati'
  | 'gurmukhi'
  | 'cjk'
  | 'cyrillic'
  | 'latin';

export type TranslationEngine = 'free' | 'ai';

export type TranslationStyle = 'faithful' | 'tutor';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  speechLang: string;
  canvasFont: string;
  cssClass: string;
  rtl?: boolean;
}

export type BlockKind =
  | 'heading'
  | 'subheading'
  | 'paragraph'
  | 'bullet'
  | 'callout'
  | 'caption'
  | 'table';

export interface TextBlock {
  id: string;
  kind: BlockKind;
  text: string;
  yPercent: number; // 0..100 from top of page
  fontSize: number;
}

export interface ExtractedFigure {
  id: string;
  dataUrl: string;
  yPercent: number; // 0..100 vertical center/top on original page
  widthRatio: number; // 0..1 of page width
  heightRatio: number; // 0..1 of page height
  aspectRatio: number;
}

export interface ParsedPage {
  pageNumber: number;
  width: number;
  height: number;
  blocks: TextBlock[];
  figures: ExtractedFigure[];
  isBlank: boolean;
  isOcr?: boolean;
  ocrEngine?: 'ai-vision' | 'tesseract';
  looksGarbled?: boolean;
  detectedLang?: string;
  scriptDirection?: 'ltr' | 'rtl';
}

export interface TranslatedBlock extends TextBlock {
  translatedText: string;
}

export type TextHighlightColor = 'amber' | 'sage' | 'sky' | 'rose';

export interface TextHighlight {
  id: string;
  blockId: string;
  startOffset: number;
  endOffset: number;
  selectedText: string;
  color: TextHighlightColor;
  note?: string;
  createdAt: number;
  updatedAt: number;
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definition: string;
  example?: string;
  examples?: string[];
  synonyms?: string[];
}

export interface DictionaryLookupResult {
  term: string;
  phonetic?: string;
  englishEquivalent?: string;
  targetEquivalent?: string;
  meanings: DictionaryMeaning[];
  usageExamples?: string[];
  groundingSources?: Array<{ title: string; uri: string }>;
  grounded?: boolean;
  summary?: string;
  source: string;
}

export interface TranslatedPageRecord {
  key: string; // `${bookId}::${lang}::${pageNumber}`
  bookId: string;
  pageNumber: number;
  lang: LanguageCode;
  engine: TranslationEngine;
  translationStyle?: TranslationStyle;
  blocks: TranslatedBlock[];
  figures: ExtractedFigure[];
  imageExplanations: string[];
  highlights?: TextHighlight[];
  updatedAt: number;
}

export interface ChapterItem {
  id: string;
  index: number;
  title: string;
  startPage: number; // 1-based PDF page
  endPage: number;   // 1-based PDF page
  bookPageLabel?: string;
}

export interface StoredBook {
  id: string;
  title: string;
  author: string;
  publicationDate?: string;
  publicationYear?: number;
  fileName: string;
  numPages: number;
  coverDataUrl: string;
  coverSource?: 'page1' | 'official';
  coverWidth?: number;
  coverHeight?: number;
  chapters: ChapterItem[];
  sourceUrl?: string;
  pdfData?: ArrayBuffer;
  hasLocalPdf?: boolean;
  addedAt: number;
  lastPage: number;
  pageWidth?: number;
  pageHeight?: number;
  annotations?: Record<number, PageAnnotationLayer>;
  bookmarks?: number[];
  isBookmarked?: boolean;
  bookmarkedAt?: number;
  lastOpenedAt?: number;
  lastAudioPage?: number;
  lastSentenceIndex?: number;
  lastNarrationSource?: 'translated' | 'original';
  lastTargetLang?: LanguageCode;
  discoveredBookId?: string;
  discoveredBook?: DiscoveredBook;
  externalSource?: BookSearchSource;
  externalUrl?: string;
}

export type BookSearchSource = 'internet_archive' | 'open_library' | 'gutenberg' | 'arxiv';

export type BookCategory =
  | 'all'
  | 'programming'
  | 'business'
  | 'business_finance'
  | 'science'
  | 'history'
  | 'world_history'
  | 'fiction'
  | 'self_help'
  | 'adventure_thrillers'
  | 'arts_cinema_photography'
  | 'life_stories_memoirs'
  | 'kids_books'
  | 'graphic_novels_manga'
  | 'computers_digital_tech'
  | 'hobbies_crafts_home'
  | 'mystery_crime_suspense'
  | 'engineering'
  | 'exam_preparation'
  | 'scifi_fantasy'
  | 'health_wellness'
  | 'family_personal_dev'
  | 'historical_fiction'
  | 'humor_satire'
  | 'languages_writing'
  | 'legal_studies'
  | 'contemporary_literature'
  | 'world_maps_atlases'
  | 'medical_textbooks'
  | 'political_studies'
  | 'reference_research'
  | 'spirituality_religion'
  | 'romantic_fiction'
  | 'school_textbooks'
  | 'science_math_textbooks'
  | 'science_tech_medicine'
  | 'social_sciences'
  | 'sports_fitness'
  | 'college_university_textbooks'
  | 'young_adult'
  | 'young_adult_reads'
  | 'study_guides_textbooks'
  | 'travel_guides';

export type BookFormatFilter = 'all' | 'pdf' | 'text' | 'online';

export type BookSortBy = 'relevance' | 'downloads' | 'rating' | 'latest' | 'oldest';

export interface DiscoveredBook {
  id: string;
  source: BookSearchSource;
  identifier: string;
  title: string;
  author: string;
  year?: number;
  language: string;
  pageCount?: number;
  downloads?: number;
  rating?: number;
  subjects: string[];
  description?: string;
  coverUrl?: string;
  pdfUrl?: string;
  textUrl?: string;
  epubUrl?: string;
  readOnlineUrl?: string;
  format: 'PDF' | 'EPUB / Text' | 'Read Online';
  isbn?: string;
}

export type ReadingTheme = 'light' | 'sepia' | 'dark';

export interface ChapterSummaryResult {
  chapterTitle: string;
  summary: string;
  keyTakeaways: string[];
  keyTerms: string[];
  readingTimeMinutes: number;
  source: 'ai' | 'extractive';
}

export interface SentenceSpan {
  id: string;
  blockId: string;
  text: string;
  globalIndex: number;
}

export type AnnotationTool = 'cursor' | 'highlight' | 'pen' | 'note' | 'eraser';

export interface AnnotationPoint {
  x: number; // normalized 0..1 relative to PDF page width
  y: number; // normalized 0..1 relative to PDF page height
}

export interface AnnotationStroke {
  id: string;
  mode: 'highlight' | 'pen';
  color: string;
  width: number; // base brush size at 540px reference width
  opacity: number; // 0.1..1.0
  points: AnnotationPoint[];
}

export interface StickyNote {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  text: string;
  color: 'amber' | 'sage' | 'sky' | 'rose';
  createdAt: number;
  updatedAt: number;
}

export interface PageAnnotationLayer {
  strokes: AnnotationStroke[];
  notes: StickyNote[];
  canvasDataUrl?: string; // transparent PNG snapshot of the HTML5 Canvas layer
  updatedAt: number;
}

export interface PageAnnotationRecord extends PageAnnotationLayer {
  key: string; // `${bookId}::${pageNumber}`
  bookId: string;
  pageNumber: number;
}

export interface BatchTranslationProgress {
  label: string;
  startPage: number;
  endPage: number;
  current: number;
  total: number;
  currentPage: number;
  startedAt: number;
  newlyTranslated: number;
  skippedCached: number;
  statusNote?: string;
}
