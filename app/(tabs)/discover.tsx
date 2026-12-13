import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/BookCover';
import { TAB_BAR_CLEARANCE } from '@/src/components/FloatingTabBar';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { getDiscoverRecommendations } from '@/src/services/geminiApi';
import { setPreviewBook } from '@/src/services/previewCache';
import { FONTS, LAYOUT } from '@/src/theme/colors';
import type { BookFormat, OnlineBookResult, RecommendedBook, TasteAlignment } from '@/src/types/book';
import { formatAuthors } from '@/src/utils/format';
import { DISCOVER_GENRES } from '@/src/utils/genres';

const ALIGNMENT_HELP: Record<TasteAlignment, string> = {
  my_taste: 'Matches pacing, prose, and themes from your top-rated reads.',
  fresh: 'Adjacent genres and new authors that still feel right at home.',
  different: 'Bold, acclaimed left-field picks outside your usual comfort zone.',
};

export default function DiscoverScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const {
    books,
    geminiApiKey,
    googleBooksApiKey,
    findExistingBook,
    addOnlineBook,
  } = useLibrary();

  const [format, setFormat] = useState<'any' | BookFormat>('any');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [alignment, setAlignment] = useState<TasteAlignment>('my_taste');
  const [vibe, setVibe] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [picks, setPicks] = useState<RecommendedBook[]>([]);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const [savingActionId, setSavingActionId] = useState<string | null>(null);

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre) ? prev.filter((g) => g !== genre) : [...prev, genre]
    );
  };

  const handleGetRecommendations = async () => {
    Keyboard.dismiss();
    if (!geminiApiKey) {
      setErrorMsg('Add your Gemini API key in Settings to generate AI book recommendations.');
      return;
    }

    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getDiscoverRecommendations({
        books,
        format,
        genres: selectedGenres,
        alignment,
        vibe,
        apiKey: geminiApiKey,
        googleBooksApiKey,
      });
      setPicks(res.picks);
      setUsedModel(res.model);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not fetch recommendations.');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenPreview = (book: OnlineBookResult) => {
    const existing = findExistingBook(book);
    if (existing) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setPreviewBook(book);
    router.push({ pathname: '/book/[id]', params: { id: book.externalId } });
  };

  const handleAction = async (book: OnlineBookResult, status: 'to_read' | 'finished') => {
    const existing = findExistingBook(book);
    if (existing && (status === 'to_read' || existing.status === 'finished')) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setSavingActionId(`${book.externalId}:${status}`);
    try {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      await addOnlineBook(book, status);
    } finally {
      setSavingActionId(null);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: insets.top + 14,
            paddingBottom: TAB_BAR_CLEARANCE + 12,
          },
        ]}>
        {/* Editorial Header */}
        <View style={styles.topBar}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.discoverTitle, { color: colors.text }]}>Discover</Text>
            <Text style={[styles.discoverSub, { color: colors.textSecondary }]}>
              AI book picks verified on Google Books
            </Text>
          </View>
          <Pressable
            onPress={() => router.push('/search')}
            hitSlop={6}
            style={({ pressed }) => [styles.searchBtn, { opacity: pressed ? 0.6 : 1 }]}>
            <Ionicons name="search-outline" size={23} color={colors.text} />
          </Pressable>
        </View>

        {/* Filter Card */}
        <View
          style={[
            styles.filterCard,
            { backgroundColor: colors.surface },
          ]}>
          {/* Format */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Format</Text>
            <View style={[styles.segmentBar, { backgroundColor: colors.inputBg }]}>
              {(
                [
                  { key: 'any', label: 'Any' },
                  { key: 'fiction', label: 'Fiction' },
                  { key: 'non_fiction', label: 'Non-Fiction' },
                ] as const
              ).map((item) => {
                const active = format === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setFormat(item.key)}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: colors.primary },
                    ]}>
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active ? colors.onPrimary : colors.textSecondary,
                          fontFamily: active ? FONTS.headingBold : FONTS.bodyMedium,
                        },
                      ]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Genre Multi-select */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Genre (optional — leave blank for any)
            </Text>
            <View style={styles.chipsWrap}>
              <Pressable
                onPress={() => setSelectedGenres([])}
                style={[
                  styles.genreChip,
                  {
                    backgroundColor:
                      selectedGenres.length === 0 ? colors.primary : colors.elevated,
                    borderColor:
                      selectedGenres.length === 0 ? colors.primary : colors.border,
                  },
                ]}>
                <Text
                  style={[
                    styles.genreChipText,
                    {
                      color:
                        selectedGenres.length === 0
                          ? colors.onPrimary
                          : colors.textSecondary,
                      fontFamily:
                        selectedGenres.length === 0
                          ? FONTS.headingSemiBold
                          : FONTS.bodyMedium,
                    },
                  ]}>
                  Any Genre
                </Text>
              </Pressable>

              {DISCOVER_GENRES.map((genre) => {
                const active = selectedGenres.includes(genre);
                return (
                  <Pressable
                    key={genre}
                    onPress={() => toggleGenre(genre)}
                    style={[
                      styles.genreChip,
                      {
                        backgroundColor: active ? colors.primary : colors.elevated,
                        borderColor: active ? colors.primary : colors.border,
                      },
                    ]}>
                    <Text
                      style={[
                        styles.genreChipText,
                        {
                          color: active ? colors.onPrimary : colors.textSecondary,
                          fontFamily: active ? FONTS.headingSemiBold : FONTS.bodyMedium,
                        },
                      ]}>
                      {genre}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Taste Alignment */}
          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>
              Taste Alignment
            </Text>
            <View style={[styles.segmentBar, { backgroundColor: colors.inputBg }]}>
              {(
                [
                  { key: 'my_taste', label: 'My Taste' },
                  { key: 'fresh', label: 'Fresh' },
                  { key: 'different', label: 'Different' },
                ] as const
              ).map((item) => {
                const active = alignment === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setAlignment(item.key)}
                    style={[
                      styles.segmentBtn,
                      active && { backgroundColor: colors.primary },
                    ]}>
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active ? colors.onPrimary : colors.textSecondary,
                          fontFamily: active ? FONTS.headingBold : FONTS.bodyMedium,
                        },
                      ]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={[styles.helperCaption, { color: colors.textMuted }]}>
              {ALIGNMENT_HELP[alignment]}
            </Text>
          </View>

          {/* Optional Vibe Input */}
          <TextInput
            value={vibe}
            onChangeText={setVibe}
            placeholder="Optional vibe... e.g. under 250 pages, twist ending"
            placeholderTextColor={colors.textMuted}
            returnKeyType="done"
            style={[
              styles.vibeInput,
              {
                backgroundColor: colors.inputBg,
                borderColor: colors.border,
                color: colors.text,
              },
            ]}
          />

          {/* Primary CTA */}
          <Pressable
            onPress={handleGetRecommendations}
            disabled={loading}
            style={({ pressed }) => [
              styles.ctaBtn,
              {
                backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                opacity: loading ? 0.85 : 1,
              },
            ]}>
            {loading ? (
              <>
                <ActivityIndicator size="small" color={colors.onPrimary} />
                <Text style={[styles.ctaText, { color: colors.onPrimary }]}>
                  Curating & verifying...
                </Text>
              </>
            ) : (
              <>
                <Ionicons name="sparkles-outline" size={18} color={colors.onPrimary} />
                <Text style={[styles.ctaText, { color: colors.onPrimary }]}>
                  Get Recommendations
                </Text>
              </>
            )}
          </Pressable>

          {!geminiApiKey ? (
            <Pressable
              onPress={() => router.push('/(tabs)/settings')}
              style={[
                styles.keyNotice,
                { backgroundColor: colors.primaryMuted, borderColor: colors.primaryBorder },
              ]}>
              <Ionicons name="key-outline" size={15} color={colors.primary} />
              <Text style={[styles.keyNoticeText, { color: colors.primary }]}>
                Add your Gemini API key in Settings to activate Discover
              </Text>
            </Pressable>
          ) : null}

          {errorMsg ? (
            <View
              style={[
                styles.errorBox,
                { backgroundColor: colors.dangerMuted, borderColor: colors.danger },
              ]}>
              <Text style={[styles.errorText, { color: colors.danger }]}>{errorMsg}</Text>
            </View>
          ) : null}
        </View>

        {/* Results */}
        {picks.length > 0 ? (
          <View style={styles.resultsSection}>
            <View style={styles.resultsHeader}>
              <Text style={[styles.resultsTitle, { color: colors.text }]}>
                Recommended For You
              </Text>
              <Text style={[styles.picksBadge, { color: colors.primary }]}>
                {picks.length} {picks.length === 1 ? 'pick' : 'picks'}
              </Text>
            </View>

            {picks.map((rec) => {
              const existing = findExistingBook(rec.book);
              const isAddingToRead = savingActionId === `${rec.book.externalId}:to_read`;
              const isMarkingRead = savingActionId === `${rec.book.externalId}:finished`;

              const metaParts: string[] = [];
              if (rec.book.publishedYear) metaParts.push(String(rec.book.publishedYear));
              if (rec.book.totalPages > 0) metaParts.push(`${rec.book.totalPages} pages`);
              if (rec.book.genres.length > 0) metaParts.push(...rec.book.genres.slice(0, 2));

              return (
                <View
                  key={rec.book.externalId}
                  style={[
                    styles.pickCard,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}>
                  <Pressable
                    onPress={() => handleOpenPreview(rec.book)}
                    style={({ pressed }) => [
                      styles.pickTopRow,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}>
                    <BookCover
                      uri={rec.book.coverUrl}
                      title={rec.book.title}
                      author={formatAuthors(rec.book.authors)}
                      width={76}
                      height={114}
                      borderRadius={12}
                      compact
                    />
                    <View style={styles.pickTopMeta}>
                      <Text style={[styles.pickTitle, { color: colors.text }]}>
                        {rec.book.title}
                      </Text>
                      <Text style={[styles.pickAuthor, { color: colors.textSecondary }]}>
                        {formatAuthors(rec.book.authors)}
                      </Text>
                      {metaParts.length > 0 ? (
                        <Text style={[styles.pickMetaLine, { color: colors.textMuted }]}>
                          {metaParts.join(' · ')}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>

                  <View
                    style={[
                      styles.whyBox,
                      {
                        backgroundColor: colors.primaryMuted,
                        borderColor: colors.primaryBorder,
                      },
                    ]}>
                    <Text style={[styles.whyText, { color: colors.text }]}>
                      <Text style={[styles.whyLabel, { color: colors.primary }]}>
                        Why this fits:{' '}
                      </Text>
                      {rec.whyFits}
                    </Text>
                  </View>

                  <View style={styles.pickActions}>
                    <Pressable
                      onPress={() => handleAction(rec.book, 'to_read')}
                      disabled={isAddingToRead}
                      style={[
                        styles.pickPrimaryBtn,
                        existing
                          ? {
                              backgroundColor: colors.elevated,
                              borderColor: colors.border,
                              borderWidth: 1,
                            }
                          : { backgroundColor: colors.primary },
                      ]}>
                      {isAddingToRead ? (
                        <ActivityIndicator size="small" color={colors.onPrimary} />
                      ) : (
                        <Text
                          style={[
                            styles.pickPrimaryText,
                            {
                              color: existing ? colors.textSecondary : colors.onPrimary,
                            },
                          ]}>
                          {existing ? 'In List ✓' : '+ To Read'}
                        </Text>
                      )}
                    </Pressable>

                    <Pressable
                      onPress={() => handleAction(rec.book, 'finished')}
                      disabled={isMarkingRead}
                      style={[
                        styles.pickSecondaryBtn,
                        {
                          backgroundColor: colors.elevated,
                          borderColor:
                            existing?.status === 'finished'
                              ? colors.primaryBorder
                              : colors.border,
                        },
                      ]}>
                      {isMarkingRead ? (
                        <ActivityIndicator size="small" color={colors.text} />
                      ) : (
                        <>
                          <Ionicons
                            name="checkmark"
                            size={15}
                            color={
                              existing?.status === 'finished'
                                ? colors.primary
                                : colors.text
                            }
                          />
                          <Text
                            style={[
                              styles.pickSecondaryText,
                              {
                                color:
                                  existing?.status === 'finished'
                                    ? colors.primary
                                    : colors.text,
                              },
                            ]}>
                            {existing?.status === 'finished' ? 'Finished' : 'Read It'}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>
                </View>
              );
            })}

            {usedModel ? (
              <Text style={[styles.modelFoot, { color: colors.textMuted }]}>
                Curated with {usedModel} · Verified via Google Books & Open Library
              </Text>
            ) : null}
          </View>
        ) : null}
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
    gap: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  searchBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  discoverTitle: {
    fontFamily: FONTS.serifBold,
    fontSize: 31,
    letterSpacing: -0.5,
  },
  discoverSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    marginTop: 2,
  },
  filterCard: {
    borderRadius: 24,
    padding: 20,
    gap: 18,
  },
  fieldGroup: {
    gap: 9,
  },
  fieldLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
  },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 999,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentText: {
    fontSize: 13,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreChip: {
    borderRadius: 999,
    paddingHorizontal: 13,
    paddingVertical: 7.5,
  },
  genreChipText: {
    fontSize: 12.5,
  },
  helperCaption: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12.5,
    lineHeight: 18,
  },
  vibeInput: {
    borderRadius: 16,
    paddingHorizontal: 15,
    paddingVertical: 13,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  ctaBtn: {
    borderRadius: 999,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 15,
  },
  keyNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  keyNoticeText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    flex: 1,
  },
  errorBox: {
    borderRadius: 14,
    padding: 13,
  },
  errorText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
    lineHeight: 18,
  },
  resultsSection: {
    gap: 16,
    marginTop: 4,
  },
  resultsHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  resultsTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 22,
  },
  picksBadge: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
  pickCard: {
    borderRadius: 22,
    padding: 18,
    gap: 14,
  },
  pickTopRow: {
    flexDirection: 'row',
    gap: 15,
  },
  pickTopMeta: {
    flex: 1,
    justifyContent: 'space-between',
    paddingVertical: 2,
    gap: 4,
  },
  pickTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
    lineHeight: 23,
  },
  pickAuthor: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  pickMetaLine: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12.5,
    marginTop: 4,
  },
  whyBox: {
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  whyLabel: {
    fontFamily: FONTS.bodySemiBold,
  },
  whyText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    lineHeight: 20,
  },
  pickActions: {
    flexDirection: 'row',
    gap: 10,
  },
  pickPrimaryBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 11.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pickPrimaryText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  pickSecondaryBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 11.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pickSecondaryText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  modelFoot: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 11.5,
    textAlign: 'center',
    marginTop: 2,
  },
});
