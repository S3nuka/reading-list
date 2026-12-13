export type BookStatus = 'to_read' | 'reading' | 'finished';

export type BookFormat = 'fiction' | 'non_fiction';

export type SortOption = 'recent' | 'rating' | 'year' | 'title';

export type TasteAlignment = 'my_taste' | 'fresh' | 'different';

export type ThemeMode = 'dark' | 'light';

export interface Book {
  id: string;
  googleBooksId: string | null;
  openLibraryKey: string | null;
  isbn: string | null;
  title: string;
  authors: string[];
  coverUrl: string | null;
  publishedYear: number | null;
  publishedDate: string | null;
  publisher: string | null;
  language: string | null;
  totalPages: number;
  currentPage: number;
  bookmarkNote: string | null;
  status: BookStatus;
  rating: number | null;
  genres: string[];
  format: BookFormat | null;
  synopsis: string | null;
  addedAt: string;
  updatedAt: string;
  startedAt: string | null;
  finishedAt: string | null;
}

export interface BookQuote {
  id: string;
  bookId: string;
  content: string;
  pageNumber: number | null;
  createdAt: string;
}

export interface OnlineBookResult {
  source: 'google_books' | 'open_library';
  externalId: string;
  googleBooksId: string | null;
  openLibraryKey: string | null;
  isbn: string | null;
  title: string;
  authors: string[];
  coverUrl: string | null;
  publishedYear: number | null;
  publishedDate: string | null;
  publisher: string | null;
  language: string | null;
  totalPages: number;
  genres: string[];
  format: BookFormat | null;
  synopsis: string | null;
}

export interface RecommendedBook {
  book: OnlineBookResult;
  whyFits: string;
}

export interface BecauseYouReadCache {
  updatedAt: string;
  signature: string;
  basedOnTitles: string[];
  picks: RecommendedBook[];
}

export interface ReadingBackupPayload {
  version: 1;
  exportedAt: string;
  books: Book[];
  quotes: BookQuote[];
}
