import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/BookCover';
import { FinishedBookModal } from '@/src/components/FinishedBookModal';
import { UpdatePageModal } from '@/src/components/UpdatePageModal';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { dbAddQuote, dbDeleteQuote, dbGetQuotesForBook } from '@/src/db/database';
import { getPreviewBook } from '@/src/services/previewCache';
import { FONTS, LAYOUT } from '@/src/theme/colors';
import type { BookQuote, BookStatus } from '@/src/types/book';
import {
  computeProgressPercent,
  formatAuthors,
  formatPublishedDate,
  formatRelativeDate,
  generateId,
} from '@/src/utils/format';

const QUICK_NUDGES = [-5, +10, +25, +50];

export default function BookDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const {
    books,
    findExistingBook,
    addOnlineBook,
    updateBookStatus,
    updateBookBookmark,
    updateBookRating,
    removeBook,
    refreshQuoteCount,
  } = useLibrary();

  const previewBook = getPreviewBook(id);
  const savedBook =
    books.find((b) => b.id === id) ??
    (previewBook ? findExistingBook(previewBook) : undefined);
  const isSaved = Boolean(savedBook);
  const displayBook = savedBook ?? previewBook;

  const [addingToLibrary, setAddingToLibrary] = useState(false);
  const [quotes, setQuotes] = useState<BookQuote[]>([]);
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);
  const [updateModalVisible, setUpdateModalVisible] = useState(false);
  const [focusTotalEdit, setFocusTotalEdit] = useState(false);
  const [finishedModalVisible, setFinishedModalVisible] = useState(false);

  // Add Quote Modal state
  const [quoteModalVisible, setQuoteModalVisible] = useState(false);
  const [quoteText, setQuoteText] = useState('');
  const [quotePageText, setQuotePageText] = useState('');

  // Reanimated shared values for animated progress bar & bookmark ribbon drop
  const progressAnim = useSharedValue(0);
  const ribbonDrop = useSharedValue(0);
  const ribbonScale = useSharedValue(1);

  const pct = savedBook
    ? computeProgressPercent(savedBook.currentPage, savedBook.totalPages)
    : 0;

  useEffect(() => {
    progressAnim.value = withTiming(pct, { duration: 420 });
  }, [pct, progressAnim]);

  const triggerBookmarkDrop = useCallback(() => {
    ribbonDrop.value = withSequence(
      withTiming(10, { duration: 150 }),
      withSpring(0, { damping: 10, stiffness: 180 })
    );
    ribbonScale.value = withSequence(
      withTiming(1.14, { duration: 130 }),
      withSpring(1, { damping: 12, stiffness: 200 })
    );
  }, [ribbonDrop, ribbonScale]);

  const progressFillStyle = useAnimatedStyle(() => ({
    width: `${Math.max(0, Math.min(100, progressAnim.value))}%`,
  }));

  const knobStyle = useAnimatedStyle(() => ({
    left: `${Math.max(0, Math.min(100, progressAnim.value))}%`,
  }));

  const ribbonAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: ribbonDrop.value }, { scale: ribbonScale.value }],
  }));

  const loadQuotes = useCallback(async () => {
    if (!savedBook?.id) {
      setQuotes([]);
      return;
    }
    const list = await dbGetQuotesForBook(savedBook.id);
    setQuotes(list);
  }, [savedBook?.id]);

  useEffect(() => {
    loadQuotes().catch(() => {});
  }, [loadQuotes]);

  if (!displayBook) {
    return (
      <View
        style={[
          styles.notFound,
          { backgroundColor: colors.bg, paddingTop: insets.top + 20 },
        ]}>
        <Ionicons name="book-outline" size={36} color={colors.textMuted} />
        <Text style={[styles.notFoundTitle, { color: colors.text }]}>Book not found</Text>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backPill, { backgroundColor: colors.primary }]}>
          <Text style={[styles.backPillText, { color: colors.onPrimary }]}>Go Back</Text>
        </Pressable>
      </View>
    );
  }

  const handleAddPreviewBook = async (status: BookStatus = 'to_read') => {
    if (!previewBook || addingToLibrary) return;
    setAddingToLibrary(true);
    try {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      await addOnlineBook(previewBook, status);
    } finally {
      setAddingToLibrary(false);
    }
  };

  const handleStatusChange = async (next: BookStatus) => {
    if (!savedBook) return;
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    await updateBookStatus(savedBook.id, next);
    if (next === 'finished') {
      triggerBookmarkDrop();
    }
  };

  const handleNudge = async (delta: number) => {
    if (!savedBook) return;
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    const nextRaw = Math.max(0, savedBook.currentPage + delta);
    const nextPage = savedBook.totalPages > 0 ? Math.min(nextRaw, savedBook.totalPages) : nextRaw;
    triggerBookmarkDrop();
    const res = await updateBookBookmark(savedBook.id, { currentPage: nextPage });
    if (res?.reachedEnd) {
      setFinishedModalVisible(true);
    }
  };

  const handleSaveBookmarkModal = async (payload: {
    currentPage: number;
    totalPages: number;
    bookmarkNote: string | null;
  }) => {
    if (!savedBook) return;
    setUpdateModalVisible(false);
    setFocusTotalEdit(false);
    triggerBookmarkDrop();
    const res = await updateBookBookmark(savedBook.id, payload);
    if (res?.reachedEnd) {
      setFinishedModalVisible(true);
    }
  };

  const handleConfirmFinished = async (rating: number | null) => {
    if (!savedBook) return;
    setFinishedModalVisible(false);
    await updateBookStatus(savedBook.id, 'finished');
    if (rating !== null) {
      await updateBookRating(savedBook.id, rating);
    }
    triggerBookmarkDrop();
  };

  const handleDeleteBook = () => {
    if (!savedBook) return;
    Alert.alert(
      'Remove Book',
      `Remove "${savedBook.title}" and its saved quotes from your library?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeBook(savedBook.id);
            router.back();
          },
        },
      ]
    );
  };

  const handleAddQuote = async () => {
    if (!savedBook) return;
    const content = quoteText.trim();
    if (!content) return;
    const parsedPage = parseInt(quotePageText.replace(/[^0-9]/g, ''), 10);
    const quote: BookQuote = {
      id: generateId('quote'),
      bookId: savedBook.id,
      content,
      pageNumber: Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : null,
      createdAt: new Date().toISOString(),
    };
    await dbAddQuote(quote);
    setQuotes((prev) => [quote, ...prev]);
    await refreshQuoteCount();
    setQuoteText('');
    setQuotePageText('');
    setQuoteModalVisible(false);
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
  };

  const handleDeleteQuote = (quoteId: string) => {
    Alert.alert('Delete Note', 'Remove this quote or note?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await dbDeleteQuote(quoteId);
          setQuotes((prev) => prev.filter((q) => q.id !== quoteId));
          await refreshQuoteCount();
        },
      },
    ]);
  };

  const metaLineParts: string[] = [];
  if (displayBook.publishedYear) metaLineParts.push(String(displayBook.publishedYear));
  if (displayBook.totalPages > 0) metaLineParts.push(`${displayBook.totalPages} pages`);

  const ribbonVisible = Boolean(
    savedBook &&
      (savedBook.currentPage > 0 ||
        savedBook.status === 'reading' ||
        savedBook.status === 'finished')
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: insets.bottom + 44 }}>
        {/* Blurred Cover Backdrop */}
        <View style={[styles.heroBackdrop, { paddingTop: insets.top + 10 }]}>
          {displayBook.coverUrl ? (
            <Image
              source={{ uri: displayBook.coverUrl }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              blurRadius={26}
            />
          ) : null}
          <LinearGradient
            colors={
              isDark
                ? ['rgba(15, 17, 16, 0.55)', 'rgba(15, 17, 16, 0.88)', colors.bg]
                : ['rgba(250, 248, 243, 0.55)', 'rgba(250, 248, 243, 0.88)', colors.bg]
            }
            locations={[0, 0.65, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* Top Navigation Actions */}
          <View style={styles.topActions}>
            <Pressable
              onPress={() => router.back()}
              style={({ pressed }) => [
                styles.circleBtn,
                {
                  backgroundColor: isDark ? 'rgba(23,27,25,0.82)' : 'rgba(255,255,255,0.86)',
                  borderColor: colors.border,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}>
              <Ionicons name="arrow-back" size={20} color={colors.text} />
            </Pressable>

            {!savedBook ? (
              <View style={[styles.previewBadge, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.previewBadgeText, { color: colors.primary }]}>Preview</Text>
              </View>
            ) : (
              <Pressable
                onPress={handleDeleteBook}
                style={({ pressed }) => [
                  styles.circleBtn,
                  {
                    backgroundColor: isDark ? 'rgba(22,25,24,0.75)' : 'rgba(255,255,255,0.82)',
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}>
                <Ionicons name="trash-outline" size={19} color={colors.textSecondary} />
              </Pressable>
            )}
          </View>

          {/* Hero Cover + Book Metadata */}
          <View style={styles.heroRow}>
            <View style={styles.coverContainer}>
              <BookCover
                uri={displayBook.coverUrl}
                title={displayBook.title}
                author={formatAuthors(displayBook.authors)}
                width={116}
                height={174}
                borderRadius={14}
              />
              {/* Animated Bookmark Ribbon */}
              {ribbonVisible && savedBook ? (
                <Animated.View
                  style={[
                    styles.bookmarkRibbon,
                    { backgroundColor: colors.primary },
                    ribbonAnimStyle,
                  ]}>
                  <Ionicons
                    name={savedBook.status === 'finished' ? 'checkmark' : 'bookmark'}
                    size={13}
                    color={colors.onPrimary}
                  />
                </Animated.View>
              ) : null}
            </View>

            <View style={styles.heroMeta}>
              <Text style={[styles.bookTitle, { color: colors.text }]}>{displayBook.title}</Text>
              <Text style={[styles.bookAuthor, { color: colors.primary }]}>
                {formatAuthors(displayBook.authors)}
              </Text>
              {metaLineParts.length > 0 ? (
                <Text style={[styles.bookSubMeta, { color: colors.textSecondary }]}>
                  {metaLineParts.join(' · ')}
                </Text>
              ) : null}
              {displayBook.genres.length > 0 ? (
                <View style={styles.genresWrap}>
                  {displayBook.genres.map((genre) => (
                    <View
                      key={genre}
                      style={[
                        styles.genrePill,
                        {
                          backgroundColor: colors.elevated,
                          borderColor: colors.border,
                        },
                      ]}>
                      <Text style={[styles.genrePillText, { color: colors.textSecondary }]}>
                        {genre}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
        </View>

        <View style={styles.body}>
          {!savedBook ? (
            /* Preview Actions (Not yet in library) */
            <View
              style={[
                styles.previewActionCard,
                { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
              ]}>
              <Pressable
                onPress={() => handleAddPreviewBook('to_read')}
                disabled={addingToLibrary}
                style={({ pressed }) => [
                  styles.updateCta,
                  {
                    backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                    opacity: addingToLibrary ? 0.8 : 1,
                  },
                ]}>
                {addingToLibrary ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <>
                    <Ionicons name="add-circle-outline" size={20} color={colors.onPrimary} />
                    <Text style={[styles.updateCtaText, { color: colors.onPrimary }]}>
                      Add to Reading List
                    </Text>
                  </>
                )}
              </Pressable>

              <View style={styles.previewSubRow}>
                <Pressable
                  onPress={() => handleAddPreviewBook('reading')}
                  disabled={addingToLibrary}
                  style={({ pressed }) => [
                    styles.previewSubBtn,
                    {
                      backgroundColor: colors.elevated,
                      borderColor: colors.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  <Ionicons name="book-outline" size={15} color={colors.primary} />
                  <Text style={[styles.previewSubText, { color: colors.text }]}>
                    Start Reading
                  </Text>
                </Pressable>

                <Pressable
                  onPress={() => handleAddPreviewBook('finished')}
                  disabled={addingToLibrary}
                  style={({ pressed }) => [
                    styles.previewSubBtn,
                    {
                      backgroundColor: colors.elevated,
                      borderColor: colors.border,
                      opacity: pressed ? 0.78 : 1,
                    },
                  ]}>
                  <Ionicons name="checkmark-circle-outline" size={15} color={colors.primary} />
                  <Text style={[styles.previewSubText, { color: colors.text }]}>
                    Mark Finished
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <>
              {/* Minimal Text-Underline Status Bar */}
              <View
                style={[
                  styles.statusTabRow,
                  { borderBottomColor: colors.border },
                ]}>
                {(
                  [
                    { key: 'to_read', label: 'Up Next' },
                    { key: 'reading', label: 'Reading' },
                    { key: 'finished', label: 'Finished' },
                  ] as const
                ).map((seg) => {
                  const active = savedBook.status === seg.key;
                  return (
                    <Pressable
                      key={seg.key}
                      onPress={() => handleStatusChange(seg.key)}
                      style={styles.statusTabBtn}>
                      <Text
                        style={[
                          styles.statusTabText,
                          {
                            color: active ? colors.text : colors.textSecondary,
                            fontFamily: active ? FONTS.bodySemiBold : FONTS.bodyRegular,
                          },
                        ]}>
                        {seg.label}
                      </Text>
                      <View
                        style={[
                          styles.statusUnderline,
                          { backgroundColor: active ? colors.primary : 'transparent' },
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>

              {/* Private 5-Star Rating Card */}
              <View
                style={[
                  styles.ratingCard,
                  { backgroundColor: colors.surface },
                ]}>
                <View>
                  <Text style={[styles.cardTitleSm, { color: colors.text }]}>Your Rating</Text>
                  <Text style={[styles.cardSubSm, { color: colors.textMuted }]}>
                    Private · only on your device
                  </Text>
                </View>
                <View style={styles.starsRow}>
                  {[1, 2, 3, 4, 5].map((star) => {
                    const filled = (savedBook.rating ?? 0) >= star;
                    return (
                      <Pressable
                        key={star}
                        hitSlop={6}
                        onPress={() => {
                          if (Platform.OS !== 'web') {
                            Haptics.selectionAsync().catch(() => {});
                          }
                          const next = savedBook.rating === star ? null : star;
                          updateBookRating(savedBook.id, next);
                        }}>
                        <Ionicons
                          name={filled ? 'star' : 'star-outline'}
                          size={22}
                          color={filled ? colors.star : colors.starInactive}
                        />
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              {/* Current Bookmark Card */}
              <View
                style={[
                  styles.bookmarkCard,
                  {
                    backgroundColor: colors.surface,
                  },
                ]}>
                <View style={styles.bookmarkHeader}>
                  <View style={styles.bookmarkHeaderLeft}>
                    <View style={[styles.bookmarkIconBox, { backgroundColor: colors.primaryMuted }]}>
                      <Ionicons name="bookmark-outline" size={18} color={colors.primary} />
                    </View>
                    <Text style={[styles.bookmarkHeading, { color: colors.text }]}>
                      Current Bookmark
                    </Text>
                  </View>
                  <Pressable
                    onPress={() => {
                      setFocusTotalEdit(true);
                      setUpdateModalVisible(true);
                    }}
                    hitSlop={8}
                    style={styles.editBtn}>
                    <Ionicons name="pencil-outline" size={14} color={colors.primary} />
                    <Text style={[styles.editBtnText, { color: colors.primary }]}>Edit</Text>
                  </Pressable>
                </View>

                <View style={styles.pageReadoutRow}>
                  <Text style={[styles.pageReadout, { color: colors.textSecondary }]}>
                    Page{' '}
                    <Text style={[styles.pageBigNum, { color: colors.text }]}>
                      {savedBook.currentPage}
                    </Text>
                    {savedBook.totalPages > 0 ? ` of ${savedBook.totalPages}` : ' (set total pages)'}
                  </Text>
                  <Text style={[styles.pctText, { color: colors.primary }]}>
                    {savedBook.totalPages > 0 ? `${pct}%` : '—'}
                  </Text>
                </View>

                {/* Animated Progress Bar */}
                <View style={styles.progressBarOuter}>
                  <View style={[styles.progressTrack, { backgroundColor: colors.elevated }]}>
                    <Animated.View
                      style={[
                        styles.progressFill,
                        { backgroundColor: colors.primary },
                        progressFillStyle,
                      ]}
                    />
                  </View>
                  {savedBook.totalPages > 0 ? (
                    <Animated.View
                      style={[
                        styles.progressKnob,
                        {
                          backgroundColor: colors.primary,
                          borderColor: colors.surface,
                        },
                        knobStyle,
                      ]}
                    />
                  ) : null}
                </View>

                {/* Quick Nudge Chips */}
                <View style={styles.nudgeRow}>
                  {QUICK_NUDGES.map((delta) => (
                    <Pressable
                      key={delta}
                      onPress={() => handleNudge(delta)}
                      style={({ pressed }) => [
                        styles.nudgeBtn,
                        {
                          backgroundColor: colors.elevated,
                          borderColor: colors.border,
                          opacity: pressed ? 0.72 : 1,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.nudgeBtnText,
                          { color: delta > 0 ? colors.primary : colors.textSecondary },
                        ]}>
                        {delta > 0 ? `+${delta}` : String(delta)}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                {/* Primary Update Page CTA */}
                <Pressable
                  onPress={() => {
                    setFocusTotalEdit(false);
                    setUpdateModalVisible(true);
                  }}
                  style={({ pressed }) => [
                    styles.updateCta,
                    {
                      backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                    },
                  ]}>
                  <Ionicons name="checkmark-circle-outline" size={19} color={colors.onPrimary} />
                  <Text style={[styles.updateCtaText, { color: colors.onPrimary }]}>
                    Update Page
                  </Text>
                </Pressable>

                {/* Optional Bookmark Place Note */}
                {savedBook.bookmarkNote ? (
                  <Pressable
                    onPress={() => {
                      setFocusTotalEdit(false);
                      setUpdateModalVisible(true);
                    }}
                    style={styles.bookmarkNoteRow}>
                    <Ionicons name="document-text-outline" size={15} color={colors.primary} />
                    <Text style={[styles.bookmarkNoteText, { color: colors.textSecondary }]}>
                      {savedBook.bookmarkNote}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </>
          )}

          {/* Synopsis */}
          {displayBook.synopsis ? (
            <View style={styles.synopsisBlock}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>Synopsis</Text>
              <Text
                style={[styles.synopsisText, { color: colors.textSecondary }]}
                numberOfLines={synopsisExpanded ? undefined : 5}>
                {displayBook.synopsis}
              </Text>
              {displayBook.synopsis.length > 220 ? (
                <Pressable onPress={() => setSynopsisExpanded((prev) => !prev)}>
                  <Text style={[styles.expandLink, { color: colors.primary }]}>
                    {synopsisExpanded ? 'Show less' : 'Read more'}
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Author & Book Info Card */}
          <View
            style={[
              styles.infoCard,
              { backgroundColor: colors.surface },
            ]}>
            <View style={[styles.infoAccentBar, { backgroundColor: colors.primary }]} />
            <View style={styles.infoInner}>
              <Text style={[styles.infoCardTitle, { color: colors.text }]}>
                Author & Book Info
              </Text>
              <View style={styles.infoGrid}>
                <View style={styles.infoCell}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Author</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {formatAuthors(displayBook.authors)}
                  </Text>
                </View>
                <View style={styles.infoCell}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Publisher</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {displayBook.publisher || 'Not listed'}
                  </Text>
                </View>
                <View style={styles.infoCell}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Pages</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {displayBook.totalPages > 0 ? `${displayBook.totalPages} pages` : 'Unknown'}
                  </Text>
                </View>
                <View style={styles.infoCell}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Published</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {formatPublishedDate(displayBook.publishedDate, displayBook.publishedYear)}
                  </Text>
                </View>
                <View style={styles.infoCell}>
                  <Text style={[styles.infoLabel, { color: colors.textMuted }]}>Language</Text>
                  <Text style={[styles.infoValue, { color: colors.text }]}>
                    {displayBook.language || 'English'}
                  </Text>
                </View>
                {displayBook.isbn ? (
                  <View style={styles.infoCell}>
                    <Text style={[styles.infoLabel, { color: colors.textMuted }]}>ISBN</Text>
                    <Text style={[styles.infoValue, { color: colors.text }]}>{displayBook.isbn}</Text>
                  </View>
                ) : null}
              </View>
            </View>
          </View>

          {/* Quotes & Notes Card (only for saved books) */}
          {savedBook ? (
            <View
              style={[
                styles.quotesCard,
                { backgroundColor: colors.surface },
              ]}>
              <View style={styles.quotesHeader}>
                <View style={styles.quotesTitleRow}>
                  <Text style={[styles.quoteGlyph, { color: colors.primary }]}>❞</Text>
                  <Text style={[styles.infoCardTitle, { color: colors.text }]}>
                    Quotes & Notes
                  </Text>
                </View>
                <Pressable
                  onPress={() => {
                    setQuoteText('');
                    setQuotePageText(savedBook.currentPage > 0 ? String(savedBook.currentPage) : '');
                    setQuoteModalVisible(true);
                  }}
                  hitSlop={8}>
                  <Text style={[styles.addQuoteLink, { color: colors.primary }]}>+ Add</Text>
                </Pressable>
              </View>

              {quotes.length === 0 ? (
                <Text style={[styles.emptyQuotesText, { color: colors.textMuted }]}>
                  Save memorable passages, thoughts, or chapter notes as you read.
                </Text>
              ) : (
                <View style={styles.quotesList}>
                  {quotes.map((q) => (
                    <View key={q.id} style={styles.quoteItem}>
                      <View
                        style={[
                          styles.quoteLine,
                          { backgroundColor: colors.borderStrong },
                        ]}
                      />
                      <View style={{ flex: 1, gap: 6 }}>
                        <Text style={[styles.quoteBody, { color: colors.text }]}>
                          “{q.content}”
                        </Text>
                        <View style={styles.quoteMetaRow}>
                          <Text style={[styles.quoteMeta, { color: colors.textMuted }]}>
                            {q.pageNumber ? `Page ${q.pageNumber} · ` : ''}
                            Saved {formatRelativeDate(q.createdAt)}
                          </Text>
                          <Pressable
                            onPress={() => handleDeleteQuote(q.id)}
                            hitSlop={8}>
                            <Ionicons
                              name="trash-outline"
                              size={14}
                              color={colors.textMuted}
                            />
                          </Pressable>
                        </View>
                      </View>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Modals */}
      <UpdatePageModal
        visible={updateModalVisible}
        book={savedBook ?? null}
        focusTotalPages={focusTotalEdit}
        onClose={() => {
          setUpdateModalVisible(false);
          setFocusTotalEdit(false);
        }}
        onSave={handleSaveBookmarkModal}
      />

      <FinishedBookModal
        visible={finishedModalVisible}
        book={savedBook ?? null}
        onDismiss={() => setFinishedModalVisible(false)}
        onConfirmFinished={handleConfirmFinished}
      />

      {/* Add Quote Modal */}
      <Modal
        visible={quoteModalVisible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setQuoteModalVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setQuoteModalVisible(false)}
          />
          <View
            style={[
              styles.quoteModalCard,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}>
            <View style={styles.quoteModalHeader}>
              <Text style={[styles.quoteModalTitle, { color: colors.text }]}>
                Add Quote or Note
              </Text>
              <Pressable
                onPress={() => setQuoteModalVisible(false)}
                style={[styles.closeSmall, { backgroundColor: colors.elevated }]}>
                <Ionicons name="close" size={16} color={colors.textSecondary} />
              </Pressable>
            </View>

            <TextInput
              value={quoteText}
              onChangeText={setQuoteText}
              placeholder="Write a favorite quote or reading note..."
              placeholderTextColor={colors.textMuted}
              multiline
              autoFocus
              textAlignVertical="top"
              style={[
                styles.quoteInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            <View style={styles.quotePageRow}>
              <Text style={[styles.quotePageLabel, { color: colors.textSecondary }]}>
                Page Number (optional)
              </Text>
              <TextInput
                value={quotePageText}
                onChangeText={setQuotePageText}
                keyboardType="number-pad"
                placeholder="e.g. 89"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.quotePageInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <Pressable
              disabled={!quoteText.trim()}
              onPress={handleAddQuote}
              style={[
                styles.saveQuoteBtn,
                {
                  backgroundColor: quoteText.trim() ? colors.primary : colors.elevated,
                },
              ]}>
              <Text
                style={[
                  styles.saveQuoteBtnText,
                  { color: quoteText.trim() ? colors.onPrimary : colors.textMuted },
                ]}>
                Save Quote
              </Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  notFoundTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 18,
  },
  backPill: {
    borderRadius: 999,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  backPillText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14,
  },
  heroBackdrop: {
    paddingHorizontal: LAYOUT.screenPaddingX,
    paddingBottom: 24,
    overflow: 'hidden',
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewBadge: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  previewBadgeText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 12,
  },
  previewActionCard: {
    borderRadius: 22,
    padding: 16,
    gap: 12,
  },
  previewSubRow: {
    flexDirection: 'row',
    gap: 10,
  },
  previewSubBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  previewSubText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
  },
  heroRow: {
    flexDirection: 'row',
    gap: 18,
    alignItems: 'flex-start',
  },
  coverContainer: {
    position: 'relative',
  },
  bookmarkRibbon: {
    position: 'absolute',
    top: -4,
    right: 10,
    width: 24,
    height: 32,
    borderBottomLeftRadius: 7,
    borderBottomRightRadius: 7,
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 6,
  },
  heroMeta: {
    flex: 1,
    gap: 6,
    paddingTop: 4,
  },
  bookTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: -0.3,
  },
  bookAuthor: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 15,
  },
  bookSubMeta: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
  },
  genresWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  genrePill: {
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  genrePillText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  body: {
    paddingHorizontal: LAYOUT.screenPaddingX,
    gap: 20,
  },
  statusTabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  statusTabBtn: {
    paddingBottom: 10,
    gap: 8,
  },
  statusTabText: {
    fontSize: 15,
  },
  statusUnderline: {
    height: 2.5,
    borderRadius: 2,
    width: '100%',
  },
  ratingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 20,
    paddingHorizontal: 18,
    paddingVertical: 15,
  },
  cardTitleSm: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
  },
  cardSubSm: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
    marginTop: 2,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  bookmarkCard: {
    borderRadius: 22,
    padding: 20,
    gap: 15,
  },
  bookmarkHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  bookmarkHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bookmarkIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookmarkHeading: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 17,
  },
  editBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  editBtnText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 13.5,
  },
  pageReadoutRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  pageReadout: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  pageBigNum: {
    fontFamily: FONTS.headingExtraBold,
    fontSize: 28,
  },
  pctText: {
    fontFamily: FONTS.headingBold,
    fontSize: 16,
  },
  progressBarOuter: {
    position: 'relative',
    justifyContent: 'center',
    height: 18,
  },
  progressTrack: {
    height: 5,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressKnob: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2,
    marginLeft: -7,
  },
  nudgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  nudgeBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
  },
  nudgeBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13.5,
  },
  updateCta: {
    borderRadius: 999,
    paddingVertical: 13.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  updateCtaText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 15,
  },
  bookmarkNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 2,
  },
  bookmarkNoteText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
    flex: 1,
  },
  synopsisBlock: {
    gap: 10,
    paddingHorizontal: 2,
  },
  sectionHeading: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 19,
  },
  synopsisText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 15,
    lineHeight: 24,
  },
  expandLink: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13.5,
  },
  infoCard: {
    flexDirection: 'row',
    borderRadius: 22,
    overflow: 'hidden',
  },
  infoAccentBar: {
    width: 3,
  },
  infoInner: {
    flex: 1,
    padding: 18,
    gap: 14,
  },
  infoCardTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
  },
  infoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
  },
  infoCell: {
    width: '50%',
    paddingRight: 10,
    gap: 3,
  },
  infoLabel: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
  },
  infoValue: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 14,
  },
  quotesCard: {
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  quotesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quotesTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  quoteGlyph: {
    fontSize: 22,
    lineHeight: 22,
  },
  addQuoteLink: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  emptyQuotesText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    lineHeight: 20,
  },
  quotesList: {
    gap: 16,
  },
  quoteItem: {
    flexDirection: 'row',
    gap: 12,
  },
  quoteLine: {
    width: 2,
    borderRadius: 2,
  },
  quoteBody: {
    fontFamily: FONTS.serifMedium,
    fontStyle: 'italic',
    fontSize: 14.5,
    lineHeight: 22,
  },
  quoteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quoteMeta: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  quoteModalCard: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  quoteModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  quoteModalTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 17,
  },
  closeSmall: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteInput: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: 1,
    padding: 13,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14.5,
  },
  quotePageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  quotePageLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  quotePageInput: {
    width: 110,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
    textAlign: 'center',
  },
  saveQuoteBtn: {
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  saveQuoteBtnText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14.5,
  },
});
