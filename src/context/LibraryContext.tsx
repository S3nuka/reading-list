import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { SAMPLE_BOOKS, SAMPLE_QUOTES } from '@/src/data/sampleBooks';
import {
  dbClearLibrary,
  dbDeleteBook,
  dbDeleteSetting,
  dbGetAllBooks,
  dbGetQuoteCount,
  dbGetSetting,
  dbRestoreBackup,
  dbSetSetting,
  dbUpsertBook,
} from '@/src/db/database';
import type {
  BecauseYouReadCache,
  Book,
  BookFormat,
  BookStatus,
  OnlineBookResult,
  ReadingBackupPayload,
} from '@/src/types/book';
import { generateId, normalizeBookMatchKey } from '@/src/utils/format';

const RECENT_SEARCHES_KEY = 'recent_searches';
const GEMINI_API_KEY_SETTING = 'gemini_api_key';
const GOOGLE_BOOKS_API_KEY_SETTING = 'google_books_api_key';
const BECAUSE_YOU_READ_CACHE_KEY = 'because_you_read_cache';

const ENV_GEMINI_KEY = (process.env.EXPO_PUBLIC_GEMINI_API_KEY ?? '').trim();
const ENV_GOOGLE_BOOKS_KEY = (process.env.EXPO_PUBLIC_GOOGLE_BOOKS_API_KEY ?? '').trim();

export interface ManualBookInput {
  title: string;
  author: string;
  totalPages: number;
  publishedYear: number | null;
  genres: string[];
  format: BookFormat | null;
  status: BookStatus;
  synopsis: string | null;
  coverUrl: string | null;
  publisher?: string | null;
  language?: string | null;
}

export interface BookmarkUpdateResult {
  book: Book;
  reachedEnd: boolean;
  promotedToReading: boolean;
}

interface LibraryContextValue {
  books: Book[];
  quoteCount: number;
  isLoading: boolean;
  recentSearches: string[];
  geminiApiKey: string;
  savedGeminiApiKey: string;
  isGeminiKeyFromEnv: boolean;
  googleBooksApiKey: string;
  becauseYouReadCache: BecauseYouReadCache | null;
  refreshLibrary: () => Promise<void>;
  findExistingBook: (online: OnlineBookResult) => Book | undefined;
  addOnlineBook: (online: OnlineBookResult, status?: BookStatus) => Promise<Book>;
  addManualBook: (input: ManualBookInput) => Promise<Book>;
  updateBookStatus: (id: string, status: BookStatus) => Promise<Book | null>;
  updateBookBookmark: (
    id: string,
    opts: { currentPage: number; totalPages?: number; bookmarkNote?: string | null }
  ) => Promise<BookmarkUpdateResult | null>;
  updateBookRating: (id: string, rating: number | null) => Promise<Book | null>;
  updateBookMeta: (id: string, patch: Partial<Book>) => Promise<Book | null>;
  removeBook: (id: string) => Promise<void>;
  addRecentSearch: (query: string) => Promise<void>;
  removeRecentSearch: (query: string) => Promise<void>;
  clearRecentSearches: () => Promise<void>;
  saveGeminiApiKey: (key: string) => Promise<void>;
  saveGoogleBooksApiKey: (key: string) => Promise<void>;
  saveBecauseYouReadCache: (cache: BecauseYouReadCache) => Promise<void>;
  loadSampleBooks: () => Promise<void>;
  clearAllData: () => Promise<void>;
  restoreBackup: (payload: ReadingBackupPayload, mode: 'merge' | 'replace') => Promise<void>;
  refreshQuoteCount: () => Promise<void>;
}

const LibraryContext = createContext<LibraryContextValue | null>(null);

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [books, setBooks] = useState<Book[]>([]);
  const [quoteCount, setQuoteCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [savedGeminiApiKey, setSavedGeminiApiKey] = useState('');
  const [savedGoogleBooksApiKey, setSavedGoogleBooksApiKey] = useState('');
  const [becauseYouReadCache, setBecauseYouReadCache] = useState<BecauseYouReadCache | null>(null);

  const refreshLibrary = useCallback(async () => {
    const [allBooks, qCount] = await Promise.all([dbGetAllBooks(), dbGetQuoteCount()]);
    setBooks(allBooks);
    setQuoteCount(qCount);
  }, []);

  const refreshQuoteCount = useCallback(async () => {
    const qCount = await dbGetQuoteCount();
    setQuoteCount(qCount);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [allBooks, qCount, rawRecent, savedGem, savedGb, rawCache] = await Promise.all([
          dbGetAllBooks(),
          dbGetQuoteCount(),
          dbGetSetting(RECENT_SEARCHES_KEY),
          dbGetSetting(GEMINI_API_KEY_SETTING),
          dbGetSetting(GOOGLE_BOOKS_API_KEY_SETTING),
          dbGetSetting(BECAUSE_YOU_READ_CACHE_KEY),
        ]);
        if (!active) return;

        setBooks(allBooks);
        setQuoteCount(qCount);
        setSavedGeminiApiKey(savedGem ?? '');
        setSavedGoogleBooksApiKey(savedGb ?? '');

        if (rawRecent) {
          try {
            const parsed = JSON.parse(rawRecent);
            if (Array.isArray(parsed)) setRecentSearches(parsed);
          } catch {
            // ignore
          }
        }
        if (rawCache) {
          try {
            const parsed = JSON.parse(rawCache) as BecauseYouReadCache;
            if (parsed && Array.isArray(parsed.picks)) {
              setBecauseYouReadCache(parsed);
            }
          } catch {
            // ignore
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const geminiApiKey = savedGeminiApiKey.trim() || ENV_GEMINI_KEY;
  const isGeminiKeyFromEnv = !savedGeminiApiKey.trim() && Boolean(ENV_GEMINI_KEY);
  const googleBooksApiKey = savedGoogleBooksApiKey.trim() || ENV_GOOGLE_BOOKS_KEY;

  const findExistingBook = useCallback(
    (online: OnlineBookResult): Book | undefined => {
      const targetKey = normalizeBookMatchKey(online.title, online.authors);
      return books.find(
        (b) =>
          (online.googleBooksId && b.googleBooksId === online.googleBooksId) ||
          (online.openLibraryKey && b.openLibraryKey === online.openLibraryKey) ||
          (online.isbn && b.isbn === online.isbn) ||
          normalizeBookMatchKey(b.title, b.authors) === targetKey
      );
    },
    [books]
  );

  const addOnlineBook = useCallback(
    async (online: OnlineBookResult, status: BookStatus = 'to_read'): Promise<Book> => {
      const existing = findExistingBook(online);
      if (existing) {
        if (existing.status !== status && status === 'finished') {
          const now = new Date().toISOString();
          const updated: Book = {
            ...existing,
            status: 'finished',
            currentPage: existing.totalPages > 0 ? existing.totalPages : existing.currentPage,
            finishedAt: now,
            updatedAt: now,
          };
          await dbUpsertBook(updated);
          setBooks((prev) => [updated, ...prev.filter((b) => b.id !== updated.id)]);
          return updated;
        }
        return existing;
      }

      const now = new Date().toISOString();
      const totalPages = Math.max(0, online.totalPages);
      const book: Book = {
        id: generateId('book'),
        googleBooksId: online.googleBooksId,
        openLibraryKey: online.openLibraryKey,
        isbn: online.isbn,
        title: online.title,
        authors: online.authors,
        coverUrl: online.coverUrl,
        publishedYear: online.publishedYear,
        publishedDate: online.publishedDate,
        publisher: online.publisher,
        language: online.language,
        totalPages,
        currentPage: status === 'finished' ? totalPages : 0,
        bookmarkNote: null,
        status,
        rating: null,
        genres: online.genres,
        format: online.format,
        synopsis: online.synopsis,
        addedAt: now,
        updatedAt: now,
        startedAt: status === 'reading' || status === 'finished' ? now : null,
        finishedAt: status === 'finished' ? now : null,
      };

      await dbUpsertBook(book);
      setBooks((prev) => [book, ...prev]);
      return book;
    },
    [findExistingBook]
  );

  const addManualBook = useCallback(async (input: ManualBookInput): Promise<Book> => {
    const now = new Date().toISOString();
    const totalPages = Math.max(0, Math.round(input.totalPages || 0));
    const book: Book = {
      id: generateId('manual'),
      googleBooksId: null,
      openLibraryKey: null,
      isbn: null,
      title: input.title.trim(),
      authors: input.author.trim()
        ? input.author
            .split(',')
            .map((a) => a.trim())
            .filter(Boolean)
        : ['Unknown Author'],
      coverUrl: input.coverUrl?.trim() || null,
      publishedYear: input.publishedYear,
      publishedDate: input.publishedYear ? String(input.publishedYear) : null,
      publisher: input.publisher?.trim() || null,
      language: input.language?.trim() || 'English',
      totalPages,
      currentPage: input.status === 'finished' ? totalPages : 0,
      bookmarkNote: null,
      status: input.status,
      rating: null,
      genres: input.genres,
      format: input.format,
      synopsis: input.synopsis?.trim() || null,
      addedAt: now,
      updatedAt: now,
      startedAt: input.status === 'reading' || input.status === 'finished' ? now : null,
      finishedAt: input.status === 'finished' ? now : null,
    };

    await dbUpsertBook(book);
    setBooks((prev) => [book, ...prev]);
    return book;
  }, []);

  const updateBookStatus = useCallback(
    async (id: string, status: BookStatus): Promise<Book | null> => {
      const target = books.find((b) => b.id === id);
      if (!target) return null;

      const now = new Date().toISOString();
      let nextPage = target.currentPage;
      let startedAt = target.startedAt;
      let finishedAt = target.finishedAt;

      if (status === 'finished') {
        if (target.totalPages > 0) {
          nextPage = target.totalPages;
        }
        startedAt = startedAt ?? now;
        finishedAt = now;
      } else if (status === 'reading') {
        startedAt = startedAt ?? now;
        finishedAt = null;
        if (target.totalPages > 0 && nextPage >= target.totalPages) {
          nextPage = Math.max(0, target.totalPages - 1);
        }
      } else {
        finishedAt = null;
      }

      const updated: Book = {
        ...target,
        status,
        currentPage: nextPage,
        startedAt,
        finishedAt,
        updatedAt: now,
      };

      await dbUpsertBook(updated);
      setBooks((prev) => [updated, ...prev.filter((b) => b.id !== id)]);
      return updated;
    },
    [books]
  );

  const updateBookBookmark = useCallback(
    async (
      id: string,
      opts: { currentPage: number; totalPages?: number; bookmarkNote?: string | null }
    ): Promise<BookmarkUpdateResult | null> => {
      const target = books.find((b) => b.id === id);
      if (!target) return null;

      const now = new Date().toISOString();
      const nextTotal =
        opts.totalPages !== undefined ? Math.max(0, Math.round(opts.totalPages)) : target.totalPages;
      const rawPage = Math.max(0, Math.round(opts.currentPage));
      const nextPage = nextTotal > 0 ? Math.min(rawPage, nextTotal) : rawPage;

      let nextStatus = target.status;
      let promotedToReading = false;
      let startedAt = target.startedAt;

      if (nextPage > 0 && target.status === 'to_read') {
        nextStatus = 'reading';
        promotedToReading = true;
        startedAt = startedAt ?? now;
      }

      const reachedEnd =
        nextTotal > 0 && nextPage >= nextTotal && target.status !== 'finished';

      const updated: Book = {
        ...target,
        totalPages: nextTotal,
        currentPage: nextPage,
        bookmarkNote:
          opts.bookmarkNote !== undefined ? opts.bookmarkNote : target.bookmarkNote,
        status: nextStatus,
        startedAt,
        updatedAt: now,
      };

      await dbUpsertBook(updated);
      setBooks((prev) => [updated, ...prev.filter((b) => b.id !== id)]);
      return { book: updated, reachedEnd, promotedToReading };
    },
    [books]
  );

  const updateBookRating = useCallback(
    async (id: string, rating: number | null): Promise<Book | null> => {
      const target = books.find((b) => b.id === id);
      if (!target) return null;

      const updated: Book = {
        ...target,
        rating,
        updatedAt: new Date().toISOString(),
      };
      await dbUpsertBook(updated);
      setBooks((prev) => prev.map((b) => (b.id === id ? updated : b)));
      return updated;
    },
    [books]
  );

  const updateBookMeta = useCallback(
    async (id: string, patch: Partial<Book>): Promise<Book | null> => {
      const target = books.find((b) => b.id === id);
      if (!target) return null;

      const updated: Book = {
        ...target,
        ...patch,
        id: target.id,
        updatedAt: new Date().toISOString(),
      };
      await dbUpsertBook(updated);
      setBooks((prev) => prev.map((b) => (b.id === id ? updated : b)));
      return updated;
    },
    [books]
  );

  const removeBook = useCallback(async (id: string) => {
    await dbDeleteBook(id);
    setBooks((prev) => prev.filter((b) => b.id !== id));
    const qCount = await dbGetQuoteCount();
    setQuoteCount(qCount);
  }, []);

  const addRecentSearch = useCallback(async (query: string) => {
    const clean = query.trim();
    if (clean.length < 2) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
        0,
        10
      );
      dbSetSetting(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const removeRecentSearch = useCallback(async (query: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== query);
      dbSetSetting(RECENT_SEARCHES_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clearRecentSearches = useCallback(async () => {
    setRecentSearches([]);
    await dbDeleteSetting(RECENT_SEARCHES_KEY);
  }, []);

  const saveGeminiApiKey = useCallback(async (key: string) => {
    const trimmed = key.trim();
    setSavedGeminiApiKey(trimmed);
    if (trimmed) {
      await dbSetSetting(GEMINI_API_KEY_SETTING, trimmed);
    } else {
      await dbDeleteSetting(GEMINI_API_KEY_SETTING);
    }
  }, []);

  const saveGoogleBooksApiKey = useCallback(async (key: string) => {
    const trimmed = key.trim();
    setSavedGoogleBooksApiKey(trimmed);
    if (trimmed) {
      await dbSetSetting(GOOGLE_BOOKS_API_KEY_SETTING, trimmed);
    } else {
      await dbDeleteSetting(GOOGLE_BOOKS_API_KEY_SETTING);
    }
  }, []);

  const saveBecauseYouReadCache = useCallback(async (cache: BecauseYouReadCache) => {
    setBecauseYouReadCache(cache);
    await dbSetSetting(BECAUSE_YOU_READ_CACHE_KEY, JSON.stringify(cache));
  }, []);

  const loadSampleBooks = useCallback(async () => {
    await dbRestoreBackup(SAMPLE_BOOKS, SAMPLE_QUOTES, 'merge');
    await refreshLibrary();
  }, [refreshLibrary]);

  const clearAllData = useCallback(async () => {
    await dbClearLibrary();
    await dbDeleteSetting(BECAUSE_YOU_READ_CACHE_KEY);
    setBooks([]);
    setQuoteCount(0);
    setBecauseYouReadCache(null);
  }, []);

  const restoreBackup = useCallback(
    async (payload: ReadingBackupPayload, mode: 'merge' | 'replace') => {
      await dbRestoreBackup(payload.books, payload.quotes, mode);
      await refreshLibrary();
    },
    [refreshLibrary]
  );

  const value = useMemo<LibraryContextValue>(
    () => ({
      books,
      quoteCount,
      isLoading,
      recentSearches,
      geminiApiKey,
      savedGeminiApiKey,
      isGeminiKeyFromEnv,
      googleBooksApiKey,
      becauseYouReadCache,
      refreshLibrary,
      findExistingBook,
      addOnlineBook,
      addManualBook,
      updateBookStatus,
      updateBookBookmark,
      updateBookRating,
      updateBookMeta,
      removeBook,
      addRecentSearch,
      removeRecentSearch,
      clearRecentSearches,
      saveGeminiApiKey,
      saveGoogleBooksApiKey,
      saveBecauseYouReadCache,
      loadSampleBooks,
      clearAllData,
      restoreBackup,
      refreshQuoteCount,
    }),
    [
      books,
      quoteCount,
      isLoading,
      recentSearches,
      geminiApiKey,
      savedGeminiApiKey,
      isGeminiKeyFromEnv,
      googleBooksApiKey,
      becauseYouReadCache,
      refreshLibrary,
      findExistingBook,
      addOnlineBook,
      addManualBook,
      updateBookStatus,
      updateBookBookmark,
      updateBookRating,
      updateBookMeta,
      removeBook,
      addRecentSearch,
      removeRecentSearch,
      clearRecentSearches,
      saveGeminiApiKey,
      saveGoogleBooksApiKey,
      saveBecauseYouReadCache,
      loadSampleBooks,
      clearAllData,
      restoreBackup,
      refreshQuoteCount,
    ]
  );

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) {
    throw new Error('useLibrary must be used within LibraryProvider');
  }
  return ctx;
}
