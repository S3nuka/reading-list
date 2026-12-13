import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { BookCover } from '@/src/components/BookCover';
import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';
import type { Book } from '@/src/types/book';
import { formatAuthors } from '@/src/utils/format';

interface FinishedBookModalProps {
  visible: boolean;
  book: Book | null;
  onDismiss: () => void;
  onConfirmFinished: (rating: number | null) => void;
}

export function FinishedBookModal({
  visible,
  book,
  onDismiss,
  onConfirmFinished,
}: FinishedBookModalProps) {
  const { colors } = useAppTheme();
  const [selectedRating, setSelectedRating] = useState<number | null>(null);

  useEffect(() => {
    if (visible && book) {
      setSelectedRating(book.rating);
    }
  }, [visible, book]);

  if (!book) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onDismiss}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onDismiss} />
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
          ]}>
          <View style={[styles.badge, { backgroundColor: colors.primaryMuted }]}>
            <Ionicons name="checkmark-circle" size={26} color={colors.primary} />
          </View>

          <Text style={[styles.title, { color: colors.text }]}>
            Finished Book!
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
            You reached the final page of {book.title}. Move it to Finished?
          </Text>

          <View
            style={[
              styles.bookPreview,
              { backgroundColor: colors.elevated, borderColor: colors.border },
            ]}>
            <BookCover
              uri={book.coverUrl}
              title={book.title}
              author={formatAuthors(book.authors)}
              width={48}
              height={72}
              borderRadius={8}
              compact
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.bookTitle, { color: colors.text }]} numberOfLines={2}>
                {book.title}
              </Text>
              <Text style={[styles.bookAuthor, { color: colors.textSecondary }]} numberOfLines={1}>
                {formatAuthors(book.authors)}
              </Text>
              {book.totalPages > 0 ? (
                <Text style={[styles.bookPages, { color: colors.primary }]}>
                  {book.totalPages} / {book.totalPages} pages · 100%
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.ratingBlock}>
            <Text style={[styles.ratingLabel, { color: colors.textSecondary }]}>
              Quick private rating (optional)
            </Text>
            <View style={styles.starsRow}>
              {[1, 2, 3, 4, 5].map((star) => {
                const active = (selectedRating ?? 0) >= star;
                return (
                  <Pressable
                    key={star}
                    hitSlop={6}
                    onPress={() => {
                      if (Platform.OS !== 'web') {
                        Haptics.selectionAsync().catch(() => {});
                      }
                      setSelectedRating((prev) => (prev === star ? null : star));
                    }}>
                    <Ionicons
                      name={active ? 'star' : 'star-outline'}
                      size={28}
                      color={active ? colors.star : colors.starInactive}
                    />
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.actions}>
            <Pressable
              onPress={onDismiss}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.elevated, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryText, { color: colors.textSecondary }]}>
                Keep Reading
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (Platform.OS !== 'web') {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                }
                onConfirmFinished(selectedRating);
              }}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
              <Text style={[styles.primaryText, { color: colors.onPrimary }]}>
                Move to Finished
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: 22,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    alignItems: 'center',
    gap: 14,
  },
  badge: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: 21,
  },
  subtitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  bookPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: '100%',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  bookTitle: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
  },
  bookAuthor: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
    marginTop: 2,
  },
  bookPages: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 12,
    marginTop: 4,
  },
  ratingBlock: {
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  ratingLabel: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  starsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
  },
  secondaryText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
  },
  primaryBtn: {
    flex: 1.25,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  primaryText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14,
  },
});
