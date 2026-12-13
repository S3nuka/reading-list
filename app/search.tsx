import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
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

import { AddManualBookModal } from '@/src/components/AddManualBookModal';
import { BookCover } from '@/src/components/BookCover';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { searchBooksOnline } from '@/src/services/booksApi';
import { setPreviewBook } from '@/src/services/previewCache';
import { FONTS, LAYOUT } from '@/src/theme/colors';
import type { OnlineBookResult } from '@/src/types/book';
import { formatAuthors } from '@/src/utils/format';

const SUGGESTED_QUERIES = ['Project Hail Mary', 'Dune', 'Donna Tartt', 'Atomic Habits', 'Sci-Fi'];

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useAppTheme();
  const {
    googleBooksApiKey,
    recentSearches,
    findExistingBook,
    addOnlineBook,
    addManualBook,
    addRecentSearch,
    removeRecentSearch,
    clearRecentSearches,
  } = useLibrary();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<OnlineBookResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [manualModalVisible, setManualModalVisible] = useState(false);

  const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      setErrorMsg(null);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setErrorMsg(null);
      try {
        const items = await searchBooksOnline(trimmed, googleBooksApiKey, controller.signal);
        if (!controller.signal.aborted) {
          setResults(items);
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg(err instanceof Error ? err.message : 'Could not reach book search.');
          setResults([]);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 340);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, googleBooksApiKey]);

  const handleAddResult = async (item: OnlineBookResult) => {
    const existing = findExistingBook(item);
    if (existing) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setAddingId(item.externalId);
    try {
      if (Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
      await addOnlineBook(item, 'to_read');
      if (query.trim().length >= 2) {
        await addRecentSearch(query.trim());
      }
    } finally {
      setAddingId(null);
    }
  };

  const handleOpenBookDetails = (item: OnlineBookResult) => {
    const existing = findExistingBook(item);
    if (query.trim().length >= 2) {
      addRecentSearch(query.trim()).catch(() => {});
    }
    if (existing) {
      router.push(`/book/${existing.id}`);
      return;
    }
    setPreviewBook(item);
    router.push({
      pathname: '/book/[id]',
      params: { id: item.externalId },
    });
  };

  const handleTapChip = (term: string) => {
    setQuery(term);
    inputRef.current?.focus();
  };

  const hasQuery = query.trim().length >= 2;
  const chipsToShow = recentSearches.length > 0 ? recentSearches : SUGGESTED_QUERIES;

  return (
    <View style={[styles.container, { backgroundColor: colors.bg }]}>
      {/* Search Header */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <View
          style={[
            styles.inputShell,
            {
              backgroundColor: colors.surface,
            },
          ]}>
          <Ionicons name="search-outline" size={19} color={colors.textSecondary} />
          <TextInput
            ref={inputRef}
            value={query}
            onChangeText={setQuery}
            autoFocus
            returnKeyType="search"
            onSubmitEditing={() => {
              if (query.trim().length >= 2) {
                addRecentSearch(query.trim()).catch(() => {});
              }
              Keyboard.dismiss();
            }}
            placeholder="Search books, authors, or ISBN..."
            placeholderTextColor={colors.textMuted}
            style={[styles.input, { color: colors.text }]}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              hitSlop={8}
              style={[styles.clearCircle, { backgroundColor: colors.elevated }]}>
              <Ionicons name="close" size={14} color={colors.textSecondary} />
            </Pressable>
          ) : null}
        </View>

        <Pressable onPress={() => router.back()} hitSlop={8} style={styles.cancelBtn}>
          <Text style={[styles.cancelText, { color: colors.primary }]}>Cancel</Text>
        </Pressable>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: insets.bottom + 36 },
        ]}>
        {/* Live Results */}
        {hasQuery ? (
          <View style={styles.resultsList}>
            {searching ? (
              <View style={styles.statusRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={[styles.statusText, { color: colors.textSecondary }]}>
                  Searching books...
                </Text>
              </View>
            ) : errorMsg ? (
              <View style={styles.statusRow}>
                <Ionicons name="cloud-offline-outline" size={18} color={colors.danger} />
                <Text style={[styles.statusText, { color: colors.textSecondary }]}>
                  {errorMsg}
                </Text>
              </View>
            ) : results.length === 0 ? (
              <View style={styles.statusRow}>
                <Ionicons name="book-outline" size={18} color={colors.textMuted} />
                <Text style={[styles.statusText, { color: colors.textSecondary }]}>
                  No matches found for “{query.trim()}”.
                </Text>
              </View>
            ) : (
              results.map((item, idx) => {
                const existing = findExistingBook(item);
                const isAdding = addingId === item.externalId;
                const metaParts: string[] = [];
                if (item.publishedYear) metaParts.push(String(item.publishedYear));
                if (item.totalPages > 0) metaParts.push(`${item.totalPages}p`);
                if (item.genres[0]) metaParts.push(item.genres[0]);

                return (
                  <View
                    key={item.externalId}
                    style={[
                      styles.resultRow,
                      idx > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
                    ]}>
                    <Pressable
                      onPress={() => handleOpenBookDetails(item)}
                      style={({ pressed }) => [
                        styles.resultTapArea,
                        { opacity: pressed ? 0.75 : 1 },
                      ]}>
                      <BookCover
                        uri={item.coverUrl}
                        title={item.title}
                        author={formatAuthors(item.authors)}
                        width={52}
                        height={78}
                        borderRadius={8}
                        compact
                      />
                      <View style={styles.resultInfo}>
                        <Text style={[styles.resultTitle, { color: colors.text }]} numberOfLines={2}>
                          {item.title}
                        </Text>
                        <Text
                          style={[styles.resultAuthor, { color: colors.textSecondary }]}
                          numberOfLines={1}>
                          {formatAuthors(item.authors)}
                        </Text>
                        {metaParts.length > 0 ? (
                          <Text style={[styles.resultMetaText, { color: colors.textMuted }]} numberOfLines={1}>
                            {metaParts.join(' · ')}
                          </Text>
                        ) : null}
                      </View>
                    </Pressable>

                    <Pressable
                      onPress={() => handleAddResult(item)}
                      disabled={isAdding}
                      style={[
                        styles.addPill,
                        existing
                          ? { backgroundColor: colors.elevated }
                          : { backgroundColor: colors.primaryMuted },
                      ]}>
                      {isAdding ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : existing ? (
                        <Text style={[styles.inListText, { color: colors.textSecondary }]}>
                          In List
                        </Text>
                      ) : (
                        <Text style={[styles.addPillText, { color: colors.primary }]}>
                          + Add
                        </Text>
                      )}
                    </Pressable>
                  </View>
                );
              })
            )}

            {/* Manual Fallback Footer */}
            <Pressable
              onPress={() => setManualModalVisible(true)}
              style={[
                styles.manualFooter,
                { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
              ]}>
              <Text style={[styles.manualFooterText, { color: colors.primary }]}>
                + Can't find it? Add Book Manually
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => setManualModalVisible(true)}
            style={[
              styles.manualPromptCard,
              { backgroundColor: colors.surface },
            ]}>
            <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.manualPromptTitle, { color: colors.text }]}>
                Add Book Manually
              </Text>
              <Text style={[styles.manualPromptSub, { color: colors.textSecondary }]}>
                Enter a custom title, edition, or page count
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        )}

        {/* Recent / Suggested Searches */}
        <View style={styles.recentSection}>
          <View style={styles.recentHeader}>
            <Text style={[styles.recentHeading, { color: colors.textMuted }]}>
              {recentSearches.length > 0 ? 'RECENT SEARCHES' : 'TRY SEARCHING'}
            </Text>
            {recentSearches.length > 0 ? (
              <Pressable onPress={() => clearRecentSearches()}>
                <Text style={[styles.clearAllText, { color: colors.textSecondary }]}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.chipsWrap}>
            {chipsToShow.map((term) => (
              <Pressable
                key={term}
                onPress={() => handleTapChip(term)}
                onLongPress={() => {
                  if (recentSearches.includes(term)) {
                    removeRecentSearch(term);
                  }
                }}
                style={({ pressed }) => [
                  styles.recentChip,
                  {
                    backgroundColor: colors.surface,
                    opacity: pressed ? 0.72 : 1,
                  },
                ]}>
                <Text style={[styles.recentChipText, { color: colors.text }]}>{term}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      <AddManualBookModal
        visible={manualModalVisible}
        initialTitle={query.trim()}
        onClose={() => setManualModalVisible(false)}
        onSubmit={async (input) => {
          const created = await addManualBook(input);
          router.replace(`/book/${created.id}`);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: LAYOUT.screenPaddingX,
    paddingBottom: 14,
    gap: 12,
  },
  inputShell: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 16,
    height: 48,
    gap: 10,
  },
  input: {
    flex: 1,
    fontFamily: FONTS.bodyRegular,
    fontSize: 15,
    paddingVertical: 0,
  },
  clearCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtn: {
    paddingVertical: 6,
  },
  cancelText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 15,
  },
  scrollContent: {
    paddingHorizontal: LAYOUT.screenPaddingX,
    gap: 22,
  },
  resultsList: {
    gap: 0,
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 28,
    paddingHorizontal: 16,
  },
  statusText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 14,
  },
  resultTapArea: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resultInfo: {
    flex: 1,
    gap: 4,
  },
  resultTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 16,
    lineHeight: 21,
  },
  resultAuthor: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
  },
  resultMetaText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
    marginTop: 1,
  },
  addPill: {
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    minWidth: 70,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addPillText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 13,
  },
  inListText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
  },
  manualFooter: {
    paddingVertical: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  manualFooterText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  manualPromptCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    borderRadius: 20,
    padding: 16,
  },
  manualPromptTitle: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14.5,
  },
  manualPromptSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12.5,
    marginTop: 2,
  },
  recentSection: {
    gap: 12,
  },
  recentHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  recentHeading: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 11.5,
    letterSpacing: 1.3,
  },
  clearAllText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  recentChip: {
    borderRadius: 999,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  recentChipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13.5,
  },
});
