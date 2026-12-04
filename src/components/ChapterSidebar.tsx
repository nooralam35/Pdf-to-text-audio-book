import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  BookMarked,
  Check,
  Clock,
  FileText,
  Gauge,
  Languages,
  Loader2,
  Pause,
  Play,
  Search,
  Volume2,
  X,
} from 'lucide-react';
import {
  DEFAULT_BASELINE_WPM,
  DEFAULT_WORDS_PER_PAGE,
  formatReadingDuration,
  type ChapterReadingEstimate,
  type ReadingSpeedSnapshot,
} from '../lib/readingSpeed';
import type { ChapterItem } from '../types';

const INITIAL_VISIBLE_CHAPTERS = 24;
const CHAPTER_LOAD_STEP = 32;
const EMPTY_BOOKMARKS: number[] = [];
const EMPTY_WORD_COUNTS: Record<number, number> = {};

interface ChapterSidebarProps {
  bookTitle: string;
  numPages: number;
  chapters: ChapterItem[];
  currentPage: number;
  translatedPageNumbers: Set<number>;
  bookmarks?: number[];
  isSpeaking: boolean;
  isPreparingAudio?: boolean;
  onSelectPage: (page: number) => void;
  onPlayChapterAudio: (chapter: ChapterItem) => void;
  onTranslateChapter: (chapter: ChapterItem) => void;
  onSummarizeChapter?: (chapter: ChapterItem) => void;
  summarizingChapterId?: string | null;
  isBatchTranslating: boolean;
  onCloseMobile?: () => void;
  readingSpeed?: ReadingSpeedSnapshot;
  chapterReadingEstimate?: ChapterReadingEstimate | null;
  pageWordCounts?: Record<number, number>;
  fallbackWordsPerPage?: number;
}

/** Binary-search lower bound for sorted ascending integer array */
function lowerBound(arr: number[], target: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (arr[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Count values in sorted ascending array within inclusive [start, end] in O(log N) */
function countInSortedRange(sorted: number[], start: number, end: number): number {
  if (sorted.length === 0 || end < start) return 0;
  const left = lowerBound(sorted, start);
  const right = lowerBound(sorted, end + 1);
  return Math.max(0, right - left);
}

interface WordDeltaPrefix {
  pages: number[];
  prefixDelta: number[];
}

function buildWordDeltaPrefix(
  pageWordCounts: Record<number, number>,
  safeFallback: number
): WordDeltaPrefix {
  const entries: Array<[number, number]> = [];
  for (const key of Object.keys(pageWordCounts)) {
    const p = Number(key);
    const count = pageWordCounts[p];
    if (Number.isFinite(p) && typeof count === 'number' && Number.isFinite(count) && count > 0) {
      entries.push([p, count - safeFallback]);
    }
  }
  if (entries.length === 0) {
    return { pages: [], prefixDelta: [0] };
  }
  entries.sort((a, b) => a[0] - b[0]);
  const pages = new Array<number>(entries.length);
  const prefixDelta = new Array<number>(entries.length + 1);
  prefixDelta[0] = 0;
  for (let i = 0; i < entries.length; i++) {
    pages[i] = entries[i][0];
    prefixDelta[i + 1] = prefixDelta[i] + entries[i][1];
  }
  return { pages, prefixDelta };
}

function computeChapterTotalMinutesFast(
  startPage: number,
  endPage: number,
  safeFallback: number,
  safeWpm: number,
  prefix: WordDeltaPrefix
): number {
  const start = Math.max(1, startPage);
  const end = Math.max(start, endPage);
  const pageCount = end - start + 1;
  let totalWords = pageCount * safeFallback;
  if (prefix.pages.length > 0) {
    const left = lowerBound(prefix.pages, start);
    const right = lowerBound(prefix.pages, end + 1);
    if (right > left) {
      totalWords += prefix.prefixDelta[right] - prefix.prefixDelta[left];
    }
  }
  return Math.max(0, totalWords) / safeWpm;
}

interface ChapterRowProps {
  chapter: ChapterItem;
  isActive: boolean;
  isThisChapterPlaying: boolean;
  isThisChapterPreparing: boolean;
  isSummarizingThis: boolean;
  hasAnySummarizing: boolean;
  isBatchTranslating: boolean;
  doneCount: number;
  pageCount: number;
  durationMinutes: number;
  effectiveWpm: number;
  showSummarize: boolean;
  onSelectChapter: (startPage: number) => void;
  onPlayChapterAudio: (chapter: ChapterItem) => void;
  onTranslateChapter: (chapter: ChapterItem) => void;
  onSummarizeChapter?: (chapter: ChapterItem) => void;
}

const ROW_CONTENT_VISIBILITY_STYLE: React.CSSProperties = {
  contentVisibility: 'auto',
  containIntrinsicSize: 'auto 62px',
};

const ChapterRow: React.FC<ChapterRowProps> = React.memo(
  ({
    chapter,
    isActive,
    isThisChapterPlaying,
    isThisChapterPreparing,
    isSummarizingThis,
    hasAnySummarizing,
    isBatchTranslating,
    doneCount,
    pageCount,
    durationMinutes,
    effectiveWpm,
    showSummarize,
    onSelectChapter,
    onPlayChapterAudio,
    onTranslateChapter,
    onSummarizeChapter,
  }) => {
    const isComplete = doneCount >= pageCount;
    const formattedDuration = formatReadingDuration(durationMinutes);

    return (
      <div
        style={ROW_CONTENT_VISIBILITY_STYLE}
        className={`group px-3.5 py-2.5 transition-colors ${
          isActive
            ? 'bg-white dark:bg-[#22201D]'
            : 'hover:bg-stone-200/40 dark:hover:bg-stone-800/40'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => onSelectChapter(chapter.startPage)}
            className="flex-1 text-left min-w-0 cursor-pointer"
          >
            <div className="flex items-baseline gap-2">
              <span className="font-mono-num text-[11px] text-stone-400 dark:text-stone-500 shrink-0 w-5">
                {chapter.index === 0 ? '—' : String(chapter.index).padStart(2, '0')}
              </span>
              <span
                className={`text-[13px] leading-snug ${
                  isActive
                    ? 'font-semibold text-amber-800 dark:text-amber-400'
                    : 'font-medium text-stone-800 dark:text-stone-200'
                }`}
              >
                {chapter.title}
              </span>
            </div>
            <div className="mt-1 pl-7 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500 dark:text-stone-400 font-mono-num">
              <span>
                p.{chapter.startPage}
                {chapter.endPage > chapter.startPage ? `–${chapter.endPage}` : ''}
              </span>
              <span>·</span>
              <span className={isComplete ? 'text-emerald-700 dark:text-emerald-400' : ''}>
                {isComplete ? (
                  <span className="inline-flex items-center gap-0.5">
                    <Check className="w-3 h-3" /> {doneCount}/{pageCount}
                  </span>
                ) : (
                  `${doneCount}/${pageCount} done`
                )}
              </span>
              <span>·</span>
              <span
                className={
                  isActive
                    ? 'inline-flex items-center gap-0.5 text-amber-800 dark:text-amber-400 font-medium'
                    : 'inline-flex items-center gap-0.5 text-stone-500 dark:text-stone-400'
                }
                title={
                  isActive
                    ? `~${formattedDuration} remaining in this chapter at ${effectiveWpm} WPM`
                    : `Estimated ~${formattedDuration} to read this chapter at ${effectiveWpm} WPM`
                }
              >
                <Clock className="w-2.5 h-2.5 shrink-0" />
                {isActive ? `~${formattedDuration} left` : `~${formattedDuration}`}
              </span>
              {isThisChapterPlaying && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 font-sans font-medium text-amber-700 dark:text-amber-400">
                    <Volume2 className="w-3 h-3 animate-pulse" />
                    Playing
                  </span>
                </>
              )}
            </div>
          </button>

          {/* Chapter Action Buttons: Audio Player + Summary + Fast Translate */}
          <div className="flex items-center gap-1 shrink-0 pt-0.5">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPlayChapterAudio(chapter);
              }}
              aria-label={
                isThisChapterPlaying
                  ? `Pause audio for ${chapter.title}`
                  : `Play audio for ${chapter.title}`
              }
              title={
                isThisChapterPlaying
                  ? `Pause "${chapter.title}" audio`
                  : `Listen to "${chapter.title}" audio`
              }
              className={`h-7 w-7 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${
                isThisChapterPlaying
                  ? 'border-amber-700 bg-amber-700 text-white hover:bg-amber-800'
                  : isThisChapterPreparing
                  ? 'border-amber-600/50 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-400'
                  : 'border-stone-300/80 dark:border-stone-700 bg-white dark:bg-[#1F1E1B] text-stone-700 dark:text-stone-200 hover:border-amber-700 hover:text-amber-800 dark:hover:border-amber-500 dark:hover:text-amber-400'
              }`}
            >
              {isThisChapterPreparing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : isThisChapterPlaying ? (
                <Pause className="w-3.5 h-3.5" />
              ) : (
                <Play className="w-3.5 h-3.5 translate-x-[0.5px]" />
              )}
            </button>

            {showSummarize && onSummarizeChapter && (
              <button
                type="button"
                disabled={hasAnySummarizing}
                onClick={(e) => {
                  e.stopPropagation();
                  onSummarizeChapter(chapter);
                }}
                aria-label={`Summarize ${chapter.title}`}
                title={`Key Takeaways & Summary for "${chapter.title}"`}
                className="h-7 w-7 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-amber-800 dark:text-stone-400 dark:hover:text-amber-400 hover:bg-stone-200/70 dark:hover:bg-stone-700/60 transition-colors disabled:opacity-35 cursor-pointer"
              >
                {isSummarizingThis ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700" />
                ) : (
                  <FileText className="w-3.5 h-3.5" />
                )}
              </button>
            )}

            <button
              type="button"
              disabled={isBatchTranslating}
              onClick={(e) => {
                e.stopPropagation();
                onTranslateChapter(chapter);
              }}
              aria-label={`Translate ${chapter.title}`}
              title={`Fast-translate all ${pageCount} pages of "${chapter.title}"`}
              className="h-7 w-7 inline-flex items-center justify-center rounded-md text-stone-500 hover:text-amber-800 dark:text-stone-400 dark:hover:text-amber-400 hover:bg-stone-200/70 dark:hover:bg-stone-700/60 transition-colors disabled:opacity-30 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }
);

const ChapterSidebarInner: React.FC<ChapterSidebarProps> = ({
  bookTitle,
  numPages,
  chapters,
  currentPage,
  translatedPageNumbers,
  bookmarks = EMPTY_BOOKMARKS,
  isSpeaking,
  isPreparingAudio = false,
  onSelectPage,
  onPlayChapterAudio,
  onTranslateChapter,
  onSummarizeChapter,
  summarizingChapterId = null,
  isBatchTranslating,
  onCloseMobile,
  readingSpeed,
  chapterReadingEstimate = null,
  pageWordCounts = EMPTY_WORD_COUNTS,
  fallbackWordsPerPage = DEFAULT_WORDS_PER_PAGE,
}) => {
  const [query, setQuery] = useState('');
  const [sidebarView, setSidebarView] = useState<'chapters' | 'bookmarks'>('chapters');
  const [visibleLimit, setVisibleLimit] = useState<number>(INITIAL_VISIBLE_CHAPTERS);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const safeBookmarks = useMemo(
    () =>
      Array.isArray(bookmarks)
        ? bookmarks.filter((n) => typeof n === 'number' && Number.isFinite(n))
        : EMPTY_BOOKMARKS,
    [bookmarks]
  );

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (ch) =>
        ch.title.toLowerCase().includes(q) ||
        String(ch.index).includes(q) ||
        String(ch.startPage).includes(q)
    );
  }, [chapters, query]);

  // Reset progressive render window when book or filter changes
  useEffect(() => {
    setVisibleLimit(INITIAL_VISIBLE_CHAPTERS);
  }, [chapters, query]);

  // Pre-sort translated pages once so per-chapter done counts are O(log K)
  const sortedTranslatedPages = useMemo(() => {
    if (translatedPageNumbers.size === 0) return [];
    const arr = Array.from(translatedPageNumbers);
    arr.sort((a, b) => a - b);
    return arr;
  }, [translatedPageNumbers]);

  const effectiveWpm = Math.max(
    60,
    readingSpeed?.averageWpm ?? DEFAULT_BASELINE_WPM
  );
  const safeFallbackWords = Math.max(
    80,
    Math.round(fallbackWordsPerPage || DEFAULT_WORDS_PER_PAGE)
  );

  // Prefix sum over known word count deltas so every chapter's read time is O(log M)
  const wordDeltaPrefix = useMemo(
    () => buildWordDeltaPrefix(pageWordCounts, safeFallbackWords),
    [pageWordCounts, safeFallbackWords]
  );

  // Ensure the active chapter is always included if user jumped deeper in a long TOC
  const activeChapterIdx = useMemo(() => {
    for (let i = 0; i < filteredChapters.length; i++) {
      const ch = filteredChapters[i];
      if (currentPage >= ch.startPage && currentPage <= ch.endPage) return i;
    }
    return -1;
  }, [filteredChapters, currentPage]);

  const effectiveLimit = useMemo(() => {
    if (activeChapterIdx >= visibleLimit) {
      return Math.min(filteredChapters.length, activeChapterIdx + 12);
    }
    return Math.min(filteredChapters.length, visibleLimit);
  }, [activeChapterIdx, visibleLimit, filteredChapters.length]);

  const visibleChapters = useMemo(
    () => filteredChapters.slice(0, effectiveLimit),
    [filteredChapters, effectiveLimit]
  );

  const hasMoreChapters = effectiveLimit < filteredChapters.length;

  const handleListScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el || sidebarView !== 'chapters') return;
    if (el.scrollTop + el.clientHeight >= el.scrollHeight - 260) {
      setVisibleLimit((prev) =>
        prev < filteredChapters.length
          ? Math.min(filteredChapters.length, prev + CHAPTER_LOAD_STEP)
          : prev
      );
    }
  }, [sidebarView, filteredChapters.length]);

  const handleSelectChapter = useCallback(
    (startPage: number) => {
      onSelectPage(startPage);
      onCloseMobile?.();
    },
    [onSelectPage, onCloseMobile]
  );

  const totalTranslated = translatedPageNumbers.size;
  const hasAnySummarizing = Boolean(summarizingChapterId);
  const showSummarize = Boolean(onSummarizeChapter);

  return (
    <aside className="flex flex-col h-full bg-[#F5F3EE] sepia:bg-[#ECE2CA] dark:bg-[#141312] border-r border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800">
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-medium text-stone-500 dark:text-stone-400">
              <BookMarked className="w-3.5 h-3.5 text-amber-700 dark:text-amber-500 shrink-0" />
              <span className="uppercase tracking-wider">Contents</span>
            </div>
            <h2
              className="mt-1 font-display text-sm font-semibold text-stone-900 dark:text-stone-100 truncate"
              title={bookTitle}
            >
              {bookTitle}
            </h2>
            <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 font-mono-num">
              {chapters.length} sections · {totalTranslated}/{numPages} translated
            </p>
            {readingSpeed && (
              <div
                className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-600 sepia:text-[#5B4B3A] dark:text-stone-400"
                title={
                  readingSpeed.isMeasured
                    ? `Measured from ${readingSpeed.sampleCount} recent page turns`
                    : 'Estimated baseline pace — updates automatically as you turn pages'
                }
              >
                <span className="inline-flex items-center gap-1 font-mono-num font-medium text-stone-700 dark:text-stone-200">
                  <Gauge className="w-3 h-3 text-amber-700 dark:text-amber-500 shrink-0" />
                  {readingSpeed.isMeasured ? '' : '~'}
                  {readingSpeed.averageWpm} WPM
                </span>
                {chapterReadingEstimate && (
                  <>
                    <span className="text-stone-300 dark:text-stone-600">·</span>
                    <span className="inline-flex items-center gap-1 font-mono-num text-amber-800 dark:text-amber-400 font-medium">
                      <Clock className="w-3 h-3 shrink-0" />
                      ~{formatReadingDuration(chapterReadingEstimate.remainingMinutes)} left
                    </span>
                  </>
                )}
              </div>
            )}
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close chapters"
              className="p-2 -mr-1 text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Chapters vs Bookmarks Toggle */}
        <div className="mt-3 grid grid-cols-2 rounded-md border border-stone-200 sepia:border-[#D4C7AA] dark:border-stone-700 bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setSidebarView('chapters')}
            className={`h-7 rounded transition-colors cursor-pointer ${
              sidebarView === 'chapters'
                ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            Chapters ({chapters.length})
          </button>
          <button
            type="button"
            onClick={() => setSidebarView('bookmarks')}
            className={`h-7 rounded inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
              sidebarView === 'bookmarks'
                ? 'bg-stone-900 text-stone-50 dark:bg-stone-100 dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            <Bookmark className="w-3 h-3" />
            <span>Bookmarks ({safeBookmarks.length})</span>
          </button>
        </div>

        {/* Search chapters */}
        {sidebarView === 'chapters' && (
          <div className="mt-2.5 relative">
            <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter chapters…"
              className="w-full h-8 pl-8 pr-2.5 text-xs rounded-md bg-white sepia:bg-[#FBF6E9] dark:bg-[#1F1E1B] border border-stone-200 dark:border-stone-700 text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-amber-700 dark:focus:border-amber-500"
            />
          </div>
        )}
      </div>

      {/* Chapter List or Bookmarks List */}
      <div
        ref={scrollContainerRef}
        onScroll={handleListScroll}
        className="flex-1 overflow-y-auto divide-y divide-stone-200/70 sepia:divide-[#DFD4BC] dark:divide-stone-800/70"
      >
        {sidebarView === 'bookmarks' ? (
          safeBookmarks.length === 0 ? (
            <div className="px-4 py-10 text-xs text-stone-500 dark:text-stone-400 text-center space-y-1.5">
              <Bookmark className="w-5 h-5 mx-auto text-stone-400" />
              <p className="font-medium text-stone-700 dark:text-stone-300">No bookmarked pages yet</p>
              <p>Click the Bookmark button in the Reader bar to save any page for quick revision.</p>
            </div>
          ) : (
            safeBookmarks.map((pg) => {
              const ch = chapters.find((c) => pg >= c.startPage && pg <= c.endPage);
              const isCurr = pg === currentPage;
              return (
                <button
                  key={pg}
                  type="button"
                  onClick={() => handleSelectChapter(pg)}
                  className={`w-full px-4 py-3 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isCurr
                      ? 'bg-white sepia:bg-[#FBF6E9] dark:bg-[#22201D]'
                      : 'hover:bg-stone-200/40 dark:hover:bg-stone-800/40'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-medium font-mono-num ${
                        isCurr ? 'text-amber-800 dark:text-amber-400' : 'text-stone-900 dark:text-stone-100'
                      }`}
                    >
                      Page {pg}
                    </p>
                    {ch && (
                      <p className="mt-0.5 text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {ch.title}
                      </p>
                    )}
                  </div>
                  <Bookmark className="w-3.5 h-3.5 text-amber-700 dark:text-amber-500 fill-current shrink-0" />
                </button>
              );
            })
          )
        ) : filteredChapters.length === 0 ? (
          <div className="px-4 py-8 text-xs text-stone-500 dark:text-stone-400 text-center">
            No matching chapters found.
          </div>
        ) : (
          <>
            {visibleChapters.map((ch) => {
              const isActive = currentPage >= ch.startPage && currentPage <= ch.endPage;
              const pageCount = Math.max(1, ch.endPage - ch.startPage + 1);
              const doneCount = countInSortedRange(
                sortedTranslatedPages,
                ch.startPage,
                ch.endPage
              );
              const durationMinutes =
                isActive &&
                chapterReadingEstimate &&
                chapterReadingEstimate.chapterId === ch.id
                  ? chapterReadingEstimate.remainingMinutes
                  : computeChapterTotalMinutesFast(
                      ch.startPage,
                      ch.endPage,
                      safeFallbackWords,
                      effectiveWpm,
                      wordDeltaPrefix
                    );

              return (
                <ChapterRow
                  key={ch.id}
                  chapter={ch}
                  isActive={isActive}
                  isThisChapterPlaying={isActive && isSpeaking}
                  isThisChapterPreparing={isActive && isPreparingAudio && !isSpeaking}
                  isSummarizingThis={summarizingChapterId === ch.id}
                  hasAnySummarizing={hasAnySummarizing}
                  isBatchTranslating={isBatchTranslating}
                  doneCount={doneCount}
                  pageCount={pageCount}
                  durationMinutes={durationMinutes}
                  effectiveWpm={effectiveWpm}
                  showSummarize={showSummarize}
                  onSelectChapter={handleSelectChapter}
                  onPlayChapterAudio={onPlayChapterAudio}
                  onTranslateChapter={onTranslateChapter}
                  onSummarizeChapter={onSummarizeChapter}
                />
              );
            })}
            {hasMoreChapters && (
              <div className="p-3 text-center">
                <button
                  type="button"
                  onClick={() =>
                    setVisibleLimit((prev) =>
                      Math.min(filteredChapters.length, prev + CHAPTER_LOAD_STEP)
                    )
                  }
                  className="h-8 px-3 rounded-md border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#1F1E1B] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-amber-700 cursor-pointer"
                >
                  Show more sections ({filteredChapters.length - effectiveLimit} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export const ChapterSidebar = React.memo(ChapterSidebarInner);
