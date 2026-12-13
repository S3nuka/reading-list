import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AddManualBookModal } from '@/src/components/AddManualBookModal';
import { BookCover } from '@/src/components/BookCover';
import { FinishedBookModal } from '@/src/components/FinishedBookModal';
import { TAB_BAR_CLEARANCE } from '@/src/components/FloatingTabBar';
import { UpdatePageModal } from '@/src/components/UpdatePageModal';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS, LAYOUT } from '@/src/theme/colors';
import type { Book, BookStatus, SortOption } from '@/src/types/book';
import { computeProgressPercent, formatAuthors } from '@/src/utils/format';
import { CORE_GENRES } from '@/src/utils/genres';

const SORT_LABELS: Record<SortOption, string> = {
  recent: 'Recent',
  rating: 'Rating',
  year: 'Year',
  title: 'A–Z',
};

const SORT_OPTIONS: Array<{ key: SortOption; label: string }> = [
  { key: 'recent', label: 'Recent' },
  { key: 'rating', label: 'Highest Rated' },
  { key: 'year', label: 'Release Year' },
  { key: 'title', label: 'Title A–Z' },
];

const GRID_COLUMNS = 3;
const GRID_GAP = 14;

export default function LibraryScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: screenWidth } = useWindowDimensions();
  const { colors, isDark, toggleTheme } = useAppTheme();
  const {
    books,
    isLoading,
    updateBookBookmark,
    updateBookStatus,
    updateBookRating,
    addManualBook,
    loadSampleBooks,
  } = useLibrary();

  const [activeTab, setActiveTab] = useState<BookStatus>('reading');
  const [selectedGenre, setSelectedGenre] = useState<string>('All');
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  const [editingBookmarkBook, setEditingBookmarkBook] = useState<Book | null>(null);
  const [finishedPromptBook, setFinishedPromptBook] = useState<Book | null>(null);
  const [manualModalVisible, setManualModalVisible] = useState(false);

  const contentWidth = screenWidth - LAYOUT.screenPaddingX * 2;
  const coverWidth = Math.floor((contentWidth - GRID_GAP * (GRID_COLUMNS - 1)) / GRID_COLUMNS);
  const coverHeight = Math.round(coverWidth * 1.5);

  const availableGenres = useMemo(() => {
    const inLibrary = new Set<string>();
    for (const b of books) {
      for (const g of b.genres) inLibrary.add(g);
    }
    const ordered: string[] = ['All'];
    for (const g of CORE_GENRES) {
      if (inLibrary.has(g) && !ordered.includes(g)) ordered.push(g);
    }
    return ordered;
  }, [books]);

  const sortBooks = (list: Book[]) =>
    [...list].sort((a, b) => {
      switch (sortBy) {
        case 'rating':
          return (b.rating ?? -1) - (a.rating ?? -1) || b.updatedAt.localeCompare(a.updatedAt);
        case 'year':
          return (b.publishedYear ?? 0) - (a.publishedYear ?? 0) || a.title.localeCompare(b.title);
        case 'title':
          return a.title.localeCompare(b.title);
        case 'recent':
        default:
          return b.updatedAt.localeCompare(a.updatedAt);
      }
    });

  const readingBooks = useMemo(
    () =>
      sortBooks(
        books.filter(
          (b) =>
            b.status === 'reading' &&
            (selectedGenre === 'All' || b.genres.includes(selectedGenre))
        )
      ),
    [books, selectedGenre, sortBy]
  );

  const upNextBooks = useMemo(
    () =>
      sortBooks(
        books.filter(
          (b) =>
            b.status === 'to_read' &&
            (selectedGenre === 'All' || b.genres.includes(selectedGenre))
        )
      ),
    [books, selectedGenre, sortBy]
  );

  const finishedBooks = useMemo(
    () =>
      sortBooks(
        books.filter(
          (b) =>
            b.status === 'finished' &&
            (selectedGenre === 'All' || b.genres.includes(selectedGenre))
        )
      ),
    [books, selectedGenre, sortBy]
  );

  const hasActiveFilter = selectedGenre !== 'All' || sortBy !== 'recent';

  const handleSaveBookmark = async (payload: {
    currentPage: number;
    totalPages: number;
    bookmarkNote: string | null;
  }) => {
    if (!editingBookmarkBook) return;
    const targetId = editingBookmarkBook.id;
    setEditingBookmarkBook(null);
    const result = await updateBookBookmark(targetId, payload);
    if (result?.reachedEnd) {
      setFinishedPromptBook(result.book);
    }
  };

  const handleConfirmFinished = async (rating: number | null) => {
    if (!finishedPromptBook) return;
    const id = finishedPromptBook.id;
    setFinishedPromptBook(null);
    await updateBookStatus(id, 'finished');
    if (rating !== null) {
      await updateBookRating(id, rating);
    }
  };

  const renderPureCoverGrid = (items: Book[], showRating = false) => {
    if (items.length === 0) return null;
    return (
      <View style={styles.grid}>
        {items.map((book) => (
          <Pressable
            key={book.id}
            onPress={() => router.push(`/book/${book.id}`)}
            style={({ pressed }) => [
              styles.gridCell,
              { width: coverWidth, opacity: pressed ? 0.82 : 1 },
            ]}>
            <View
              style={[
                styles.coverShadow,
                {
                  shadowColor: colors.shadowColor,
                  shadowOpacity: isDark ? 0.35 : 0.12,
                },
              ]}>
              <BookCover
                uri={book.coverUrl}
                title={book.title}
                author={formatAuthors(book.authors)}
                width={coverWidth}
                height={coverHeight}
                borderRadius={10}
                compact
              />
            </View>
            <Text
              style={[styles.gridTitle, { color: colors.textSecondary }]}
              numberOfLines={1}>
              {book.title}
            </Text>
            {showRating && book.rating ? (
              <View style={styles.tinyStarsRow}>
                {[1, 2, 3, 4, 5].map((s) => (
                  <Ionicons
                    key={s}
                    name={s <= book.rating! ? 'star' : 'star-outline'}
                    size={10}
                    color={s <= book.rating! ? colors.star : colors.starInactive}
                  />
                ))}
              </View>
            ) : null}
          </Pressable>
        ))}
      </View>
    );
  };

  const shelfBooksForTab =
    activeTab === 'reading'
      ? upNextBooks
      : activeTab === 'to_read'
      ? upNextBooks
      : finishedBooks;

  const shelfTitleForTab =
    activeTab === 'finished' ? 'Finished' : 'Up Next';

  const heroCardWidth =
    readingBooks.length > 1 ? Math.round(contentWidth * 0.91) : contentWidth;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 14,
            paddingBottom: TAB_BAR_CLEARANCE + 12,
          },
        ]}>
        {/* Editorial Header */}
        <View style={styles.header}>
          <Text style={[styles.pageTitle, { color: colors.text }]}>Library</Text>
          <View style={styles.headerActions}>
            <Pressable
              onPress={() => router.push('/search')}
              accessibilityLabel="Search books"
              hitSlop={6}
              style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="search-outline" size={23} color={colors.text} />
            </Pressable>

            <Pressable
              onPress={() => setFilterSheetVisible(true)}
              accessibilityLabel="Filter and sort"
              hitSlop={6}
              style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons name="options-outline" size={23} color={colors.text} />
              {hasActiveFilter ? (
                <View style={[styles.filterDot, { backgroundColor: colors.primary }]} />
              ) : null}
            </Pressable>

            <Pressable
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                toggleTheme();
              }}
              accessibilityLabel="Toggle theme"
              hitSlop={6}
              style={({ pressed }) => [styles.iconBtn, { opacity: pressed ? 0.6 : 1 }]}>
              <Ionicons
                name={isDark ? 'sunny-outline' : 'moon-outline'}
                size={21}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>
        </View>

        {/* Minimal Text-Underline Tabs */}
        <View style={styles.tabRow}>
          {(
            [
              { key: 'reading', label: 'Reading' },
              { key: 'to_read', label: 'Up Next' },
              { key: 'finished', label: 'Finished' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                  setActiveTab(tab.key);
                }}
                style={styles.textTabBtn}>
                <Text
                  style={[
                    styles.textTabLabel,
                    {
                      color: active ? colors.text : colors.textSecondary,
                      fontFamily: active ? FONTS.bodySemiBold : FONTS.bodyRegular,
                    },
                  ]}>
                  {tab.label}
                </Text>
                <View
                  style={[
                    styles.tabUnderline,
                    { backgroundColor: active ? colors.primary : 'transparent' },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

        {/* Subtle Active Filter Indicator (only appears if user filtered/sorted) */}
        {hasActiveFilter ? (
          <View style={styles.activeFilterRow}>
            {selectedGenre !== 'All' ? (
              <Pressable
                onPress={() => setSelectedGenre('All')}
                style={[styles.activeFilterPill, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.activeFilterText, { color: colors.primary }]}>
                  {selectedGenre}
                </Text>
                <Ionicons name="close" size={13} color={colors.primary} />
              </Pressable>
            ) : null}
            {sortBy !== 'recent' ? (
              <Pressable
                onPress={() => setSortBy('recent')}
                style={[styles.activeFilterPill, { backgroundColor: colors.elevated }]}>
                <Text style={[styles.activeFilterText, { color: colors.textSecondary }]}>
                  Sorted: {SORT_LABELS[sortBy]}
                </Text>
                <Ionicons name="close" size={13} color={colors.textSecondary} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* Empty Library Welcome State */}
        {!isLoading && books.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.surface },
            ]}>
            <Ionicons name="book-outline" size={30} color={colors.primary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Your bookshelf is quiet
            </Text>
            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
              Search online to add your current read, or build your Up Next list manually.
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={() => router.push('/search')}
                style={[styles.emptyPrimaryBtn, { backgroundColor: colors.primary }]}>
                <Ionicons name="search" size={16} color={colors.onPrimary} />
                <Text style={[styles.emptyPrimaryText, { color: colors.onPrimary }]}>
                  Search Books
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setManualModalVisible(true)}
                style={[styles.emptySecondaryBtn, { backgroundColor: colors.elevated }]}>
                <Text style={[styles.emptySecondaryText, { color: colors.text }]}>
                  + Manual
                </Text>
              </Pressable>
            </View>
            <Pressable onPress={() => loadSampleBooks()} style={styles.sampleLink}>
              <Text style={[styles.sampleLinkText, { color: colors.primary }]}>
                Load 6 starter books to preview
              </Text>
            </Pressable>
          </View>
        ) : (
          <>
            {/* Currently Reading Hero Spotlight (shown on Reading tab) */}
            {activeTab === 'reading' ? (
              <View style={styles.heroSection}>
                <Text style={[styles.eyebrow, { color: colors.textSecondary }]}>
                  CURRENTLY READING
                </Text>

                {readingBooks.length === 0 ? (
                  <Pressable
                    onPress={() => router.push('/search')}
                    style={[styles.emptyReadingCard, { backgroundColor: colors.surface }]}>
                    <Ionicons name="bookmark-outline" size={20} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.emptyReadingTitle, { color: colors.text }]}>
                        Not reading anything yet
                      </Text>
                      <Text style={[styles.emptyReadingSub, { color: colors.textSecondary }]}>
                        Tap any book below and update its bookmark to start tracking.
                      </Text>
                    </View>
                  </Pressable>
                ) : (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    decelerationRate="fast"
                    snapToInterval={heroCardWidth + 12}
                    scrollEnabled={readingBooks.length > 1}
                    style={styles.heroScrollBleed}
                    contentContainerStyle={styles.heroScrollContent}>
                    {readingBooks.map((book) => {
                      const pct = computeProgressPercent(book.currentPage, book.totalPages);
                      return (
                        <Pressable
                          key={book.id}
                          onPress={() => router.push(`/book/${book.id}`)}
                          style={({ pressed }) => [
                            styles.heroCard,
                            {
                              width: heroCardWidth,
                              backgroundColor: colors.surface,
                              shadowColor: colors.shadowColor,
                              shadowOpacity: isDark ? 0 : 0.06,
                              opacity: pressed ? 0.94 : 1,
                            },
                          ]}>
                          <View
                            style={[
                              styles.heroCoverShadow,
                              {
                                shadowColor: colors.shadowColor,
                                shadowOpacity: isDark ? 0.45 : 0.16,
                              },
                            ]}>
                            <BookCover
                              uri={book.coverUrl}
                              title={book.title}
                              author={formatAuthors(book.authors)}
                              width={92}
                              height={138}
                              borderRadius={9}
                              compact
                            />
                          </View>

                          <View style={styles.heroMeta}>
                            <View style={{ gap: 4 }}>
                              <Text
                                style={[styles.heroTitle, { color: colors.text }]}
                                numberOfLines={2}>
                                {book.title}
                              </Text>
                              <Text
                                style={[styles.heroAuthor, { color: colors.textSecondary }]}
                                numberOfLines={1}>
                                {formatAuthors(book.authors)}
                              </Text>
                            </View>

                            <View style={{ gap: 12 }}>
                              <View
                                style={[
                                  styles.thinTrack,
                                  { backgroundColor: colors.elevated },
                                ]}>
                                <View
                                  style={[
                                    styles.thinFill,
                                    {
                                      backgroundColor: colors.primary,
                                      width: `${Math.max(pct, book.currentPage > 0 ? 4 : 0)}%`,
                                    },
                                  ]}
                                />
                              </View>

                              <View style={styles.heroFooterRow}>
                                <Text
                                  style={[styles.heroPageText, { color: colors.textSecondary }]}
                                  numberOfLines={1}>
                                  {book.totalPages > 0
                                    ? `p. ${book.currentPage} / ${book.totalPages} · ${pct}%`
                                    : `p. ${book.currentPage}`}
                                </Text>

                                <Pressable
                                  onPress={(e) => {
                                    e.stopPropagation();
                                    setEditingBookmarkBook(book);
                                  }}
                                  style={({ pressed }) => [
                                    styles.plusPagePill,
                                    {
                                      backgroundColor: colors.primaryMuted,
                                      opacity: pressed ? 0.72 : 1,
                                    },
                                  ]}>
                                  <Text
                                    style={[styles.plusPageText, { color: colors.primary }]}>
                                    + Page
                                  </Text>
                                </Pressable>
                              </View>
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                )}
              </View>
            ) : null}

            {/* 3-Column Pure Book Cover Shelf */}
            <View style={styles.shelfSection}>
              <View style={styles.shelfHeader}>
                <Text style={[styles.shelfHeading, { color: colors.text }]}>
                  {shelfTitleForTab}
                </Text>
                <Text style={[styles.shelfCount, { color: colors.textSecondary }]}>
                  {shelfBooksForTab.length}{' '}
                  {shelfBooksForTab.length === 1 ? 'book' : 'books'}
                </Text>
              </View>

              {shelfBooksForTab.length === 0 ? (
                <View style={[styles.emptyShelfBox, { backgroundColor: colors.surface }]}>
                  <Text style={[styles.emptyShelfText, { color: colors.textSecondary }]}>
                    {selectedGenre !== 'All'
                      ? `No ${selectedGenre} books in ${shelfTitleForTab}.`
                      : activeTab === 'finished'
                      ? 'Books you finish will appear on this shelf.'
                      : 'Search online to add books to your Up Next shelf.'}
                  </Text>
                  {selectedGenre !== 'All' ? (
                    <Pressable onPress={() => setSelectedGenre('All')}>
                      <Text style={[styles.inlineAction, { color: colors.primary }]}>
                        Clear genre filter
                      </Text>
                    </Pressable>
                  ) : (
                    <Pressable onPress={() => router.push('/search')}>
                      <Text style={[styles.inlineAction, { color: colors.primary }]}>
                        + Find a book
                      </Text>
                    </Pressable>
                  )}
                </View>
              ) : (
                renderPureCoverGrid(shelfBooksForTab, activeTab === 'finished')
              )}
            </View>
          </>
        )}
      </ScrollView>

      {/* Unified Filter & Sort Bottom Sheet */}
      <Modal
        visible={filterSheetVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setFilterSheetVisible(false)}>
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFilterSheetVisible(false)}
          />
          <View
            style={[
              styles.filterSheet,
              {
                backgroundColor: colors.surface,
                paddingBottom: Math.max(insets.bottom, 16) + 14,
              },
            ]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Filter & Sort
              </Text>
              {hasActiveFilter ? (
                <Pressable
                  onPress={() => {
                    setSelectedGenre('All');
                    setSortBy('recent');
                  }}>
                  <Text style={[styles.resetText, { color: colors.primary }]}>Reset</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.sheetGroup}>
              <Text style={[styles.sheetEyebrow, { color: colors.textMuted }]}>GENRE</Text>
              <View style={styles.chipsWrap}>
                {availableGenres.map((genre) => {
                  const active = selectedGenre === genre;
                  return (
                    <Pressable
                      key={genre}
                      onPress={() => setSelectedGenre(genre)}
                      style={[
                        styles.sheetChip,
                        {
                          backgroundColor: active ? colors.primary : colors.elevated,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.sheetChipText,
                          {
                            color: active ? colors.onPrimary : colors.textSecondary,
                            fontFamily: active ? FONTS.bodySemiBold : FONTS.bodyMedium,
                          },
                        ]}>
                        {genre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.sheetGroup}>
              <Text style={[styles.sheetEyebrow, { color: colors.textMuted }]}>SORT BY</Text>
              <View style={styles.sortList}>
                {SORT_OPTIONS.map((opt) => {
                  const active = sortBy === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => setSortBy(opt.key)}
                      style={[
                        styles.sortRow,
                        {
                          backgroundColor: active ? colors.primaryMuted : colors.elevated,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.sortRowText,
                          {
                            color: active ? colors.primary : colors.text,
                            fontFamily: active ? FONTS.bodySemiBold : FONTS.bodyMedium,
                          },
                        ]}>
                        {opt.label}
                      </Text>
                      {active ? (
                        <Ionicons name="checkmark" size={18} color={colors.primary} />
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <Pressable
              onPress={() => setFilterSheetVisible(false)}
              style={[styles.doneBtn, { backgroundColor: colors.primary }]}>
              <Text style={[styles.doneBtnText, { color: colors.onPrimary }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <UpdatePageModal
        visible={Boolean(editingBookmarkBook)}
        book={editingBookmarkBook}
        onClose={() => setEditingBookmarkBook(null)}
        onSave={handleSaveBookmark}
      />

      <FinishedBookModal
        visible={Boolean(finishedPromptBook)}
        book={finishedPromptBook}
        onDismiss={() => setFinishedPromptBook(null)}
        onConfirmFinished={handleConfirmFinished}
      />

      <AddManualBookModal
        visible={manualModalVisible}
        onClose={() => setManualModalVisible(false)}
        onSubmit={async (input) => {
          const created = await addManualBook(input);
          setActiveTab(created.status);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPaddingX,
    gap: 22,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pageTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 31,
    letterSpacing: -0.5,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterDot: {
    position: 'absolute',
    top: 7,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 26,
    marginTop: -4,
  },
  textTabBtn: {
    paddingBottom: 6,
    gap: 7,
  },
  textTabLabel: {
    fontSize: 15.5,
    letterSpacing: 0.1,
  },
  tabUnderline: {
    height: 2.5,
    borderRadius: 2,
    width: '100%',
  },
  activeFilterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: -8,
  },
  activeFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  activeFilterText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  heroSection: {
    gap: 12,
  },
  eyebrow: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 11.5,
    letterSpacing: 1.4,
  },
  heroScrollBleed: {
    marginHorizontal: -LAYOUT.screenPaddingX,
  },
  heroScrollContent: {
    paddingHorizontal: LAYOUT.screenPaddingX,
    gap: 12,
  },
  heroCard: {
    flexDirection: 'row',
    borderRadius: 22,
    padding: 18,
    gap: 18,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 20,
    elevation: 2,
  },
  heroCoverShadow: {
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 16,
    elevation: 6,
  },
  heroMeta: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  heroTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: -0.2,
  },
  heroAuthor: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  thinTrack: {
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  thinFill: {
    height: '100%',
    borderRadius: 999,
  },
  heroFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroPageText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    flexShrink: 1,
  },
  plusPagePill: {
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  plusPageText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
  },
  emptyReadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderRadius: 20,
    padding: 18,
  },
  emptyReadingTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
  },
  emptyReadingSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
    marginTop: 2,
    lineHeight: 18,
  },
  shelfSection: {
    gap: 16,
    marginTop: 4,
  },
  shelfHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  shelfHeading: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 22,
    letterSpacing: -0.2,
  },
  shelfCount: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: GRID_GAP,
    rowGap: 20,
  },
  gridCell: {
    gap: 7,
  },
  coverShadow: {
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 4,
  },
  gridTitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
    lineHeight: 17,
  },
  tinyStarsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: -3,
  },
  emptyShelfBox: {
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  emptyShelfText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  inlineAction: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  emptyCard: {
    borderRadius: 24,
    padding: 28,
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  emptyTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 20,
  },
  emptySub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 21,
  },
  emptyActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  emptyPrimaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  emptyPrimaryText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  emptySecondaryBtn: {
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  emptySecondaryText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  sampleLink: {
    marginTop: 4,
    paddingVertical: 4,
  },
  sampleLinkText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  filterSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 22,
    paddingTop: 22,
    gap: 20,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sheetTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 21,
  },
  resetText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  sheetGroup: {
    gap: 10,
  },
  sheetEyebrow: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 11,
    letterSpacing: 1.2,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  sheetChip: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  sheetChipText: {
    fontSize: 13,
  },
  sortList: {
    gap: 8,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    paddingHorizontal: 15,
    paddingVertical: 13,
  },
  sortRowText: {
    fontSize: 14.5,
  },
  doneBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  doneBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 15,
  },
});
