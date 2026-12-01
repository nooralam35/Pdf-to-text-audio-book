export interface OfficialCoverResult {
  dataUrl: string;
  width?: number;
  height?: number;
  source?: string;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Could not encode cover image.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read cover image bytes.'));
    reader.readAsDataURL(blob);
  });
}

function measureImageDataUrl(dataUrl: string): Promise<{ width: number; height: number } | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      resolve(
        img.naturalWidth > 0 && img.naturalHeight > 0
          ? { width: img.naturalWidth, height: img.naturalHeight }
          : null
      );
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

const CLIENT_COVER_CACHE_MAX = 60;
const clientCoverCache = new Map<string, OfficialCoverResult | null>();
const inFlightCoverFetches = new Map<string, Promise<OfficialCoverResult | null>>();

function setClientCoverCache(key: string, value: OfficialCoverResult | null) {
  if (clientCoverCache.has(key)) {
    clientCoverCache.delete(key);
  } else if (clientCoverCache.size >= CLIENT_COVER_CACHE_MAX) {
    const oldest = clientCoverCache.keys().next().value;
    if (oldest !== undefined) clientCoverCache.delete(oldest);
  }
  clientCoverCache.set(key, value);
}

function isVerifiedBookCoverDimensions(width?: number, height?: number): boolean {
  if (!width || !height) return true; // Fallback when browser could not decode header early
  if (width < 220 || height < 300) return false;
  const aspect = height / width;
  // Genuine book jackets are portrait/near-portrait (reject ultra-wide banners or slivers)
  return aspect >= 1.02 && aspect <= 2.25;
}

/**
 * Fetches the official high-resolution original publisher cover via the server proxy
 * and converts the raw response bytes directly to a Data URL with zero re-encoding,
 * zero cropping, and zero watermarks or alterations.
 */
export async function fetchOfficialBookCover(params: {
  title: string;
  author?: string;
  isbn?: string;
  signal?: AbortSignal;
}): Promise<OfficialCoverResult | null> {
  const cleanTitle = (params.title || '').trim();
  const cleanAuthor = (params.author || '').trim();
  const cleanIsbn = (params.isbn || '').replace(/[^0-9Xx]/g, '').trim();

  if (cleanTitle.length < 2 && cleanIsbn.length < 10) {
    return null;
  }

  const cacheKey = `${cleanIsbn}|${cleanTitle.toLowerCase()}|${cleanAuthor.toLowerCase()}`;
  if (clientCoverCache.has(cacheKey)) {
    return clientCoverCache.get(cacheKey) ?? null;
  }

  const existingInFlight = inFlightCoverFetches.get(cacheKey);
  if (existingInFlight && !params.signal) {
    return existingInFlight;
  }

  const runFetch = async (): Promise<OfficialCoverResult | null> => {
    const query = new URLSearchParams();
    if (cleanTitle.length >= 2) query.set('title', cleanTitle.slice(0, 160));
    if (cleanAuthor && !/^(unknown|various|arxiv)/i.test(cleanAuthor)) {
      query.set('author', cleanAuthor.slice(0, 90));
    }
    if (cleanIsbn.length >= 10) {
      query.set('isbn', cleanIsbn.slice(0, 13));
    }

    const res = await fetch(`/api/books/resolve-cover?${query.toString()}`, {
      method: 'GET',
      signal: params.signal,
    });

    if (!res.ok) {
      setClientCoverCache(cacheKey, null);
      return null;
    }

    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    if (!contentType.startsWith('image/') || contentType.includes('svg') || contentType.includes('gif')) {
      setClientCoverCache(cacheKey, null);
      return null;
    }

    const blob = await res.blob();
    if (blob.size < 3000) {
      setClientCoverCache(cacheKey, null);
      return null;
    }

    const dataUrl = await blobToDataUrl(blob);
    const headerW = Number(res.headers.get('x-cover-width') || '0');
    const headerH = Number(res.headers.get('x-cover-height') || '0');
    const source = res.headers.get('x-cover-source') || undefined;

    let width = Number.isFinite(headerW) && headerW > 0 ? headerW : undefined;
    let height = Number.isFinite(headerH) && headerH > 0 ? headerH : undefined;
    if (!width || !height) {
      const measured = await measureImageDataUrl(dataUrl);
      if (measured) {
        width = measured.width;
        height = measured.height;
      }
    }

    if (!isVerifiedBookCoverDimensions(width, height)) {
      setClientCoverCache(cacheKey, null);
      return null;
    }

    const result: OfficialCoverResult = {
      dataUrl,
      width,
      height,
      source,
    };
    setClientCoverCache(cacheKey, result);
    return result;
  };

  const task = runFetch().finally(() => {
    if (inFlightCoverFetches.get(cacheKey) === task) {
      inFlightCoverFetches.delete(cacheKey);
    }
  });
  task.catch(() => {});
  if (!params.signal) {
    inFlightCoverFetches.set(cacheKey, task);
  }
  return task;
}

/**
 * Downloads the exact unmodified cover image (Page 1 extract or official publisher cover)
 * directly to the user's device without watermarks or alterations.
 */
export async function downloadCoverImageFile(
  coverSrc: string,
  bookTitle: string
): Promise<void> {
  if (!coverSrc) throw new Error('No cover image available to download.');

  const response = await fetch(coverSrc);
  if (!response.ok) {
    throw new Error('Could not load cover image bytes.');
  }
  const blob = await response.blob();
  const mime = (blob.type || '').toLowerCase();
  const ext = mime.includes('png') ? 'png' : mime.includes('webp') ? 'webp' : 'jpg';

  const safeSlug =
    (bookTitle || 'book')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64) || 'book';

  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = `${safeSlug}-cover.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  }
}
