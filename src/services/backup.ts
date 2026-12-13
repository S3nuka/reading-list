import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { dbGetAllBooks, dbGetAllQuotes } from '@/src/db/database';
import type { Book, BookQuote, ReadingBackupPayload } from '@/src/types/book';

export async function exportLibraryToJson(): Promise<{ fileName: string; bookCount: number; quoteCount: number }> {
  const [books, quotes] = await Promise.all([dbGetAllBooks(), dbGetAllQuotes()]);
  const payload: ReadingBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    books,
    quotes,
  };

  const stamp = new Date().toISOString().slice(0, 10);
  const fileName = `reading-list-backup-${stamp}.json`;
  const file = new File(Paths.cache, fileName);
  file.write(JSON.stringify(payload, null, 2));

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(file.uri, {
      mimeType: 'application/json',
      dialogTitle: 'Export Reading List Backup',
      UTI: 'public.json',
    });
  }

  return { fileName, bookCount: books.length, quoteCount: quotes.length };
}

function isValidBook(item: unknown): item is Book {
  if (!item || typeof item !== 'object') return false;
  const b = item as Record<string, unknown>;
  return typeof b.id === 'string' && typeof b.title === 'string';
}

function isValidQuote(item: unknown): item is BookQuote {
  if (!item || typeof item !== 'object') return false;
  const q = item as Record<string, unknown>;
  return typeof q.id === 'string' && typeof q.bookId === 'string' && typeof q.content === 'string';
}

export async function pickAndParseBackupJson(): Promise<ReadingBackupPayload | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/json', 'text/plain', '*/*'],
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.[0]?.uri) {
    return null;
  }

  const picked = new File(result.assets[0].uri);
  const text = await picked.text();
  const parsed = JSON.parse(text) as Partial<ReadingBackupPayload>;

  if (!Array.isArray(parsed.books)) {
    throw new Error('Selected file is not a valid Reading List backup JSON.');
  }

  const now = new Date().toISOString();
  const books: Book[] = parsed.books.filter(isValidBook).map((b) => ({
    id: b.id,
    googleBooksId: b.googleBooksId ?? null,
    openLibraryKey: b.openLibraryKey ?? null,
    isbn: b.isbn ?? null,
    title: b.title,
    authors: Array.isArray(b.authors) ? b.authors : [],
    coverUrl: b.coverUrl ?? null,
    publishedYear: typeof b.publishedYear === 'number' ? b.publishedYear : null,
    publishedDate: b.publishedDate ?? null,
    publisher: b.publisher ?? null,
    language: b.language ?? null,
    totalPages: typeof b.totalPages === 'number' ? Math.max(0, b.totalPages) : 0,
    currentPage: typeof b.currentPage === 'number' ? Math.max(0, b.currentPage) : 0,
    bookmarkNote: b.bookmarkNote ?? null,
    status: b.status === 'reading' || b.status === 'finished' ? b.status : 'to_read',
    rating: typeof b.rating === 'number' && b.rating >= 1 && b.rating <= 5 ? b.rating : null,
    genres: Array.isArray(b.genres) ? b.genres : [],
    format: b.format === 'fiction' || b.format === 'non_fiction' ? b.format : null,
    synopsis: b.synopsis ?? null,
    addedAt: b.addedAt || now,
    updatedAt: b.updatedAt || now,
    startedAt: b.startedAt ?? null,
    finishedAt: b.finishedAt ?? null,
  }));

  const bookIds = new Set(books.map((b) => b.id));
  const quotes: BookQuote[] = Array.isArray(parsed.quotes)
    ? parsed.quotes
        .filter(isValidQuote)
        .filter((q) => bookIds.has(q.bookId))
        .map((q) => ({
          id: q.id,
          bookId: q.bookId,
          content: q.content,
          pageNumber: typeof q.pageNumber === 'number' ? q.pageNumber : null,
          createdAt: q.createdAt || now,
        }))
    : [];

  return {
    version: 1,
    exportedAt: parsed.exportedAt || now,
    books,
    quotes,
  };
}
