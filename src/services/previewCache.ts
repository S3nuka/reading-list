import type { OnlineBookResult } from '@/src/types/book';

const previewStore = new Map<string, OnlineBookResult>();

export function setPreviewBook(book: OnlineBookResult): void {
  previewStore.set(book.externalId, book);
}

export function getPreviewBook(id?: string | null): OnlineBookResult | undefined {
  if (!id) return undefined;
  return previewStore.get(id);
}
