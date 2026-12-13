import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/BookCover';
import { TAB_BAR_CLEARANCE } from '@/src/components/FloatingTabBar';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { getBecauseYouReadRecommendations } from '@/src/services/geminiApi';
import { setPreviewBook } from '@/src/services/previewCache';
import { FONTS, LAYOUT } from '@/src/theme/colors';
import type { OnlineBookResult } from '@/src/types/book';
import { formatAuthors, formatNumber } from '@/src/utils/format';

export default function StatsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const {
    books,
    geminiApiKey,
    googleBooksApiKey,
    becauseYouReadCache,
    saveBecauseYouReadCache,
    findExistingBook,
    addOnlineBook,
  } = useLibrary();

  const [refreshingPicks, setRefreshingPicks] = useState(false);
  const [picksError, setPicksError] = useState<string | null>(null);
  const [addingKey, setAddingKey] = useState<string | null>(null);

  const stats = useMemo(() => {
    let toRead = 0;
    let finished = 0;
    let reading = 0;
    let pagesRead = 0;
    let ratingSum = 0;
    let ratingCount = 0;
    const genreCounts = new Map<string, number>();

    for (const b of books) {
      if (b.status === 'to_read') toRead++;
      else if (b.status === 'reading') reading++;
      else if (b.status === 'finished') finished++;

      if (b.status === 'finished') {
        pagesRead += Math.max(b.totalPages, b.currentPage);
      } else {
        pagesRead += Math.max(0, b.currentPage);
      }

      if (typeof b.rating === 'number' && b.rating > 0) {
        ratingSum += b.rating;
        ratingCount++;
      }

      const primary = b.genres[0];
      if (primary) {
        genreCounts.set(primary, (genreCounts.get(primary) ?? 0) + 1);
      }
    }

    const totalCategorized = Array.from(genreCounts.values()).reduce((a, b) => a + b, 0);
    const rankedGenres = Array.from(genreCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([genre, count]) => ({
        genre,
        count,
        percent: totalCategorized > 0 ? Math.round((count / totalCategorized) * 100) : 0,
      }));

    const avgRating = ratingCount > 0 ? (ratingSum / ratingCount).toFixed(1) : null;
    const topGenre = rankedGenres[0]?.genre ?? null;

    return {
      toRead,
      finished,
      reading,
      pagesRead,
      avgRating,
      topGenre,
      rankedGenres,
      totalBooks: books.length,
    };
  }, [books]);

  const librarySignature = useMemo(() => {
    return books
      .slice(0, 12)
      .map((b) => `${b.id}:${b.status}:${b.rating ?? 0}`)
      .join('|');
  }, [books]);

  const fetchPicks = useCallback(async () => {
    if (!geminiApiKey || books.length === 0) return;
    setRefreshingPicks(true);
    setPicksError(null);
    try {
      const res = await getBecauseYouReadRecommendations({
        books,
        apiKey: geminiApiKey,
        googleBooksApiKey,
      });
      await saveBecauseYouReadCache({
        updatedAt: new Date().toISOString(),
        signature: librarySignature,
        basedOnTitles: res.basedOnTitles,
        picks: res.picks,
      });
    } catch (err) {
      setPicksError(err instanceof Error ? err.message : 'Could not load AI picks.');
    } finally {
      setRefreshingPicks(false);
    }
  }, [books, geminiApiKey, googleBooksApiKey, librarySignature, saveBecauseYouReadCache]);

  // Auto-populate once when cache is empty and API key + books exist
  useEffect(() => {
    if (
      geminiApiKey &&
      books.length > 0 &&
      !becauseYouReadCache &&
      !refreshingPicks &&
      !picksError
    ) {
      fetchPicks();
    }
  }, [geminiApiKey, books.length, becauseYouReadCache, refreshingPicks, picksError, fetchPicks]);

  const handleOpenPreview = (book: OnlineBookResult) => {
    const existing = findExistingBook(book);
    if (existing) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setPreviewBook(book);
    router.push({ pathname: '/book/[id]', params: { id: book.externalId } });
  };

  const handleAddPick = async (book: OnlineBookResult) => {
    const existing = findExistingBook(book);
    if (existing) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setAddingKey(book.externalId);
    try {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      await addOnlineBook(book, 'to_read');
    } finally {
      setAddingKey(null);
    }
  };

  const basedOnLabel = useMemo(() => {
    const titles = becauseYouReadCache?.basedOnTitles ?? [];
    if (titles.length === 0) return 'Tailored to your recent shelves';
    if (titles.length === 1) return `Based on ${titles[0]}`;
    return `Based on ${titles[0]} & ${titles[1]}`;
  }, [becauseYouReadCache]);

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
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Stats</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
              Your reading pulse & recent picks
            </Text>
          </View>
          <Pressable
            onPress={fetchPicks}
            disabled={refreshingPicks || !geminiApiKey || books.length === 0}
            hitSlop={6}
            style={({ pressed }) => [
              styles.refreshBtn,
              {
                opacity: pressed ? 0.6 : !geminiApiKey || books.length === 0 ? 0.35 : 1,
              },
            ]}>
            {refreshingPicks ? (
              <ActivityIndicator size="small" color={colors.primary} />
            ) : (
              <Ionicons name="refresh-outline" size={22} color={colors.text} />
            )}
          </Pressable>
        </View>

        {/* 2x2 Borderless Bento Stats Grid */}
        <View style={styles.bentoGrid}>
          <View style={[styles.bentoCard, { backgroundColor: colors.surface }]}>
            <View style={styles.bentoTop}>
              <Text style={[styles.bentoLabel, { color: colors.textSecondary }]}>
                Up Next
              </Text>
              <Ionicons name="bookmark-outline" size={16} color={colors.textMuted} />
            </View>
            <Text style={[styles.bentoNum, { color: colors.text }]}>
              {formatNumber(stats.toRead)}
            </Text>
            <Text style={[styles.bentoSub, { color: colors.textMuted }]}>Saved Books</Text>
          </View>

          <View style={[styles.bentoCard, { backgroundColor: colors.surface }]}>
            <View style={styles.bentoTop}>
              <Text style={[styles.bentoLabel, { color: colors.textSecondary }]}>
                Finished
              </Text>
              <Ionicons name="checkmark-circle-outline" size={17} color={colors.primary} />
            </View>
            <Text style={[styles.bentoNum, { color: colors.primary }]}>
              {formatNumber(stats.finished)}
            </Text>
            <Text style={[styles.bentoSub, { color: colors.textMuted }]}>Books Completed</Text>
          </View>

          <View style={[styles.bentoCard, { backgroundColor: colors.surface }]}>
            <View style={styles.bentoTop}>
              <Text style={[styles.bentoLabel, { color: colors.textSecondary }]}>
                Reading Now
              </Text>
              <Ionicons name="book-outline" size={16} color={colors.textMuted} />
            </View>
            <Text style={[styles.bentoNum, { color: colors.text }]}>
              {formatNumber(stats.reading)}
            </Text>
            <Text style={[styles.bentoSub, { color: colors.textMuted }]}>Active Bookmarks</Text>
          </View>

          <View style={[styles.bentoCard, { backgroundColor: colors.surface }]}>
            <View style={styles.bentoTop}>
              <Text style={[styles.bentoLabel, { color: colors.textSecondary }]}>
                Pages Read
              </Text>
              <Ionicons name="reader-outline" size={16} color={colors.textMuted} />
            </View>
            <Text style={[styles.bentoNum, { color: colors.text }]}>
              {formatNumber(stats.pagesRead)}
            </Text>
            <Text style={[styles.bentoSub, { color: colors.textMuted }]}>Total Logged</Text>
          </View>
        </View>

        {/* Taste Snapshot Pills */}
        <View style={styles.snapshotRow}>
          <View style={[styles.snapshotPill, { backgroundColor: colors.surface }]}>
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.snapshotText, { color: colors.text }]}>
              Top Genre: {stats.topGenre ?? 'None yet'}
            </Text>
          </View>

          <View style={[styles.snapshotPill, { backgroundColor: colors.surface }]}>
            <Text style={[styles.snapshotText, { color: colors.text }]}>Avg Rating: </Text>
            <Ionicons name="star" size={13} color={colors.star} />
            <Text style={[styles.snapshotHighlight, { color: colors.primary }]}>
              {stats.avgRating ?? '—'}
            </Text>
          </View>
        </View>

        {/* Top Genres Breakdown */}
        <View style={[styles.genresCard, { backgroundColor: colors.surface }]}>
          <View style={styles.genresHeader}>
            <Text style={[styles.cardHeading, { color: colors.text }]}>Top Genres</Text>
            <Text style={[styles.genresCount, { color: colors.textMuted }]}>
              {stats.totalBooks} {stats.totalBooks === 1 ? 'book' : 'books'}
            </Text>
          </View>

          {stats.rankedGenres.length === 0 ? (
            <Text style={[styles.emptyGenreText, { color: colors.textMuted }]}>
              Add books to see your reading genre breakdown.
            </Text>
          ) : (
            <View style={styles.genreBarsList}>
              {stats.rankedGenres.map((item) => (
                <View key={item.genre} style={styles.genreBarItem}>
                  <View style={styles.genreBarLabels}>
                    <Text style={[styles.genreName, { color: colors.text }]}>
                      {item.genre} · {item.count}
                    </Text>
                    <Text style={[styles.genrePct, { color: colors.primary }]}>
                      {item.percent}%
                    </Text>
                  </View>
                  <View style={[styles.genreTrack, { backgroundColor: colors.elevated }]}>
                    <View
                      style={[
                        styles.genreFill,
                        {
                          backgroundColor: colors.primary,
                          width: `${Math.max(item.percent, 6)}%`,
                        },
                      ]}
                    />
                  </View>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Because You Recently Read */}
        <View style={styles.recSection}>
          <View style={styles.recHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Because You Recently Read
              </Text>
              <Text style={[styles.recSubtitle, { color: colors.textSecondary }]}>
                {basedOnLabel}
              </Text>
            </View>
          </View>

          {!geminiApiKey ? (
            <View
              style={[
                styles.placeholderCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Ionicons name="sparkles-outline" size={24} color={colors.primary} />
              <Text style={[styles.placeholderTitle, { color: colors.text }]}>
                Connect Gemini for Personalized Picks
              </Text>
              <Text style={[styles.placeholderSub, { color: colors.textSecondary }]}>
                Add your Gemini API key in Settings to get Google Books-verified recommendations inspired by what you read.
              </Text>
              <Pressable
                onPress={() => router.push('/(tabs)/settings')}
                style={[styles.placeholderBtn, { backgroundColor: colors.primary }]}>
                <Text style={[styles.placeholderBtnText, { color: colors.onPrimary }]}>
                  Open Settings
                </Text>
              </Pressable>
            </View>
          ) : books.length === 0 ? (
            <View
              style={[
                styles.placeholderCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.placeholderSub, { color: colors.textSecondary }]}>
                Add a couple of books to your Library to unlock personalized follow-up picks here.
              </Text>
            </View>
          ) : refreshingPicks && !becauseYouReadCache?.picks?.length ? (
            <View
              style={[
                styles.placeholderCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <ActivityIndicator color={colors.primary} />
              <Text style={[styles.placeholderSub, { color: colors.textSecondary }]}>
                Finding books inspired by your recent reads...
              </Text>
            </View>
          ) : picksError && !becauseYouReadCache?.picks?.length ? (
            <View
              style={[
                styles.placeholderCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}>
              <Text style={[styles.placeholderSub, { color: colors.danger }]}>
                {picksError}
              </Text>
              <Pressable
                onPress={fetchPicks}
                style={[styles.placeholderBtn, { backgroundColor: colors.elevated }]}>
                <Text style={[styles.placeholderBtnText, { color: colors.text }]}>
                  Try Again
                </Text>
              </Pressable>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.recCarousel}>
              {(becauseYouReadCache?.picks ?? []).map((rec) => {
                const existing = findExistingBook(rec.book);
                const isAdding = addingKey === rec.book.externalId;
                return (
                  <View
                    key={rec.book.externalId}
                    style={[
                      styles.recCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}>
                    <Pressable
                      onPress={() => handleOpenPreview(rec.book)}
                      style={({ pressed }) => ({ gap: 10, flex: 1, opacity: pressed ? 0.8 : 1 })}>
                      <BookCover
                        uri={rec.book.coverUrl}
                        title={rec.book.title}
                        author={formatAuthors(rec.book.authors)}
                        aspectRatio={2 / 3}
                        borderRadius={12}
                      />
                      <View style={styles.recCardMeta}>
                        <Text style={[styles.recTitle, { color: colors.text }]} numberOfLines={1}>
                          {rec.book.title}
                        </Text>
                        <Text
                          style={[styles.recAuthor, { color: colors.textSecondary }]}
                          numberOfLines={1}>
                          {formatAuthors(rec.book.authors)}
                        </Text>
                        <Text style={[styles.recPitch, { color: colors.textMuted }]} numberOfLines={2}>
                          {rec.whyFits}
                        </Text>
                      </View>
                    </Pressable>
                    <Pressable
                      onPress={() => handleAddPick(rec.book)}
                      disabled={isAdding}
                      style={[
                        styles.recAddBtn,
                        existing
                          ? {
                              backgroundColor: colors.elevated,
                              borderColor: colors.border,
                              borderWidth: 1,
                            }
                          : {
                              backgroundColor: colors.primaryMuted,
                              borderColor: colors.primaryBorder,
                              borderWidth: 1,
                            },
                      ]}>
                      {isAdding ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Text
                          style={[
                            styles.recAddText,
                            { color: existing ? colors.textSecondary : colors.primary },
                          ]}>
                          {existing ? 'In List ✓' : '+ To Read'}
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              })}
            </ScrollView>
          )}
        </View>
      </ScrollView>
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
    gap: 12,
  },
  title: {
    fontFamily: FONTS.serifBold,
    fontSize: 31,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    marginTop: 2,
  },
  refreshBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 12,
  },
  bentoCard: {
    width: '48.2%',
    borderRadius: 22,
    padding: 18,
    gap: 8,
  },
  bentoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bentoLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  bentoNum: {
    fontFamily: FONTS.serifBold,
    fontSize: 30,
    letterSpacing: -0.5,
  },
  bentoSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
  },
  snapshotRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  snapshotPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  snapshotText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  snapshotHighlight: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
  },
  genresCard: {
    borderRadius: 22,
    padding: 20,
    gap: 16,
  },
  genresHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardHeading: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 19,
  },
  genresCount: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
  },
  emptyGenreText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
  },
  genreBarsList: {
    gap: 14,
  },
  genreBarItem: {
    gap: 7,
  },
  genreBarLabels: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  genreName: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
  genrePct: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13.5,
  },
  genreTrack: {
    height: 4.5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  genreFill: {
    height: '100%',
    borderRadius: 999,
  },
  recSection: {
    gap: 14,
  },
  recHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 21,
  },
  recSubtitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
    marginTop: 2,
  },
  recCarousel: {
    gap: 14,
    paddingRight: 8,
  },
  recCard: {
    width: 170,
    borderRadius: 20,
    padding: 12,
    gap: 10,
  },
  recCardMeta: {
    gap: 3,
    flex: 1,
  },
  recTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 15,
  },
  recAuthor: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12.5,
  },
  recPitch: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
    lineHeight: 16,
    marginTop: 2,
  },
  recAddBtn: {
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recAddText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
  },
  placeholderCard: {
    borderRadius: 22,
    padding: 22,
    alignItems: 'center',
    gap: 10,
  },
  placeholderTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 17,
    textAlign: 'center',
  },
  placeholderSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
  },
  placeholderBtn: {
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginTop: 4,
  },
  placeholderBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13.5,
  },
});
