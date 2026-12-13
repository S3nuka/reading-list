import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';
import type { Book } from '@/src/types/book';
import { computeProgressPercent } from '@/src/utils/format';

interface UpdatePageModalProps {
  visible: boolean;
  book: Book | null;
  focusTotalPages?: boolean;
  onClose: () => void;
  onSave: (payload: {
    currentPage: number;
    totalPages: number;
    bookmarkNote: string | null;
  }) => void;
}

const NUDGES = [-10, -5, +10, +25, +50];

export function UpdatePageModal({
  visible,
  book,
  focusTotalPages = false,
  onClose,
  onSave,
}: UpdatePageModalProps) {
  const { colors } = useAppTheme();
  const [pageText, setPageText] = useState('0');
  const [totalText, setTotalText] = useState('0');
  const [noteText, setNoteText] = useState('');
  const [showTotalEdit, setShowTotalEdit] = useState(false);

  useEffect(() => {
    if (visible && book) {
      setPageText(String(book.currentPage ?? 0));
      setTotalText(String(book.totalPages ?? 0));
      setNoteText(book.bookmarkNote ?? '');
      setShowTotalEdit(focusTotalPages || book.totalPages <= 0);
    }
  }, [visible, book, focusTotalPages]);

  if (!book) return null;

  const parsedPage = Math.max(0, parseInt(pageText.replace(/[^0-9]/g, ''), 10) || 0);
  const parsedTotal = Math.max(0, parseInt(totalText.replace(/[^0-9]/g, ''), 10) || 0);
  const effectivePage = parsedTotal > 0 ? Math.min(parsedPage, parsedTotal) : parsedPage;
  const pct = computeProgressPercent(effectivePage, parsedTotal);

  const applyNudge = (delta: number) => {
    if (Platform.OS !== 'web') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    }
    const next = Math.max(0, parsedPage + delta);
    const clamped = parsedTotal > 0 ? Math.min(next, parsedTotal) : next;
    setPageText(String(clamped));
  };

  const handleSave = () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    }
    onSave({
      currentPage: effectivePage,
      totalPages: parsedTotal,
      bookmarkNote: noteText.trim() ? noteText.trim() : null,
    });
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.card,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={[styles.iconBadge, { backgroundColor: colors.primaryMuted }]}>
                <Ionicons name="bookmark" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>
                  Update Bookmark
                </Text>
                <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                  {book.title}
                </Text>
              </View>
            </View>
            <Pressable
              onPress={onClose}
              hitSlop={10}
              style={[styles.closeBtn, { backgroundColor: colors.elevated }]}>
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <View style={styles.pageRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Current Page</Text>
              <TextInput
                value={pageText}
                onChangeText={setPageText}
                keyboardType="number-pad"
                selectTextOnFocus
                autoFocus={!focusTotalPages}
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.pageInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.primaryBorder,
                    color: colors.text,
                  },
                ]}
              />
            </View>

            <View style={styles.pctBox}>
              <Text style={[styles.pctValue, { color: colors.primary }]}>
                {parsedTotal > 0 ? `${pct}%` : '—'}
              </Text>
              <Text style={[styles.pctSub, { color: colors.textMuted }]}>
                {parsedTotal > 0 ? `of ${parsedTotal}p` : 'No total'}
              </Text>
            </View>
          </View>

          <View style={styles.nudgeRow}>
            {NUDGES.map((delta) => (
              <Pressable
                key={delta}
                onPress={() => applyNudge(delta)}
                style={({ pressed }) => [
                  styles.nudgeChip,
                  {
                    backgroundColor: colors.elevated,
                    borderColor: colors.border,
                    opacity: pressed ? 0.75 : 1,
                  },
                ]}>
                <Text
                  style={[
                    styles.nudgeText,
                    { color: delta > 0 ? colors.primary : colors.textSecondary },
                  ]}>
                  {delta > 0 ? `+${delta}` : String(delta)}
                </Text>
              </Pressable>
            ))}
          </View>

          {showTotalEdit ? (
            <View style={styles.fieldGroup}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Total Pages (Your Edition)
              </Text>
              <TextInput
                value={totalText}
                onChangeText={setTotalText}
                keyboardType="number-pad"
                selectTextOnFocus
                autoFocus={focusTotalPages}
                placeholder="e.g. 476"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.textInput,
                  {
                    backgroundColor: colors.inputBg,
                    borderColor: colors.border,
                    color: colors.text,
                  },
                ]}
              />
            </View>
          ) : (
            <Pressable
              onPress={() => setShowTotalEdit(true)}
              style={styles.editionLink}>
              <Ionicons name="create-outline" size={14} color={colors.primary} />
              <Text style={[styles.editionLinkText, { color: colors.primary }]}>
                Edit total pages ({parsedTotal} pages)
              </Text>
            </Pressable>
          )}

          <View style={styles.fieldGroup}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              Bookmark Place Note (Optional)
            </Text>
            <TextInput
              value={noteText}
              onChangeText={setNoteText}
              placeholder="e.g. Ch. 11 — First contact at the airlock"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.textInput,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>

          <View style={styles.actions}>
            {parsedTotal > 0 && effectivePage < parsedTotal ? (
              <Pressable
                onPress={() => setPageText(String(parsedTotal))}
                style={({ pressed }) => [
                  styles.secondaryBtn,
                  {
                    backgroundColor: colors.elevated,
                    borderColor: colors.border,
                    opacity: pressed ? 0.8 : 1,
                  },
                ]}>
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                  Last Page
                </Text>
              </Pressable>
            ) : null}
            <Pressable
              onPress={handleSave}
              style={({ pressed }) => [
                styles.primaryBtn,
                {
                  backgroundColor: pressed ? colors.primaryPressed : colors.primary,
                },
              ]}>
              <Ionicons name="checkmark-circle-outline" size={18} color={colors.onPrimary} />
              <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                Save Bookmark
              </Text>
            </Pressable>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 20,
    gap: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  iconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FONTS.headingBold,
    fontSize: 17,
  },
  subtitle: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13,
    marginTop: 1,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
  },
  label: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
    marginBottom: 6,
  },
  pageInput: {
    borderRadius: 14,
    borderWidth: 1.5,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontFamily: FONTS.headingBold,
    fontSize: 24,
  },
  pctBox: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingBottom: 6,
    minWidth: 72,
  },
  pctValue: {
    fontFamily: FONTS.headingBold,
    fontSize: 22,
  },
  pctSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
  },
  nudgeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  nudgeChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  nudgeText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 13,
  },
  editionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
  },
  editionLinkText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 13,
  },
  fieldGroup: {
    gap: 2,
  },
  textInput: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 2,
  },
  secondaryBtn: {
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 14,
  },
  primaryBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryBtnText: {
    fontFamily: FONTS.headingBold,
    fontSize: 14,
  },
});
