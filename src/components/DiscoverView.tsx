import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  Headphones,
  Languages,
  LayoutGrid,
  Loader2,
  Search,
  Star,
  Tag,
  Upload,
  X,
} from 'lucide-react';
import { resolveArchiveMetadata, searchGlobalBooks } from '../lib/bookDiscovery';
import { getLanguageOption } from '../lib/languages';
import type {
  BookCategory,
  BookFormatFilter,
  BookSortBy,
  DiscoveredBook,
  LanguageCode,
  StoredBook,
} from '../types';

export type DiscoverBookAction = 'read' | 'translate' | 'listen' | 'download' | 'bookmark';

interface DiscoverViewProps {
  targetLang: LanguageCode;
  savedBooks?: StoredBook[];
  onActionBook: (book: DiscoveredBook, action: DiscoverBookAction) => Promise<void>;
  loadingBookAction: { bookId: string; action: DiscoverBookAction; status: string } | null;
  onUploadPdf: (file: File) => void;
  isUploading: boolean;
}

type GenreGroupId =
  | 'all'
  | 'fiction'
  | 'textbooks'
  | 'stem'
  | 'history_arts'
  | 'business_society'
  | 'life_wellness';

interface CategoryDefinition {
  id: BookCategory;
  label: string;
  group: Exclude<GenreGroupId, 'all'> | 'all';
}

const CATEGORIES: CategoryDefinition[] = [
  { id: 'all', label: 'All Books', group: 'all' },
  { id: 'programming', label: 'Tech & Programming', group: 'stem' },
  { id: 'business', label: 'Business & Finance', group: 'business_society' },
  { id: 'science', label: 'Science', group: 'stem' },
  { id: 'history', label: 'World History', group: 'history_arts' },
  { id: 'fiction', label: 'Classic Fiction', group: 'fiction' },
  { id: 'self_help', label: 'Self-Help & Philosophy', group: 'life_wellness' },
  { id: 'adventure_thrillers', label: 'Adventure & Thrillers', group: 'fiction' },
  { id: 'arts_cinema_photography', label: 'Arts, Cinema & Photography', group: 'history_arts' },
  { id: 'life_stories_memoirs', label: 'Life Stories & Memoirs', group: 'history_arts' },
  { id: 'kids_books', label: 'Kids Books', group: 'fiction' },
  { id: 'graphic_novels_manga', label: 'Graphic Novels & Manga', group: 'fiction' },
  { id: 'computers_digital_tech', label: 'Computers & Digital Tech', group: 'stem' },
  { id: 'hobbies_crafts_home', label: 'Hobbies, Crafts & Home Living', group: 'life_wellness' },
  { id: 'mystery_crime_suspense', label: 'Mystery, Crime & Suspense', group: 'fiction' },
  { id: 'engineering', label: 'Engineering', group: 'stem' },
  { id: 'exam_preparation', label: 'Exam Preparation', group: 'textbooks' },
  { id: 'scifi_fantasy', label: 'Sci-Fi & Fantasy', group: 'fiction' },
  { id: 'health_wellness', label: 'Health & Wellness', group: 'life_wellness' },
  { id: 'family_personal_dev', label: 'Family & Personal Development', group: 'life_wellness' },
  { id: 'historical_fiction', label: 'History-based Fiction', group: 'fiction' },
  { id: 'humor_satire', label: 'Humor & Satire', group: 'fiction' },
  { id: 'languages_writing', label: 'Languages & Writing Skills', group: 'textbooks' },
  { id: 'legal_studies', label: 'Legal Studies', group: 'business_society' },
  { id: 'contemporary_literature', label: 'Contemporary Literature', group: 'fiction' },
  { id: 'world_maps_atlases', label: 'World Maps & Atlases', group: 'history_arts' },
  { id: 'medical_textbooks', label: 'Medical Textbooks', group: 'textbooks' },
  { id: 'political_studies', label: 'Political Studies', group: 'business_society' },
  { id: 'reference_research', label: 'Reference & Research', group: 'textbooks' },
  { id: 'spirituality_religion', label: 'Spirituality & Religion', group: 'history_arts' },
  { id: 'romantic_fiction', label: 'Romantic Fiction', group: 'fiction' },
  { id: 'school_textbooks', label: 'School Textbooks', group: 'textbooks' },
  { id: 'science_math_textbooks', label: 'Science & Math Textbooks', group: 'textbooks' },
  { id: 'science_tech_medicine', label: 'Science, Tech & Medicine', group: 'stem' },
  { id: 'social_sciences', label: 'Social Sciences', group: 'business_society' },
  { id: 'sports_fitness', label: 'Sports & Fitness', group: 'life_wellness' },
  { id: 'college_university_textbooks', label: 'College & University Textbooks', group: 'textbooks' },
  { id: 'young_adult', label: 'Young Adult Reads', group: 'fiction' },
  { id: 'study_guides_textbooks', label: 'Study Guides & Textbooks', group: 'textbooks' },
  { id: 'travel_guides', label: 'Travel Guides', group: 'history_arts' },
];

const GENRE_GROUPS: Array<{ id: GenreGroupId; label: string }> = [
  { id: 'all', label: 'All Genres' },
  { id: 'fiction', label: 'Fiction & Stories' },
  { id: 'textbooks', label: 'Textbooks & Exams' },
  { id: 'stem', label: 'Science & Tech' },
  { id: 'history_arts', label: 'History, Arts & Travel' },
  { id: 'business_society', label: 'Business & Law' },
  { id: 'life_wellness', label: 'Life & Wellness' },
];

const FEATURED_GENRE_TAG_IDS: BookCategory[] = [
  'all',
  'adventure_thrillers',
  'arts_cinema_photography',
  'history',
  'mystery_crime_suspense',
  'scifi_fantasy',
  'business',
  'programming',
  'medical_textbooks',
  'exam_preparation',
  'school_textbooks',
  'kids_books',
  'graphic_novels_manga',
  'world_maps_atlases',
  'travel_guides',
  'spirituality_religion',
];

const SEARCH_LANGUAGES = [
  { code: 'all', label: 'All World Languages' },
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'Hindi' },
  { code: 'sa', label: 'Sanskrit' },
  { code: 'ur', label: 'Urdu' },
  { code: 'ar', label: 'Arabic' },
  { code: 'bn', label: 'Bengali' },
  { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
  { code: 'mr', label: 'Marathi' },
  { code: 'gu', label: 'Gujarati' },
  { code: 'pa', label: 'Punjabi' },
  { code: 'es', label: 'Spanish' },
  { code: 'fr', label: 'French' },
  { code: 'de', label: 'German' },
  { code: 'pt', label: 'Portuguese' },
  { code: 'it', label: 'Italian' },
  { code: 'ru', label: 'Russian' },
  { code: 'zh', label: 'Chinese' },
  { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' },
  { code: 'fa', label: 'Persian' },
  { code: 'tr', label: 'Turkish' },
  { code: 'id', label: 'Indonesian' },
];

function formatCompactCount(n?: number): string | null {
  if (!n || n <= 0) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

function sourceDisplayName(source: DiscoveredBook['source']): string {
  if (source === 'internet_archive') return 'Internet Archive';
  if (source === 'open_library') return 'Open Library';
  if (source === 'arxiv') return 'arXiv Open PDF';
  return 'Project Gutenberg';
}

function safeExternalUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

const EMPTY_SAVED_BOOKS: StoredBook[] = [];

interface JacketTheme {
  bg: string;
  spine: string;
  accent: string;
  border: string;
  motif: 'cosmos' | 'quantum' | 'circuit' | 'botanical' | 'arch' | 'compass';
}

const JACKET_THEMES: JacketTheme[] = [
  {
    bg: 'linear-gradient(155deg, #0F2038 0%, #173459 55%, #0B1628 100%)',
    spine: 'rgba(255,255,255,0.16)',
    accent: '#E8B959',
    border: 'rgba(232,185,89,0.45)',
    motif: 'cosmos',
  },
  {
    bg: 'linear-gradient(155deg, #27184A 0%, #3C2470 55%, #190F32 100%)',
    spine: 'rgba(255,255,255,0.15)',
    accent: '#C4B5FD',
    border: 'rgba(196,181,253,0.42)',
    motif: 'quantum',
  },
  {
    bg: 'linear-gradient(155deg, #0E3330 0%, #164E49 55%, #092220 100%)',
    spine: 'rgba(255,255,255,0.15)',
    accent: '#5EEAD4',
    border: 'rgba(94,234,212,0.42)',
    motif: 'circuit',
  },
  {
    bg: 'linear-gradient(155deg, #4C151F 0%, #701E2D 55%, #330C13 100%)',
    spine: 'rgba(255,255,255,0.16)',
    accent: '#F5CE85',
    border: 'rgba(245,206,133,0.45)',
    motif: 'arch',
  },
  {
    bg: 'linear-gradient(155deg, #163725 0%, #215338 55%, #0E2418 100%)',
    spine: 'rgba(255,255,255,0.15)',
    accent: '#B7E4C7',
    border: 'rgba(183,228,199,0.42)',
    motif: 'botanical',
  },
  {
    bg: 'linear-gradient(155deg, #3B2214 0%, #633820 55%, #26150B 100%)',
    spine: 'rgba(255,255,255,0.16)',
    accent: '#F6C682',
    border: 'rgba(246,198,130,0.45)',
    motif: 'compass',
  },
  {
    bg: 'linear-gradient(155deg, #1B2838 0%, #2D435C 55%, #111A24 100%)',
    spine: 'rgba(255,255,255,0.16)',
    accent: '#93C5FD',
    border: 'rgba(147,197,253,0.42)',
    motif: 'quantum',
  },
  {
    bg: 'linear-gradient(155deg, #3C1838 0%, #5B2455 55%, #260E23 100%)',
    spine: 'rgba(255,255,255,0.15)',
    accent: '#F9A8D4',
    border: 'rgba(249,168,212,0.42)',
    motif: 'cosmos',
  },
];

function hashStringDeterministic(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function pickJacketTheme(book: DiscoveredBook): JacketTheme {
  const hay = `${book.title} ${(book.subjects ?? []).join(' ')}`.toLowerCase();
  const h = hashStringDeterministic(`${book.id}|${book.title}`);

  // Pick subject-matched motif while varying rich hardcover palettes deterministically
  let motif: JacketTheme['motif'] = JACKET_THEMES[h % JACKET_THEMES.length].motif;
  let palettePool = JACKET_THEMES;

  if (/astro|telescope|pulsar|galaxy|cosmolog|star|planet|space|observatory|solar/.test(hay)) {
    motif = 'cosmos';
    palettePool = [JACKET_THEMES[0], JACKET_THEMES[7], JACKET_THEMES[6]];
  } else if (/quantum|string|physics|particle|collider|math|algebra|relativity|energy|qft/.test(hay)) {
    motif = 'quantum';
    palettePool = [JACKET_THEMES[1], JACKET_THEMES[0], JACKET_THEMES[6]];
  } else if (/game|computer|vision|neural|ai|machine|software|algorithm|code|digital|cyber|robot|engineer/.test(hay)) {
    motif = 'circuit';
    palettePool = [JACKET_THEMES[2], JACKET_THEMES[6], JACKET_THEMES[1]];
  } else if (/bio|medic|health|plant|nature|botan|ecolog|earth|life|genomic/.test(hay)) {
    motif = 'botanical';
    palettePool = [JACKET_THEMES[4], JACKET_THEMES[2], JACKET_THEMES[5]];
  } else if (/map|atlas|travel|voyage|world|geo|sea|expedition|adventure/.test(hay)) {
    motif = 'compass';
    palettePool = [JACKET_THEMES[5], JACKET_THEMES[0], JACKET_THEMES[4]];
  } else if (/history|novel|poem|classic|story|fiction|religion|law|philosoph|art/.test(hay)) {
    motif = 'arch';
    palettePool = [JACKET_THEMES[3], JACKET_THEMES[5], JACKET_THEMES[7]];
  }

  const chosen = palettePool[h % palettePool.length];
  return { ...chosen, motif };
}

const JacketEmblemSvg: React.FC<{ motif: JacketTheme['motif']; color: string }> = ({
  motif,
  color,
}) => {
  if (motif === 'cosmos') {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
        <ellipse cx="40" cy="22" rx="28" ry="10" fill="none" stroke={color} strokeWidth="0.9" strokeOpacity="0.6" transform="rotate(-14 40 22)" />
        <ellipse cx="40" cy="22" rx="18" ry="16" fill="none" stroke={color} strokeWidth="0.7" strokeOpacity="0.35" strokeDasharray="2 2" />
        <circle cx="40" cy="22" r="5.5" fill={color} fillOpacity="0.85" />
        <circle cx="62" cy="14" r="2" fill={color} fillOpacity="0.9" />
        <circle cx="17" cy="29" r="1.4" fill={color} fillOpacity="0.7" />
        <circle cx="24" cy="10" r="1" fill={color} fillOpacity="0.6" />
        <circle cx="57" cy="34" r="1.2" fill={color} fillOpacity="0.6" />
      </svg>
    );
  }
  if (motif === 'quantum') {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
        <path d="M6 22 Q 23 6, 40 22 T 74 22" fill="none" stroke={color} strokeWidth="1.2" strokeOpacity="0.8" />
        <path d="M6 22 Q 23 38, 40 22 T 74 22" fill="none" stroke={color} strokeWidth="0.9" strokeOpacity="0.45" />
        <circle cx="40" cy="22" r="3" fill={color} fillOpacity="0.9" />
        <circle cx="23" cy="14" r="1.6" fill={color} fillOpacity="0.75" />
        <circle cx="57" cy="30" r="1.6" fill={color} fillOpacity="0.75" />
      </svg>
    );
  }
  if (motif === 'circuit') {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
        <polygon points="40,5 56,14 56,30 40,39 24,30 24,14" fill="none" stroke={color} strokeWidth="1" strokeOpacity="0.75" />
        <polygon points="40,12 49,17 49,27 40,32 31,27 31,17" fill="none" stroke={color} strokeWidth="0.8" strokeOpacity="0.45" />
        <line x1="10" y1="22" x2="24" y2="22" stroke={color} strokeWidth="0.9" strokeOpacity="0.6" />
        <line x1="56" y1="22" x2="70" y2="22" stroke={color} strokeWidth="0.9" strokeOpacity="0.6" />
        <circle cx="40" cy="22" r="2.6" fill={color} fillOpacity="0.9" />
        <circle cx="10" cy="22" r="1.6" fill={color} fillOpacity="0.75" />
        <circle cx="70" cy="22" r="1.6" fill={color} fillOpacity="0.75" />
      </svg>
    );
  }
  if (motif === 'botanical') {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
        <path d="M40 38 L40 8" stroke={color} strokeWidth="1" strokeOpacity="0.75" />
        <path d="M40 28 C28 26, 24 16, 36 14 C38 18, 39 23, 40 28 Z" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="0.9" />
        <path d="M40 24 C52 22, 56 12, 44 10 C42 14, 41 19, 40 24 Z" fill={color} fillOpacity="0.28" stroke={color} strokeWidth="0.9" />
        <circle cx="40" cy="7" r="2" fill={color} fillOpacity="0.85" />
      </svg>
    );
  }
  if (motif === 'compass') {
    return (
      <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
        <circle cx="40" cy="22" r="15" fill="none" stroke={color} strokeWidth="0.9" strokeOpacity="0.6" />
        <polygon points="40,5 43.5,19 57,22 43.5,25 40,39 36.5,25 23,22 36.5,19" fill={color} fillOpacity="0.3" stroke={color} strokeWidth="0.9" />
        <circle cx="40" cy="22" r="2" fill={color} />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 80 44" className="w-full h-full" aria-hidden="true">
      <path d="M22 38 L22 18 A18 14 0 0 1 58 18 L58 38" fill="none" stroke={color} strokeWidth="1" strokeOpacity="0.7" />
      <path d="M28 38 L28 20 A12 9 0 0 1 52 20 L52 38" fill="none" stroke={color} strokeWidth="0.75" strokeOpacity="0.4" />
      <circle cx="40" cy="21" r="3" fill={color} fillOpacity="0.85" />
      <line x1="16" y1="38" x2="64" y2="38" stroke={color} strokeWidth="1" strokeOpacity="0.6" />
    </svg>
  );
};

const IllustratedBookJacket: React.FC<{
  book: DiscoveredBook;
  size: 'card' | 'modal';
}> = React.memo(({ book, size }) => {
  const theme = useMemo(() => pickJacketTheme(book), [book]);
  const isModal = size === 'modal';

  return (
    <div
      className="relative w-full h-full flex flex-col justify-between overflow-hidden select-none text-left"
      style={{ background: theme.bg }}
    >
      {/* Realistic Left Hardcover Spine Shadow & Crease */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-2.5"
        style={{
          background:
            'linear-gradient(90deg, rgba(0,0,0,0.42) 0%, rgba(255,255,255,0.16) 55%, rgba(0,0,0,0.22) 85%, transparent 100%)',
        }}
      />
      {/* Subtle Foil Inner Frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-[5px] left-[9px] rounded-[2px]"
        style={{ border: `1px solid ${theme.border}` }}
      />

      {/* Clean Top Year Accent (watermark-free) */}
      <div
        className={`relative z-10 flex items-center justify-end ${
          isModal ? 'pl-4 pr-3 pt-3 min-h-[20px]' : 'pl-3 pr-2 pt-2 min-h-[14px]'
        }`}
      >
        {book.year && (
          <span
            className={`font-mono-num shrink-0 opacity-80 ${
              isModal ? 'text-[8px]' : 'text-[6.5px]'
            }`}
            style={{ color: theme.accent }}
          >
            {book.year}
          </span>
        )}
      </div>

      {/* Thematic Vector Emblem Band */}
      <div
        className={`relative z-10 flex items-center justify-center ${
          isModal ? 'h-16 px-4 my-1' : 'h-9 px-2.5'
        }`}
      >
        <JacketEmblemSvg motif={theme.motif} color={theme.accent} />
      </div>

      {/* Editorial Title & Author Footer */}
      <div
        className={`relative z-10 ${
          isModal ? 'pl-4 pr-3 pb-3.5 space-y-1.5' : 'pl-3 pr-2 pb-2 space-y-1'
        }`}
      >
        <div
          aria-hidden="true"
          className="h-px w-6 opacity-70"
          style={{ backgroundColor: theme.accent }}
        />
        <p
          className={`font-display font-semibold leading-[1.18] text-[#FAF8F4] ${
            isModal ? 'text-xs line-clamp-4' : 'text-[10px] line-clamp-3'
          }`}
        >
          {book.title}
        </p>
        <p
          className={`truncate opacity-80 ${
            isModal ? 'text-[10px]' : 'text-[8px]'
          }`}
          style={{ color: theme.accent }}
        >
          {book.author}
        </p>
      </div>
    </div>
  );
});

const BookCoverFrame: React.FC<{
  book: DiscoveredBook;
  size?: 'card' | 'modal';
}> = React.memo(({ book, size = 'card' }) => {
  const coverCandidates = useMemo(() => {
    const urls: string[] = [];
    const isBlockedGutenbergUrl =
      typeof book.coverUrl === 'string' &&
      /^https?:\/\/(?:www\.)?gutenberg\.org\//i.test(book.coverUrl);
    const isArchiveScanThumb =
      typeof book.coverUrl === 'string' &&
      /^https?:\/\/archive\.org\/services\/img\//i.test(book.coverUrl);

    // 1. Fresh original publisher cover URL directly (e.g. covers.openlibrary.org)
    if (book.coverUrl && !isBlockedGutenbergUrl && !isArchiveScanThumb) {
      urls.push(book.coverUrl);
    }

    // 2. Server-side fresh original Open Library cover resolver (watermark-free)
    if (book.title && book.title.trim().length >= 2) {
      const params = new URLSearchParams({ title: book.title.slice(0, 140) });
      if (book.author && !/^(unknown|various|arxiv)/i.test(book.author)) {
        params.set('author', book.author.slice(0, 80));
      }
      urls.push(`/api/books/resolve-cover?${params.toString()}`);
    }

    // 3. Direct Gutenberg URL as last backup
    if (book.coverUrl && isBlockedGutenbergUrl && !urls.includes(book.coverUrl)) {
      urls.push(book.coverUrl);
    }

    return urls;
  }, [book.coverUrl, book.title, book.author]);

  const [candidateIdx, setCandidateIdx] = useState(0);
  const [imageLoaded, setImageLoaded] = useState(false);

  useEffect(() => {
    setCandidateIdx(0);
    setImageLoaded(false);
  }, [coverCandidates]);

  const dimClass =
    size === 'modal'
      ? 'w-40 sm:w-48 aspect-[3/4] shrink-0'
      : 'w-24 sm:w-28 aspect-[3/4] shrink-0';

  const activeCoverUrl = coverCandidates[candidateIdx];

  return (
    <div
      className={`${dimClass} relative overflow-hidden rounded-[4px] border border-stone-300/80 dark:border-stone-700/90 shadow-sm`}
    >
      {/* Always-ready Illustrated Publisher Book Jacket underneath (zero blank/broken boxes) */}
      <IllustratedBookJacket book={book} size={size} />

      {/* Real photographed cover fades in cleanly once verified non-empty (>= 24x24px) */}
      {activeCoverUrl && (
        <img
          key={activeCoverUrl}
          src={activeCoverUrl}
          alt={`${book.title} cover`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onLoad={(e) => {
            const img = e.currentTarget;
            if (img.naturalWidth < 24 || img.naturalHeight < 24) {
              setImageLoaded(false);
              setCandidateIdx((prev) => prev + 1);
            } else {
              setImageLoaded(true);
            }
          }}
          onError={() => {
            setImageLoaded(false);
            setCandidateIdx((prev) => prev + 1);
          }}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            imageLoaded ? 'opacity-100' : 'opacity-0'
          }`}
        />
      )}
    </div>
  );
});

const DiscoverViewInner: React.FC<DiscoverViewProps> = ({
  targetLang,
  savedBooks = EMPTY_SAVED_BOOKS,
  onActionBook,
  loadingBookAction,
  onUploadPdf,
  isUploading,
}) => {
  const [queryInput, setQueryInput] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [category, setCategory] = useState<BookCategory>('all');
  const [searchLang, setSearchLang] = useState('all');
  const [format, setFormat] = useState<BookFormatFilter>('all');
  const [sort, setSort] = useState<BookSortBy>('downloads');
  const [page, setPage] = useState(1);

  const [books, setBooks] = useState<DiscoveredBook[]>([]);
  const [sourceCounts, setSourceCounts] = useState({
    internetArchive: 0,
    openLibrary: 0,
    gutenberg: 0,
    arxiv: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Book Details Modal state
  const [selectedBook, setSelectedBook] = useState<DiscoveredBook | null>(null);
  const [enrichedDescription, setEnrichedDescription] = useState<string | null>(null);
  const [enrichedPages, setEnrichedPages] = useState<number | null>(null);
  const [isEnrichingModal, setIsEnrichingModal] = useState(false);

  const [showAllCategories, setShowAllCategories] = useState(false);
  const [activeGenreGroup, setActiveGenreGroup] = useState<GenreGroupId>('all');
  const [categoryFilterText, setCategoryFilterText] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const categoryBarRef = useRef<HTMLDivElement | null>(null);
  const categoryTabRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const targetLangOption = getLanguageOption(targetLang);

  const activeCategoryMeta = useMemo(
    () => CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0],
    [category]
  );

  const visibleGenreTags = useMemo(() => {
    const q = categoryFilterText.trim().toLowerCase();
    if (q) {
      return CATEGORIES.filter((c) => c.label.toLowerCase().includes(q));
    }
    if (activeGenreGroup !== 'all') {
      return CATEGORIES.filter((c) => c.id === 'all' || c.group === activeGenreGroup);
    }
    if (showAllCategories) {
      return CATEGORIES;
    }
    const featuredSet = new Set<BookCategory>(FEATURED_GENRE_TAG_IDS);
    featuredSet.add(category);
    return CATEGORIES.filter((c) => featuredSet.has(c.id));
  }, [categoryFilterText, activeGenreGroup, showAllCategories, category]);

  const handleSelectCategory = useCallback((nextCategory: BookCategory) => {
    setCategory(nextCategory);
    setPage(1);
    setCategoryFilterText('');
    window.requestAnimationFrame(() => {
      categoryTabRefs.current[nextCategory]?.scrollIntoView({
        behavior: 'smooth',
        inline: 'center',
        block: 'nearest',
      });
    });
  }, []);

  const scrollCategoryBar = useCallback((direction: 'left' | 'right') => {
    const el = categoryBarRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction === 'left' ? -320 : 320,
      behavior: 'smooth',
    });
  }, []);

  const savedBooksLookup = useMemo(() => {
    const byDiscoveredId = new Map<string, StoredBook>();
    const byStoredId = new Map<string, StoredBook>();
    for (const b of savedBooks) {
      if (b.discoveredBookId) byDiscoveredId.set(b.discoveredBookId, b);
      byStoredId.set(b.id, b);
    }
    return { byDiscoveredId, byStoredId };
  }, [savedBooks]);

  const findSavedBook = useCallback(
    (book: DiscoveredBook): StoredBook | undefined => {
      const direct = savedBooksLookup.byDiscoveredId.get(book.id);
      if (direct) return direct;
      const legacyStoredId = `discover-${book.source}-${book.identifier
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 40)}`;
      return savedBooksLookup.byStoredId.get(legacyStoredId);
    },
    [savedBooksLookup]
  );

  const runSearch = useCallback(
    async (opts: {
      q: string;
      cat: BookCategory;
      lang: string;
      fmt: BookFormatFilter;
      srt: BookSortBy;
      pg: number;
    }) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setIsLoading(true);
      setError(null);
      try {
        const res = await searchGlobalBooks({
          query: opts.q,
          category: opts.cat,
          lang: opts.lang,
          format: opts.fmt,
          sort: opts.srt,
          page: opts.pg,
          signal: controller.signal,
        });
        if (!controller.signal.aborted) {
          setBooks(res.books);
          setSourceCounts({
            internetArchive: res.sources.internetArchive ?? 0,
            openLibrary: res.sources.openLibrary ?? 0,
            gutenberg: res.sources.gutenberg ?? 0,
            arxiv: res.sources.arxiv ?? 0,
          });
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach public e-book repositories right now.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    runSearch({
      q: activeQuery,
      cat: category,
      lang: searchLang,
      fmt: format,
      srt: sort,
      pg: page,
    });
    return () => {
      abortRef.current?.abort();
    };
  }, [activeQuery, category, searchLang, format, sort, page, runSearch]);

  // Enrich Internet Archive book details when modal opens
  useEffect(() => {
    if (!selectedBook) {
      setEnrichedDescription(null);
      setEnrichedPages(null);
      setIsEnrichingModal(false);
      return;
    }
    if (
      (selectedBook.source === 'internet_archive' ||
        (selectedBook.source === 'open_library' && Boolean(selectedBook.pdfUrl))) &&
      (!selectedBook.description || !selectedBook.pageCount)
    ) {
      let cancelled = false;
      setIsEnrichingModal(true);
      resolveArchiveMetadata(selectedBook.identifier)
        .then((meta) => {
          if (cancelled) return;
          if (meta.description) setEnrichedDescription(meta.description);
          if (meta.pageCount) setEnrichedPages(meta.pageCount);
        })
        .catch(() => {})
        .finally(() => {
          if (!cancelled) setIsEnrichingModal(false);
        });
      return () => {
        cancelled = true;
      };
    }
  }, [selectedBook]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryInput.trim();
    setPage(1);
    setActiveQuery(trimmed);
    if (trimmed) {
      setSort('relevance');
    } else if (sort === 'relevance') {
      setSort('downloads');
    }
  };

  const quickQueries = [
    'World History',
    'Travel Guides',
    'Medical Textbooks',
    'Python Programming',
    'World Atlas',
    'Exam Preparation',
    'Sherlock Holmes',
  ];

  const isBusyGlobal = Boolean(loadingBookAction);

  return (
    <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      {/* Hero Discovery Header */}
      <section className="space-y-5 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 pb-7">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-widest text-stone-500 dark:text-stone-400">
              World Books Search Engine · Full Books · {CATEGORIES.length} Categories
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-stone-950 sepia:text-[#2E241A] dark:text-stone-50">
              World Books &amp; Full PDF Discovery Hub
            </h1>
            <p className="mt-2 text-sm sm:text-[15px] text-stone-600 sepia:text-[#574838] dark:text-stone-400 leading-relaxed">
              Search full books with covers across Internet Archive, Open Library, Project
              Gutenberg, and arXiv. Every result opens directly for online reading,{' '}
              {targetLangOption.name} translation, audiobook narration, bookmarking, and instant
              PDF download.
            </p>
          </div>

          <div className="shrink-0">
            <input
              ref={uploadInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onUploadPdf(f);
                e.target.value = '';
              }}
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => uploadInputRef.current?.click()}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-sm font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-amber-700 dark:text-amber-500" />
              <span>{isUploading ? 'Parsing Local PDF…' : 'Upload Local PDF'}</span>
            </button>
          </div>
        </div>

        {/* Focal Unified Search Form */}
        <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-stone-400 dark:text-stone-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="search"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search by book title, author, topic, or ISBN (e.g. Python, Physics, Pride and Prejudice)…"
              aria-label="Search free e-books and PDFs"
              className="w-full h-11 pl-10 pr-10 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-sm text-stone-950 dark:text-stone-50 placeholder:text-stone-400 dark:placeholder:text-stone-500 focus:outline-none focus:border-amber-700 dark:focus:border-amber-500 transition-colors"
            />
            {queryInput && (
              <button
                type="button"
                onClick={() => {
                  setQueryInput('');
                  setActiveQuery('');
                  if (sort === 'relevance') setSort('downloads');
                  setPage(1);
                }}
                aria-label="Clear search query"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 h-7 w-7 inline-flex items-center justify-center rounded text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="h-11 px-6 rounded-md text-sm font-medium bg-amber-700 hover:bg-amber-800 text-white transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-2"
          >
            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>Search Books</span>
          </button>
        </form>

        {/* Quick Topic Shortcuts */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-stone-500 dark:text-stone-400">
          <span>Popular searches:</span>
          {quickQueries.map((term, idx) => (
            <React.Fragment key={term}>
              <button
                type="button"
                onClick={() => {
                  setQueryInput(term);
                  setActiveQuery(term);
                  setSort('relevance');
                  setPage(1);
                }}
                className="text-stone-700 dark:text-stone-300 hover:text-amber-800 dark:hover:text-amber-400 underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
              >
                {term}
              </button>
              {idx < quickQueries.length - 1 && <span aria-hidden="true">·</span>}
            </React.Fragment>
          ))}
        </div>
      </section>

      {/* Active Fetching Progress Banner */}
      {loadingBookAction && (
        <div className="rounded-md border border-amber-700/40 bg-amber-50/90 dark:bg-amber-950/35 px-4 py-3 flex items-center gap-3 text-sm text-amber-950 dark:text-amber-100">
          <Loader2 className="w-4 h-4 animate-spin text-amber-700 dark:text-amber-400 shrink-0" />
          <span className="font-medium">{loadingBookAction.status}</span>
        </div>
      )}

      {/* Smart Filter & Sort Controls */}
      <section className="space-y-4">
        {/* Category Tabs + Scroll & Full Directory Picker */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800">
            <button
              type="button"
              onClick={() => scrollCategoryBar('left')}
              aria-label="Scroll categories left"
              className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer mb-1"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div
              ref={categoryBarRef}
              role="tablist"
              aria-label="Book categories"
              className="flex-1 flex items-center gap-1 overflow-x-auto pb-1 scroll-smooth"
            >
              {CATEGORIES.map((cat) => {
                const active = category === cat.id;
                return (
                  <button
                    key={cat.id}
                    ref={(el) => {
                      categoryTabRefs.current[cat.id] = el;
                    }}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => handleSelectCategory(cat.id)}
                    className={`px-3 py-2 text-xs sm:text-[13px] font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-700 dark:border-amber-500 text-stone-950 dark:text-stone-50'
                        : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => scrollCategoryBar('right')}
              aria-label="Scroll categories right"
              className="hidden sm:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-stone-500 hover:text-stone-950 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer mb-1"
            >
              <ChevronRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveGenreGroup('all');
                setShowAllCategories((prev) => !prev);
              }}
              aria-expanded={showAllCategories}
              className={`h-8 px-2.5 mb-1 shrink-0 inline-flex items-center gap-1.5 rounded-md border text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                showAllCategories
                  ? 'border-amber-700 bg-amber-700 text-white'
                  : 'border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">All {CATEGORIES.length}</span>
              <span className="sm:hidden">{CATEGORIES.length}</span>
            </button>
          </div>

          {/* Interactive Genre Tag Filter Bar */}
          <div
            role="region"
            aria-label="Filter books by genre tags"
            className="rounded-lg border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-3.5 space-y-3"
          >
            {/* Top Row: Genre Collection Switcher + Quick Tag Search */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400 shrink-0 mr-1">
                  <Tag className="w-3.5 h-3.5 text-amber-700 dark:text-amber-500" />
                  <span>Genres</span>
                </span>
                {GENRE_GROUPS.map((grp) => {
                  const isActiveGroup = activeGenreGroup === grp.id && !categoryFilterText.trim();
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => {
                        setActiveGenreGroup(grp.id);
                        setCategoryFilterText('');
                      }}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        isActiveGroup
                          ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                          : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      {grp.label}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full md:w-56 shrink-0">
                <Search
                  aria-hidden="true"
                  className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                />
                <input
                  type="search"
                  value={categoryFilterText}
                  onChange={(e) => setCategoryFilterText(e.target.value)}
                  placeholder="Filter genre tags…"
                  aria-label="Filter genre tags"
                  className="w-full h-7 pl-8 pr-7 rounded border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#121110] text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-amber-700"
                />
                {categoryFilterText && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilterText('')}
                    aria-label="Clear genre tag filter"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Selectable Genre Tags */}
            {visibleGenreTags.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-1">
                No genre tag matches &ldquo;{categoryFilterText}&rdquo;.
              </p>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                {visibleGenreTags.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => handleSelectCategory(cat.id)}
                      className={`h-7 px-2.5 rounded-md border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                        active
                          ? 'border-amber-700 bg-amber-700 text-white'
                          : 'border-stone-200 sepia:border-[#D8CBB0] dark:border-stone-700/90 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#141312] text-stone-700 dark:text-stone-300 hover:border-amber-700/60 hover:text-stone-950 dark:hover:text-stone-50'
                      }`}
                    >
                      <span>{cat.label}</span>
                    </button>
                  );
                })}

                {activeGenreGroup === 'all' && !categoryFilterText.trim() && (
                  <button
                    type="button"
                    onClick={() => setShowAllCategories((prev) => !prev)}
                    className="h-7 px-2.5 rounded-md border border-dashed border-stone-300 sepia:border-[#CBBBA0] dark:border-stone-700 text-xs font-medium text-amber-800 dark:text-amber-400 hover:border-amber-700 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {showAllCategories
                      ? 'Show fewer tags'
                      : `+${CATEGORIES.length - visibleGenreTags.length} more genres`}
                  </button>
                )}

                {category !== 'all' && (
                  <button
                    type="button"
                    onClick={() => handleSelectCategory('all')}
                    className="ml-auto h-7 px-2.5 rounded-md border border-stone-300 dark:border-stone-700 text-[11px] font-medium text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-50 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Active: {activeCategoryMeta.label}</span>
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Language, Format, Sort & Counts Row */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by book language"
              value={searchLang}
              onChange={(e) => {
                setSearchLang(e.target.value);
                setPage(1);
              }}
              className="h-9 px-3 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:border-amber-700 cursor-pointer"
            >
              {SEARCH_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>

            <div className="inline-flex rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-0.5">
              {(
                [
                  { id: 'all', label: 'All Formats' },
                  { id: 'pdf', label: 'PDF' },
                  { id: 'text', label: 'EPUB / Text' },
                ] as const
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => {
                    setFormat(fmt.id);
                    setPage(1);
                  }}
                  className={`h-8 px-2.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                    format === fmt.id
                      ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                      : 'text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100'
                  }`}
                >
                  {fmt.label}
                </button>
              ))}
            </div>

            <select
              aria-label="Sort book results"
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as BookSortBy);
                setPage(1);
              }}
              className="h-9 px-3 rounded-md border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:border-amber-700 cursor-pointer"
            >
              <option value="relevance">Sort: Best Match</option>
              <option value="downloads">Sort: Most Downloaded</option>
              <option value="latest">Sort: Latest Published</option>
              <option value="oldest">Sort: Oldest Classics</option>
              <option value="rating">Sort: Top Rated</option>
            </select>
          </div>

          <div className="text-xs text-stone-500 dark:text-stone-400 font-mono-num">
            {isLoading
              ? 'Searching global libraries…'
              : `${books.length} results · Archive ${sourceCounts.internetArchive} · Open Library ${sourceCounts.openLibrary} · Gutenberg ${sourceCounts.gutenberg}${
                  sourceCounts.arxiv > 0 ? ` · arXiv ${sourceCounts.arxiv}` : ''
                }`}
          </div>
        </div>
      </section>

      {/* Error State */}
      {error && (
        <div className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50/70 dark:bg-red-950/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-red-900 dark:text-red-200">{error}</p>
            <p className="mt-1 text-xs text-red-700/80 dark:text-red-300/80">
              Public book repositories occasionally throttle traffic. Retry or upload a local PDF directly.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              runSearch({
                q: activeQuery,
                cat: category,
                lang: searchLang,
                fmt: format,
                srt: sort,
                pg: page,
              })
            }
            className="h-9 px-4 rounded-md text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950 cursor-pointer shrink-0"
          >
            Retry Search
          </button>
        </div>
      )}

      {/* Results Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-4 space-y-4 animate-pulse"
            >
              <div className="flex gap-4">
                <div className="w-24 aspect-[3/4] rounded bg-stone-200 dark:bg-stone-800 shrink-0" />
                <div className="flex-1 space-y-2.5 py-1">
                  <div className="h-4 bg-stone-200 dark:bg-stone-800 rounded w-5/6" />
                  <div className="h-3 bg-stone-200 dark:bg-stone-800 rounded w-1/2" />
                  <div className="h-3 bg-stone-200 dark:bg-stone-800 rounded w-3/4" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-stone-200/70 dark:border-stone-800/70">
                <div className="h-8 bg-stone-200 dark:bg-stone-800 rounded" />
                <div className="h-8 bg-stone-200 dark:bg-stone-800 rounded" />
                <div className="h-8 bg-stone-200 dark:bg-stone-800 rounded" />
                <div className="h-8 bg-stone-200 dark:bg-stone-800 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : books.length === 0 ? (
        <div className="rounded-lg border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] px-6 py-14 text-center">
          <BookOpen className="w-7 h-7 mx-auto text-stone-400" />
          <h2 className="mt-3 font-display text-lg font-semibold text-stone-900 dark:text-stone-100">
            No matching public-domain books found
          </h2>
          <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Try switching format to &ldquo;All Formats&rdquo;, broadening the category, or searching a
            different title or author name.
          </p>
          <button
            type="button"
            onClick={() => {
              setQueryInput('');
              setActiveQuery('');
              setCategory('all');
              setSearchLang('all');
              setFormat('all');
              setPage(1);
            }}
            className="mt-4 h-9 px-4 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {books.map((book) => {
              const downloadsLabel = formatCompactCount(book.downloads);
              const isThisBookLoading = loadingBookAction?.bookId === book.id;
              const savedMatch = findSavedBook(book);
              const isSavedBookmark = Boolean(savedMatch?.isBookmarked);
              const hasReadingResume = Boolean(savedMatch && (savedMatch.lastPage ?? 1) > 1);
              const hasAudioResume = Boolean(
                savedMatch &&
                  (savedMatch.lastAudioPage !== undefined ||
                    savedMatch.lastSentenceIndex !== undefined)
              );

              return (
                <article
                  key={book.id}
                  className={`flex flex-col rounded-lg border bg-white sepia:bg-[#FBF6E9] dark:bg-[#191816] p-4 transition-colors ${
                    isSavedBookmark
                      ? 'border-amber-700/55 dark:border-amber-500/55'
                      : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 hover:border-stone-300 dark:hover:border-stone-700'
                  }`}
                >
                  {/* Top Split: Cover + Editorial Metadata */}
                  <div className="flex gap-4 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedBook(book)}
                      aria-label={`Inspect details for ${book.title}`}
                      className="shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-700 rounded-[3px] cursor-pointer"
                    >
                      <BookCoverFrame book={book} size="card" />
                    </button>

                    <div className="min-w-0 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate pt-0.5">
                          {sourceDisplayName(book.source)} · {book.format}
                        </p>

                        <button
                          type="button"
                          disabled={isBusyGlobal}
                          onClick={() => onActionBook(book, 'bookmark')}
                          title={
                            isSavedBookmark
                              ? 'Bookmarked in My Library — click to remove bookmark'
                              : 'Bookmark & save this book to My Library'
                          }
                          aria-label={
                            isSavedBookmark
                              ? `Remove ${book.title} bookmark`
                              : `Bookmark ${book.title} to My Library`
                          }
                          className={`shrink-0 h-7 w-7 inline-flex items-center justify-center rounded border transition-colors cursor-pointer disabled:opacity-50 ${
                            isSavedBookmark
                              ? 'border-amber-700 bg-amber-700 text-white'
                              : 'border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-amber-800 dark:hover:text-amber-400 hover:border-amber-700/50'
                          }`}
                        >
                          {isThisBookLoading && loadingBookAction?.action === 'bookmark' ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Bookmark
                              className={`w-3.5 h-3.5 ${isSavedBookmark ? 'fill-current' : ''}`}
                            />
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => setSelectedBook(book)}
                        className="mt-1 text-left focus:outline-none group cursor-pointer"
                      >
                        <h2 className="font-display text-base font-semibold leading-snug text-stone-950 sepia:text-[#2E241A] dark:text-stone-50 line-clamp-2 group-hover:text-amber-800 dark:group-hover:text-amber-400 transition-colors">
                          {book.title}
                        </h2>
                      </button>

                      <p className="mt-1 text-xs text-stone-600 sepia:text-[#574838] dark:text-stone-400 truncate">
                        {book.author}
                      </p>

                      {savedMatch && (
                        <p className="mt-1.5 text-[11px] font-mono-num text-amber-800 dark:text-amber-400 truncate">
                          {isSavedBookmark ? 'Bookmarked' : 'In Library'}
                          {' · '}p.{savedMatch.lastPage || 1}/{savedMatch.numPages}
                          {hasAudioResume
                            ? ` · Audio p.${savedMatch.lastAudioPage ?? savedMatch.lastPage ?? 1}`
                            : ''}
                        </p>
                      )}

                      <div className="mt-auto pt-2.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-stone-500 dark:text-stone-400 font-mono-num">
                        <span>{book.language}</span>
                        {book.pageCount && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{book.pageCount}p</span>
                          </>
                        )}
                        {book.year && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{book.year}</span>
                          </>
                        )}
                        {downloadsLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{downloadsLabel} DL</span>
                          </>
                        )}
                        {book.rating && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-0.5 text-amber-800 dark:text-amber-400">
                              <Star className="w-3 h-3 fill-current" />
                              {book.rating.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* All-Facilities 4-in-1 Action Buttons (Guaranteed on Every Book Shown) */}
                  <div className="mt-4 pt-3.5 border-t border-stone-200/80 sepia:border-[#DFD4BC] dark:border-stone-800/80 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={() => onActionBook(book, 'read')}
                      title={
                        hasReadingResume
                          ? `Continue reading from Page ${savedMatch?.lastPage}`
                          : 'Open directly in BhashaBook Reader & save to Library'
                      }
                      className="h-8 px-2.5 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 bg-stone-900 text-stone-50 hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 dark:hover:bg-stone-200 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isThisBookLoading && loadingBookAction?.action === 'read' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {hasReadingResume ? `Continue p.${savedMatch?.lastPage}` : 'Read Online'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={() => onActionBook(book, 'translate')}
                      title={`Load & translate into ${targetLangOption.name}`}
                      className="h-8 px-2.5 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isThisBookLoading && loadingBookAction?.action === 'translate' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Languages className="w-3.5 h-3.5" />
                      )}
                      <span>Translate &amp; Read</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={() => onActionBook(book, 'listen')}
                      title={
                        hasAudioResume
                          ? `Resume audio from Page ${savedMatch?.lastAudioPage ?? savedMatch?.lastPage ?? 1}, Line ${(savedMatch?.lastSentenceIndex ?? 0) + 1}`
                          : 'Open & start synchronized audiobook narration'
                      }
                      className="h-8 px-2.5 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isThisBookLoading && loadingBookAction?.action === 'listen' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Headphones className="w-3.5 h-3.5" />
                      )}
                      <span>{hasAudioResume ? 'Resume Audio' : 'Listen Now'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={() => onActionBook(book, 'download')}
                      title="Download PDF to your device & keep a record in My Library"
                      className="h-8 px-2.5 rounded text-xs font-medium inline-flex items-center justify-center gap-1.5 border border-stone-300 sepia:border-[#D4C7AA] dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {isThisBookLoading && loadingBookAction?.action === 'download' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>Download PDF</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Pagination Controls */}
          <div className="pt-4 border-t border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 flex items-center justify-between">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Page</span>
            </button>

            <span className="text-xs font-mono-num text-stone-500 dark:text-stone-400">
              Results Page {page}
            </span>

            <button
              type="button"
              disabled={isLoading || books.length < 6}
              onClick={() => setPage((p) => p + 1)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-40 cursor-pointer"
            >
              <span>Next Page</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </>
      )}

      {/* Book Details Modal */}
      {selectedBook && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="book-detail-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-[1px]"
          onClick={() => setSelectedBook(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-lg border border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#FAF9F5] sepia:bg-[#F4ECD8] dark:bg-[#191816] shadow-2xl"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800">
              <p className="text-xs text-stone-500 dark:text-stone-400">
                {sourceDisplayName(selectedBook.source)} · {selectedBook.format} ·{' '}
                {selectedBook.language}
              </p>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                aria-label="Close book details"
                className="h-8 w-8 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-stone-950 dark:hover:text-stone-100 hover:bg-stone-200/60 dark:hover:bg-stone-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              <div className="flex flex-col sm:flex-row gap-6">
                <BookCoverFrame book={selectedBook} size="modal" />

                <div className="flex-1 min-w-0 space-y-3">
                  <div>
                    <h2
                      id="book-detail-title"
                      className="font-display text-2xl font-semibold leading-snug text-stone-950 dark:text-stone-50"
                    >
                      {selectedBook.title}
                    </h2>
                    <p className="mt-1 text-sm text-stone-600 dark:text-stone-400">
                      by {selectedBook.author}
                    </p>
                  </div>

                  {/* Accession Metadata Grid */}
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 pt-3 border-t border-stone-200 dark:border-stone-800 text-xs">
                    <div>
                      <dt className="text-stone-500 dark:text-stone-400">Published</dt>
                      <dd className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
                        {selectedBook.year ?? 'Classic / Public Domain'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-500 dark:text-stone-400">Length</dt>
                      <dd className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
                        {enrichedPages ?? selectedBook.pageCount
                          ? `${enrichedPages ?? selectedBook.pageCount} pages`
                          : 'Full e-book'}
                      </dd>
                    </div>
                    {selectedBook.downloads && (
                      <div>
                        <dt className="text-stone-500 dark:text-stone-400">Downloads</dt>
                        <dd className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
                          {selectedBook.downloads.toLocaleString()}
                        </dd>
                      </div>
                    )}
                    {selectedBook.isbn && (
                      <div>
                        <dt className="text-stone-500 dark:text-stone-400">ISBN</dt>
                        <dd className="font-mono-num font-medium text-stone-900 dark:text-stone-100">
                          {selectedBook.isbn}
                        </dd>
                      </div>
                    )}
                  </dl>

                  {selectedBook.subjects.length > 0 && (
                    <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                      <span className="font-medium text-stone-700 dark:text-stone-300">
                        Subjects:{' '}
                      </span>
                      {selectedBook.subjects.join(' · ')}
                    </p>
                  )}
                </div>
              </div>

              {/* Synopsis */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                  Overview
                </h3>
                {isEnrichingModal ? (
                  <p className="mt-2 text-xs text-stone-500 inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Loading archive synopsis…
                  </p>
                ) : (
                  <p className="mt-2 text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                    {enrichedDescription ||
                      selectedBook.description ||
                      'Free public-domain edition ready for side-by-side bilingual translation, interactive dictionary lookup, synchronized audiobook playback, and cover-preserved PDF export.'}
                  </p>
                )}
              </div>

              {/* Modal All-Facilities Actions */}
              {(() => {
                const modalSaved = findSavedBook(selectedBook);
                const modalBookmarked = Boolean(modalSaved?.isBookmarked);
                return (
                  <div className="pt-4 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={async () => {
                        const target = selectedBook;
                        setSelectedBook(null);
                        await onActionBook(target, 'read');
                      }}
                      className="h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 bg-stone-900 text-white hover:bg-stone-800 dark:bg-stone-100 dark:text-stone-950 cursor-pointer whitespace-nowrap"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        {modalSaved && (modalSaved.lastPage ?? 1) > 1
                          ? `Continue p.${modalSaved.lastPage}`
                          : 'Read Online'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={async () => {
                        const target = selectedBook;
                        setSelectedBook(null);
                        await onActionBook(target, 'translate');
                      }}
                      className="h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 bg-amber-700 hover:bg-amber-800 text-white cursor-pointer whitespace-nowrap"
                    >
                      <Languages className="w-3.5 h-3.5" />
                      <span>Translate to {targetLangOption.name}</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={async () => {
                        const target = selectedBook;
                        setSelectedBook(null);
                        await onActionBook(target, 'listen');
                      }}
                      className="h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                    >
                      <Headphones className="w-3.5 h-3.5" />
                      <span>
                        {modalSaved?.lastSentenceIndex !== undefined
                          ? 'Resume Audio'
                          : 'Listen Now'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={async () => {
                        const target = selectedBook;
                        setSelectedBook(null);
                        await onActionBook(target, 'download');
                      }}
                      className="h-9 px-4 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download PDF</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusyGlobal}
                      onClick={async () => {
                        const target = selectedBook;
                        await onActionBook(target, 'bookmark');
                      }}
                      className={`h-9 px-3.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 border transition-colors cursor-pointer whitespace-nowrap ${
                        modalBookmarked
                          ? 'border-amber-700 bg-amber-700 text-white'
                          : 'border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                      }`}
                    >
                      <Bookmark
                        className={`w-3.5 h-3.5 ${modalBookmarked ? 'fill-current' : ''}`}
                      />
                      <span>{modalBookmarked ? 'Bookmarked' : 'Bookmark'}</span>
                    </button>

                    {safeExternalUrl(selectedBook.readOnlineUrl) && (
                      <a
                        href={safeExternalUrl(selectedBook.readOnlineUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="ml-auto inline-flex items-center gap-1 text-xs text-stone-500 hover:text-amber-800 dark:text-stone-400 dark:hover:text-amber-400 hover:underline whitespace-nowrap"
                      >
                        <span>Source Record</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

export const DiscoverView = React.memo(DiscoverViewInner);
