import type { OnlineBookResult } from '@/src/types/book';
import {
  extractYear,
  formatLanguageCode,
  normalizeBookMatchKey,
  stripHtml,
} from '@/src/utils/format';
import { normalizeGenres } from '@/src/utils/genres';

interface GoogleBooksVolume {
  id: string;
  volumeInfo?: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    pageCount?: number;
    categories?: string[];
    language?: string;
    industryIdentifiers?: Array<{ type?: string; identifier?: string }>;
    imageLinks?: {
      extraLarge?: string;
      large?: string;
      medium?: string;
      small?: string;
      thumbnail?: string;
      smallThumbnail?: string;
    };
  };
}

interface GoogleBooksResponse {
  items?: GoogleBooksVolume[];
}

interface OpenLibraryDoc {
  key?: string;
  title?: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  cover_i?: number;
  subject?: string[];
  publisher?: string[];
  language?: string[];
  isbn?: string[];
}

interface OpenLibraryResponse {
  docs?: OpenLibraryDoc[];
}

function normalizeGoogleCoverUrl(imageLinks?: NonNullable<GoogleBooksVolume['volumeInfo']>['imageLinks']): string | null {
  if (!imageLinks) return null;
  const raw =
    imageLinks.large ||
    imageLinks.medium ||
    imageLinks.thumbnail ||
    imageLinks.small ||
    imageLinks.smallThumbnail;
  if (!raw) return null;
  return raw
    .replace(/^http:\/\//i, 'https://')
    .replace(/&edge=curl/gi, '')
    .replace(/zoom=1/gi, 'zoom=2');
}

function mapGoogleVolume(vol: GoogleBooksVolume): OnlineBookResult | null {
  const info = vol.volumeInfo;
  if (!info?.title) return null;

  const { genres, format } = normalizeGenres(info.categories);
  const isbn13 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_13')?.identifier;
  const isbn10 = info.industryIdentifiers?.find((i) => i.type === 'ISBN_10')?.identifier;

  return {
    source: 'google_books',
    externalId: `gb:${vol.id}`,
    googleBooksId: vol.id,
    openLibraryKey: null,
    isbn: isbn13 || isbn10 || null,
    title: info.title.trim(),
    authors: info.authors?.filter(Boolean) ?? [],
    coverUrl: normalizeGoogleCoverUrl(info.imageLinks),
    publishedYear: extractYear(info.publishedDate),
    publishedDate: info.publishedDate ?? null,
    publisher: info.publisher ?? null,
    language: formatLanguageCode(info.language),
    totalPages: typeof info.pageCount === 'number' && info.pageCount > 0 ? info.pageCount : 0,
    genres,
    format,
    synopsis: stripHtml(info.description),
  };
}

function mapOpenLibraryDoc(doc: OpenLibraryDoc): OnlineBookResult | null {
  if (!doc.title || !doc.key) return null;
  const { genres, format } = normalizeGenres(doc.subject?.slice(0, 12));
  const coverUrl = doc.cover_i
    ? `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`
    : null;

  return {
    source: 'open_library',
    externalId: `ol:${doc.key}`,
    googleBooksId: null,
    openLibraryKey: doc.key,
    isbn: doc.isbn?.[0] ?? null,
    title: doc.title.trim(),
    authors: doc.author_name?.slice(0, 3) ?? [],
    coverUrl,
    publishedYear: doc.first_publish_year ?? null,
    publishedDate: doc.first_publish_year ? String(doc.first_publish_year) : null,
    publisher: doc.publisher?.[0] ?? null,
    language: formatLanguageCode(doc.language?.[0]),
    totalPages:
      typeof doc.number_of_pages_median === 'number' && doc.number_of_pages_median > 0
        ? doc.number_of_pages_median
        : 0,
    genres,
    format,
    synopsis: null,
  };
}

function mergeTwoResults(primary: OnlineBookResult, secondary: OnlineBookResult): OnlineBookResult {
  return {
    ...primary,
    googleBooksId: primary.googleBooksId ?? secondary.googleBooksId,
    openLibraryKey: primary.openLibraryKey ?? secondary.openLibraryKey,
    isbn: primary.isbn ?? secondary.isbn,
    authors: primary.authors.length > 0 ? primary.authors : secondary.authors,
    coverUrl: primary.coverUrl ?? secondary.coverUrl,
    publishedYear: primary.publishedYear ?? secondary.publishedYear,
    publishedDate: primary.publishedDate ?? secondary.publishedDate,
    publisher: primary.publisher ?? secondary.publisher,
    language: primary.language ?? secondary.language,
    totalPages: primary.totalPages > 0 ? primary.totalPages : secondary.totalPages,
    genres: primary.genres.length > 0 ? primary.genres : secondary.genres,
    format: primary.format ?? secondary.format,
    synopsis: primary.synopsis ?? secondary.synopsis,
  };
}

async function fetchGoogleBooks(
  q: string,
  maxResults: number,
  googleBooksApiKey?: string | null,
  signal?: AbortSignal
): Promise<OnlineBookResult[]> {
  const params = new URLSearchParams({
    q,
    maxResults: String(maxResults),
    printType: 'books',
  });
  if (googleBooksApiKey?.trim()) {
    params.set('key', googleBooksApiKey.trim());
  }

  const res = await fetch(`https://www.googleapis.com/books/v1/volumes?${params.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Google Books error (${res.status})`);
  }
  const json = (await res.json()) as GoogleBooksResponse;
  return (json.items ?? [])
    .map(mapGoogleVolume)
    .filter((item): item is OnlineBookResult => item !== null);
}

async function fetchOpenLibrary(
  q: string,
  limit: number,
  signal?: AbortSignal
): Promise<OnlineBookResult[]> {
  const params = new URLSearchParams({
    q,
    limit: String(limit),
    fields:
      'key,title,author_name,first_publish_year,number_of_pages_median,cover_i,subject,publisher,language,isbn',
  });
  const res = await fetch(`https://openlibrary.org/search.json?${params.toString()}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`Open Library error (${res.status})`);
  }
  const json = (await res.json()) as OpenLibraryResponse;
  return (json.docs ?? [])
    .map(mapOpenLibraryDoc)
    .filter((item): item is OnlineBookResult => item !== null);
}

export async function searchBooksOnline(
  query: string,
  googleBooksApiKey?: string | null,
  signal?: AbortSignal
): Promise<OnlineBookResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  let googleResults: OnlineBookResult[] = [];
  let openLibResults: OnlineBookResult[] = [];

  try {
    googleResults = await fetchGoogleBooks(trimmed, 12, googleBooksApiKey, signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    // Fallback gracefully to Open Library below
  }

  if (googleResults.length < 5) {
    try {
      openLibResults = await fetchOpenLibrary(trimmed, 10, signal);
    } catch (err) {
      if (signal?.aborted) throw err;
    }
  }

  const deduped = new Map<string, OnlineBookResult>();
  for (const item of [...googleResults, ...openLibResults]) {
    const key = normalizeBookMatchKey(item.title, item.authors);
    const existing = deduped.get(key);
    if (!existing) {
      deduped.set(key, item);
    } else {
      deduped.set(key, mergeTwoResults(existing, item));
    }
  }

  return Array.from(deduped.values()).slice(0, 14);
}

function scoreCandidateMatch(candidate: OnlineBookResult, targetTitle: string, targetAuthor: string): number {
  const normTargetTitle = targetTitle.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normCandTitle = candidate.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normTargetAuthor = targetAuthor.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const normCandAuthors = candidate.authors.join(' ').toLowerCase().replace(/[^a-z0-9]+/g, ' ');

  let score = 0;
  if (normCandTitle === normTargetTitle) score += 50;
  else if (normCandTitle.includes(normTargetTitle) || normTargetTitle.includes(normCandTitle)) score += 30;
  else {
    const words = normTargetTitle.split(' ').filter((w) => w.length > 2);
    const matches = words.filter((w) => normCandTitle.includes(w)).length;
    if (words.length > 0 && matches / words.length >= 0.6) score += 18;
  }

  const authorLast = normTargetAuthor.split(' ').pop() ?? '';
  if (authorLast && normCandAuthors.includes(authorLast)) score += 25;
  if (candidate.coverUrl) score += 12;
  if (candidate.totalPages > 0) score += 8;
  if (candidate.synopsis) score += 6;
  if (candidate.genres.length > 0) score += 4;

  return score;
}

export async function verifyBookOnline(
  title: string,
  author: string,
  googleBooksApiKey?: string | null
): Promise<OnlineBookResult | null> {
  const cleanTitle = title.trim();
  const cleanAuthor = author.trim();
  if (!cleanTitle) return null;

  const candidates: OnlineBookResult[] = [];

  try {
    const structuredQ = cleanAuthor
      ? `intitle:${cleanTitle} inauthor:${cleanAuthor}`
      : `intitle:${cleanTitle}`;
    const res = await fetchGoogleBooks(structuredQ, 5, googleBooksApiKey);
    candidates.push(...res);
  } catch {
    // ignore and try broad query
  }

  if (candidates.length === 0) {
    try {
      const res = await fetchGoogleBooks(`${cleanTitle} ${cleanAuthor}`.trim(), 5, googleBooksApiKey);
      candidates.push(...res);
    } catch {
      // ignore and fall back to Open Library
    }
  }

  if (candidates.length === 0 || !candidates.some((c) => c.coverUrl)) {
    try {
      const olRes = await fetchOpenLibrary(`${cleanTitle} ${cleanAuthor}`.trim(), 5);
      candidates.push(...olRes);
    } catch {
      // ignore
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort(
    (a, b) => scoreCandidateMatch(b, cleanTitle, cleanAuthor) - scoreCandidateMatch(a, cleanTitle, cleanAuthor)
  );

  const best = candidates[0];
  if (scoreCandidateMatch(best, cleanTitle, cleanAuthor) < 25) {
    return null;
  }

  // Merge missing metadata (like cover or page count) from runner-up if same book
  const bestKey = normalizeBookMatchKey(best.title, best.authors);
  let merged = best;
  for (const other of candidates.slice(1)) {
    if (
      normalizeBookMatchKey(other.title, other.authors) === bestKey ||
      scoreCandidateMatch(other, cleanTitle, cleanAuthor) >= 55
    ) {
      merged = mergeTwoResults(merged, other);
    }
  }

  return merged;
}
