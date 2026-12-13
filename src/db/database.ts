import * as SQLite from 'expo-sqlite';

import type { Book, BookFormat, BookQuote, BookStatus } from '@/src/types/book';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

interface BookRow {
  id: string;
  google_books_id: string | null;
  open_library_key: string | null;
  isbn: string | null;
  title: string;
  authors: string;
  cover_url: string | null;
  published_year: number | null;
  published_date: string | null;
  publisher: string | null;
  language: string | null;
  total_pages: number;
  current_page: number;
  bookmark_note: string | null;
  status: string;
  rating: number | null;
  genres: string;
  format: string | null;
  synopsis: string | null;
  added_at: string;
  updated_at: string;
  started_at: string | null;
  finished_at: string | null;
}

interface QuoteRow {
  id: string;
  book_id: string;
  content: string;
  page_number: number | null;
  created_at: string;
}

function safeParseArray(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function rowToBook(row: BookRow): Book {
  return {
    id: row.id,
    googleBooksId: row.google_books_id,
    openLibraryKey: row.open_library_key,
    isbn: row.isbn,
    title: row.title,
    authors: safeParseArray(row.authors),
    coverUrl: row.cover_url,
    publishedYear: row.published_year,
    publishedDate: row.published_date,
    publisher: row.publisher,
    language: row.language,
    totalPages: row.total_pages ?? 0,
    currentPage: row.current_page ?? 0,
    bookmarkNote: row.bookmark_note,
    status: (row.status as BookStatus) || 'to_read',
    rating: row.rating,
    genres: safeParseArray(row.genres),
    format: (row.format as BookFormat | null) ?? null,
    synopsis: row.synopsis,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

function rowToQuote(row: QuoteRow): BookQuote {
  return {
    id: row.id,
    bookId: row.book_id,
    content: row.content,
    pageNumber: row.page_number,
    createdAt: row.created_at,
  };
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('reading-list.db');
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS books (
          id TEXT PRIMARY KEY NOT NULL,
          google_books_id TEXT,
          open_library_key TEXT,
          isbn TEXT,
          title TEXT NOT NULL,
          authors TEXT NOT NULL DEFAULT '[]',
          cover_url TEXT,
          published_year INTEGER,
          published_date TEXT,
          publisher TEXT,
          language TEXT,
          total_pages INTEGER NOT NULL DEFAULT 0,
          current_page INTEGER NOT NULL DEFAULT 0,
          bookmark_note TEXT,
          status TEXT NOT NULL DEFAULT 'to_read',
          rating INTEGER,
          genres TEXT NOT NULL DEFAULT '[]',
          format TEXT,
          synopsis TEXT,
          added_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          started_at TEXT,
          finished_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_books_status ON books(status);
        CREATE INDEX IF NOT EXISTS idx_books_updated ON books(updated_at DESC);

        CREATE TABLE IF NOT EXISTS book_quotes (
          id TEXT PRIMARY KEY NOT NULL,
          book_id TEXT NOT NULL,
          content TEXT NOT NULL,
          page_number INTEGER,
          created_at TEXT NOT NULL,
          FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_quotes_book_id ON book_quotes(book_id);

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL
        );
      `);
      return db;
    })();
  }
  return dbPromise;
}

export async function dbGetAllBooks(): Promise<Book[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<BookRow>(
    'SELECT * FROM books ORDER BY updated_at DESC, added_at DESC'
  );
  return rows.map(rowToBook);
}

export async function dbGetBookById(id: string): Promise<Book | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<BookRow>('SELECT * FROM books WHERE id = ?', [id]);
  return row ? rowToBook(row) : null;
}

export async function dbUpsertBook(book: Book): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO books (
      id, google_books_id, open_library_key, isbn, title, authors, cover_url,
      published_year, published_date, publisher, language, total_pages, current_page,
      bookmark_note, status, rating, genres, format, synopsis,
      added_at, updated_at, started_at, finished_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      google_books_id = excluded.google_books_id,
      open_library_key = excluded.open_library_key,
      isbn = excluded.isbn,
      title = excluded.title,
      authors = excluded.authors,
      cover_url = excluded.cover_url,
      published_year = excluded.published_year,
      published_date = excluded.published_date,
      publisher = excluded.publisher,
      language = excluded.language,
      total_pages = excluded.total_pages,
      current_page = excluded.current_page,
      bookmark_note = excluded.bookmark_note,
      status = excluded.status,
      rating = excluded.rating,
      genres = excluded.genres,
      format = excluded.format,
      synopsis = excluded.synopsis,
      updated_at = excluded.updated_at,
      started_at = excluded.started_at,
      finished_at = excluded.finished_at`,
    [
      book.id,
      book.googleBooksId,
      book.openLibraryKey,
      book.isbn,
      book.title,
      JSON.stringify(book.authors),
      book.coverUrl,
      book.publishedYear,
      book.publishedDate,
      book.publisher,
      book.language,
      book.totalPages,
      book.currentPage,
      book.bookmarkNote,
      book.status,
      book.rating,
      JSON.stringify(book.genres),
      book.format,
      book.synopsis,
      book.addedAt,
      book.updatedAt,
      book.startedAt,
      book.finishedAt,
    ]
  );
}

export async function dbDeleteBook(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM book_quotes WHERE book_id = ?', [id]);
  await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
}

export async function dbGetQuotesForBook(bookId: string): Promise<BookQuote[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<QuoteRow>(
    'SELECT * FROM book_quotes WHERE book_id = ? ORDER BY created_at DESC',
    [bookId]
  );
  return rows.map(rowToQuote);
}

export async function dbGetAllQuotes(): Promise<BookQuote[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<QuoteRow>(
    'SELECT * FROM book_quotes ORDER BY created_at DESC'
  );
  return rows.map(rowToQuote);
}

export async function dbGetQuoteCount(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM book_quotes'
  );
  return row?.count ?? 0;
}

export async function dbAddQuote(quote: BookQuote): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO book_quotes (id, book_id, content, page_number, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [quote.id, quote.bookId, quote.content, quote.pageNumber, quote.createdAt]
  );
}

export async function dbDeleteQuote(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM book_quotes WHERE id = ?', [id]);
}

export async function dbGetSetting(key: string): Promise<string | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM app_settings WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function dbSetSetting(key: string, value: string): Promise<void> {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function dbDeleteSetting(key: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM app_settings WHERE key = ?', [key]);
}

export async function dbClearLibrary(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM book_quotes');
    await db.runAsync('DELETE FROM books');
  });
}

export async function dbRestoreBackup(
  books: Book[],
  quotes: BookQuote[],
  mode: 'merge' | 'replace'
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    if (mode === 'replace') {
      await db.runAsync('DELETE FROM book_quotes');
      await db.runAsync('DELETE FROM books');
    }
    for (const book of books) {
      await dbUpsertBook(book);
    }
    for (const quote of quotes) {
      await dbAddQuote(quote);
    }
  });
}
