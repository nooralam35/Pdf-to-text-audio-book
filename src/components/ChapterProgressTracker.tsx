import React, { useCallback, useMemo, useRef, useState } from 'react';
import { BookOpen, Calendar, CheckCircle2, Clock, Gauge, RotateCcw, User } from 'lucide-react';
import {
  applyScrollProgressToChapterEstimate,
  formatReadingDuration,
  type ChapterReadingEstimate,
  type ReadingSpeedSnapshot,
} from '../lib/readingSpeed';

interface ChapterProgressTrackerProps {
  estimate: ChapterReadingEstimate;
  readingSpeed: ReadingSpeedSnapshot;
  currentPageScrollProgress: number;
  bookAuthor?: string;
  bookPublicationDate?: string;
  onSelectPage: (pageNumber: number) => void;
  onResetReadingSpeed?: () => void;
}

const ChapterProgressTrackerInner: React.FC<ChapterProgressTrackerProps> = ({
  estimate,
  readingSpeed,
  currentPageScrollProgress,
  bookAuthor,
  bookPublicationDate,
  onSelectPage,
  onResetReadingSpeed,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    page: number;
    percent: number;
    leftPercent: number;
  } | null>(null);

  const liveEstimate = useMemo(
    () =>
      applyScrollProgressToChapterEstimate(
        estimate,
        currentPageScrollProgress,
        readingSpeed.averageWpm
      ),
    [estimate, currentPageScrollProgress, readingSpeed.averageWpm]
  );

  const isComplete = liveEstimate.progressPercent >= 100;

  // Show subtle page divider ticks along the progress track when chapter has 2..28 pages
  const pageDividerPositions = useMemo(() => {
    if (liveEstimate.totalPages < 2 || liveEstimate.totalPages > 28) return [];
    const ticks: number[] = [];
    for (let i = 1; i < liveEstimate.totalPages; i++) {
      ticks.push((i / liveEstimate.totalPages) * 100);
    }
    return ticks;
  }, [liveEstimate.totalPages]);

  const computePageFromClientX = useCallback(
    (clientX: number) => {
      const el = trackRef.current;
      if (!el) return null;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return null;
      const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
      const pageOffset = Math.min(
        liveEstimate.totalPages - 1,
        Math.floor(ratio * liveEstimate.totalPages)
      );
      const targetPage = liveEstimate.startPage + pageOffset;
      return {
        page: targetPage,
        percent: Math.round(ratio * 100),
        leftPercent: ratio * 100,
      };
    },
    [liveEstimate.startPage, liveEstimate.totalPages]
  );

  const handleTrackMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const info = computePageFromClientX(e.clientX);
      if (info) setHoverInfo(info);
    },
    [computePageFromClientX]
  );

  const handleTrackMouseLeave = useCallback(() => {
    setHoverInfo(null);
  }, []);

  const handleTrackClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const info = computePageFromClientX(e.clientX);
      if (info && info.page !== liveEstimate.currentPage) {
        onSelectPage(info.page);
      }
    },
    [computePageFromClientX, liveEstimate.currentPage, onSelectPage]
  );

  const handleTrackKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>) => {
      if (e.key === 'ArrowRight' && liveEstimate.currentPage < liveEstimate.endPage) {
        e.preventDefault();
        onSelectPage(liveEstimate.currentPage + 1);
      } else if (e.key === 'ArrowLeft' && liveEstimate.currentPage > liveEstimate.startPage) {
        e.preventDefault();
        onSelectPage(liveEstimate.currentPage - 1);
      } else if (e.key === 'Home' && liveEstimate.currentPage !== liveEstimate.startPage) {
        e.preventDefault();
        onSelectPage(liveEstimate.startPage);
      } else if (e.key === 'End' && liveEstimate.currentPage !== liveEstimate.endPage) {
        e.preventDefault();
        onSelectPage(liveEstimate.endPage);
      }
    },
    [liveEstimate.currentPage, liveEstimate.endPage, liveEstimate.startPage, onSelectPage]
  );

  const remainingTimeText = isComplete
    ? 'Chapter complete'
    : `~${formatReadingDuration(liveEstimate.remainingMinutes)} left`;

  const paceTooltip = readingSpeed.isMeasured
    ? `Personal average reading speed from your last ${readingSpeed.sampleCount} timed ${
        readingSpeed.sampleCount === 1 ? 'page turn' : 'page turns'
      }${readingSpeed.lastPageWpm ? ` (last page: ${readingSpeed.lastPageWpm} WPM)` : ''}`
    : 'Default reading speed estimate (200 WPM) — automatically calibrates as you read and turn pages';

  const remainingTooltip = isComplete
    ? `Reached the end of "${liveEstimate.chapterTitle}" (${liveEstimate.totalPages} ${
        liveEstimate.totalPages === 1 ? 'page' : 'pages'
      })`
    : `Estimated time remaining in "${liveEstimate.chapterTitle}": ~${liveEstimate.remainingWords.toLocaleString()} words left across ${
        liveEstimate.remainingPages
      } of ${liveEstimate.totalPages} pages at ${readingSpeed.averageWpm} WPM`;

  return (
    <div
      dir="ltr"
      className="no-print w-full border-b border-stone-200 sepia:border-[#DFD4BC] dark:border-stone-800 bg-[#FAF9F5]/95 sepia:bg-[#F3EBD6]/95 dark:bg-[#131210]/95 shrink-0"
    >
      <div className="max-w-[1680px] mx-auto px-3 sm:px-5 py-1.5 flex flex-col gap-1.5">
        {/* Metrics Row */}
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-[11px] sm:text-xs">
          {/* Left: Current Chapter & Page Position */}
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <BookOpen className="w-3.5 h-3.5 text-amber-700 dark:text-amber-500 shrink-0" />
            <span
              className="font-medium text-stone-800 sepia:text-[#33271B] dark:text-stone-200 truncate"
              title={`${liveEstimate.chapterTitle} (p.${liveEstimate.startPage}–${liveEstimate.endPage})`}
            >
              {liveEstimate.isWholeBookFallback
                ? liveEstimate.chapterTitle
                : liveEstimate.chapterTitle}
            </span>
            <span className="text-stone-400 dark:text-stone-600 select-none shrink-0">·</span>
            <span
              className="font-mono-num text-[11px] text-stone-500 sepia:text-[#6B5A48] dark:text-stone-400 whitespace-nowrap shrink-0"
              title={`Book page ${liveEstimate.currentPage} (chapter spans p.${liveEstimate.startPage}–${liveEstimate.endPage})`}
            >
              {liveEstimate.currentPageInChapter}/{liveEstimate.totalPages}{' '}
              <span className="hidden sm:inline">
                {liveEstimate.totalPages === 1 ? 'page' : 'pages'}
              </span>
              <span className="sm:hidden">p</span>
            </span>

            {(bookAuthor || bookPublicationDate) && (
              <div className="hidden md:flex items-center gap-1.5 min-w-0 text-[11px] text-stone-500 sepia:text-[#6B5A48] dark:text-stone-400">
                <span className="text-stone-300 dark:text-stone-700 select-none">·</span>
                {bookAuthor && (
                  <span
                    className="inline-flex items-center gap-1 min-w-0 max-w-[180px]"
                    title={`Author: ${bookAuthor}`}
                  >
                    <User className="w-3 h-3 text-stone-400 dark:text-stone-500 shrink-0" />
                    <span className="truncate">{bookAuthor}</span>
                  </span>
                )}
                {bookAuthor && bookPublicationDate && (
                  <span className="text-stone-300 dark:text-stone-700 select-none">·</span>
                )}
                {bookPublicationDate && (
                  <span
                    className="inline-flex items-center gap-1 font-mono-num whitespace-nowrap shrink-0"
                    title={`Published: ${bookPublicationDate}`}
                  >
                    <Calendar className="w-3 h-3 text-stone-400 dark:text-stone-500 shrink-0" />
                    <span>{bookPublicationDate}</span>
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right: % Read, Estimated Remaining Time, and Average Reading Speed */}
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-0.5 shrink-0">
            {/* Chapter Percentage Read */}
            <span
              className={`inline-flex items-center gap-1 font-mono-num font-semibold whitespace-nowrap ${
                isComplete
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-800 sepia:text-amber-900 dark:text-amber-400'
              }`}
              title={`${liveEstimate.progressPercent}% of "${liveEstimate.chapterTitle}" read (~${liveEstimate.readWords.toLocaleString()} of ${liveEstimate.totalWords.toLocaleString()} words)`}
            >
              {isComplete && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
              <span>{liveEstimate.progressPercent}%</span>
              <span className="font-sans font-medium text-[11px] text-stone-500 sepia:text-[#6B5A48] dark:text-stone-400">
                read
              </span>
            </span>

            <span className="text-stone-300 dark:text-stone-700 select-none">·</span>

            {/* Estimated Remaining Time */}
            <span
              className="inline-flex items-center gap-1 whitespace-nowrap text-stone-700 sepia:text-[#443527] dark:text-stone-200"
              title={remainingTooltip}
            >
              <Clock className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 shrink-0" />
              <span className="font-mono-num font-medium">{remainingTimeText}</span>
            </span>

            <span className="hidden sm:inline text-stone-300 dark:text-stone-700 select-none">
              ·
            </span>

            {/* User Average Reading Speed */}
            <span
              className="hidden sm:inline-flex items-center gap-1 text-[11px] text-stone-600 sepia:text-[#5B4B3A] dark:text-stone-400 whitespace-nowrap"
              title={paceTooltip}
            >
              <Gauge className="w-3.5 h-3.5 text-amber-700/80 dark:text-amber-500/80 shrink-0" />
              <span className="font-mono-num font-medium text-stone-700 sepia:text-[#3B2F23] dark:text-stone-300">
                {readingSpeed.isMeasured ? '' : '~'}
                {readingSpeed.averageWpm} WPM
              </span>
              <span className="hidden md:inline text-stone-400 dark:text-stone-500">
                {readingSpeed.isMeasured
                  ? `(${readingSpeed.sampleCount}p avg)`
                  : '(est.)'}
              </span>
            </span>

            {readingSpeed.isMeasured && onResetReadingSpeed && (
              <button
                type="button"
                onClick={onResetReadingSpeed}
                title="Reset personal reading speed average"
                aria-label="Reset reading speed average"
                className="inline-flex items-center gap-1 text-[11px] text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span className="hidden lg:inline">Reset pace</span>
              </button>
            )}
          </div>
        </div>

        {/* Visual Interactive Progress Bar */}
        <div
          ref={trackRef}
          role="progressbar"
          tabIndex={0}
          aria-label={`Chapter reading progress: ${liveEstimate.chapterTitle}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={liveEstimate.progressPercent}
          aria-valuetext={`${liveEstimate.progressPercent}% read, ${remainingTimeText}`}
          onClick={handleTrackClick}
          onMouseMove={handleTrackMouseMove}
          onMouseLeave={handleTrackMouseLeave}
          onKeyDown={handleTrackKeyDown}
          title={
            hoverInfo
              ? `Click to jump to page ${hoverInfo.page} (${hoverInfo.percent}% of chapter)`
              : `${liveEstimate.progressPercent}% of chapter read — click bar to jump within chapter`
          }
          className="group relative w-full h-2 rounded-full bg-stone-200/90 sepia:bg-[#E2D6BA] dark:bg-stone-800 overflow-visible cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600/60"
        >
          {/* Filled Progress Track */}
          <div
            className={`h-full rounded-full transition-[width] duration-200 ease-out ${
              isComplete
                ? 'bg-emerald-600 dark:bg-emerald-500'
                : 'bg-gradient-to-r from-amber-700 via-amber-600 to-amber-500 dark:from-amber-600 dark:to-amber-400'
            }`}
            style={{ width: `${liveEstimate.progressPercent}%` }}
          />

          {/* Subtle Page Divider Ticks */}
          {pageDividerPositions.map((pos) => (
            <span
              key={pos}
              aria-hidden="true"
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/60 sepia:bg-[#FAF4E4]/65 dark:bg-black/40"
              style={{ left: `${pos}%` }}
            />
          ))}

          {/* Active Reading Position Marker */}
          {liveEstimate.progressPercent > 0 && liveEstimate.progressPercent < 100 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-amber-700 dark:bg-amber-400 ring-2 ring-[#FAF9F5] sepia:ring-[#F3EBD6] dark:ring-[#131210] shadow-xs transition-[left] duration-200 ease-out group-hover:scale-125"
              style={{ left: `${liveEstimate.progressPercent}%` }}
            />
          )}

          {/* Hover Scrub Preview Indicator */}
          {hoverInfo && liveEstimate.totalPages > 1 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-0.5 -bottom-0.5 w-0.5 bg-stone-700/70 dark:bg-stone-200/70 rounded-full"
              style={{ left: `${hoverInfo.leftPercent}%` }}
            />
          )}
        </div>
      </div>
    </div>
  );
};

export const ChapterProgressTracker = React.memo(ChapterProgressTrackerInner);
