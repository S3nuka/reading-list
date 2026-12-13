import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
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

import type { ManualBookInput } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { FONTS } from '@/src/theme/colors';
import type { BookFormat, BookStatus } from '@/src/types/book';
import { CORE_GENRES } from '@/src/utils/genres';

interface AddManualBookModalProps {
  visible: boolean;
  initialTitle?: string;
  onClose: () => void;
  onSubmit: (input: ManualBookInput) => Promise<void> | void;
}

export function AddManualBookModal({
  visible,
  initialTitle = '',
  onClose,
  onSubmit,
}: AddManualBookModalProps) {
  const { colors } = useAppTheme();
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [pages, setPages] = useState('');
  const [year, setYear] = useState('');
  const [status, setStatus] = useState<BookStatus>('to_read');
  const [format, setFormat] = useState<BookFormat>('fiction');
  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [synopsis, setSynopsis] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (visible) {
      setTitle(initialTitle);
      setAuthor('');
      setPages('');
      setYear('');
      setStatus('to_read');
      setFormat('fiction');
      setSelectedGenres([]);
      setSynopsis('');
      setCoverUrl('');
      setSubmitting(false);
    }
  }, [visible, initialTitle]);

  const toggleGenre = (genre: string) => {
    setSelectedGenres((prev) =>
      prev.includes(genre)
        ? prev.filter((g) => g !== genre)
        : prev.length < 3
        ? [...prev, genre]
        : [...prev.slice(1), genre]
    );
  };

  const canSubmit = title.trim().length > 0 && !submitting;

  const handleSave = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    try {
      const parsedPages = parseInt(pages.replace(/[^0-9]/g, ''), 10) || 0;
      const parsedYear = parseInt(year.replace(/[^0-9]/g, ''), 10);
      await onSubmit({
        title: title.trim(),
        author: author.trim(),
        totalPages: parsedPages,
        publishedYear: parsedYear >= 1400 && parsedYear <= 2100 ? parsedYear : null,
        genres: selectedGenres.length > 0 ? selectedGenres : [format === 'fiction' ? 'Fiction' : 'Non-Fiction'],
        format,
        status,
        synopsis: synopsis.trim() || null,
        coverUrl: coverUrl.trim() || null,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}>
          <View style={styles.header}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>
              Add Book Manually
            </Text>
            <Pressable
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.elevated }]}>
              <Ionicons name="close" size={18} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.scrollContent}>
            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Title *</Text>
              <TextInput
                value={title}
                onChangeText={setTitle}
                placeholder="Book title"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Author</Text>
              <TextInput
                value={author}
                onChangeText={setAuthor}
                placeholder="Author name"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>

            <View style={styles.twoCol}>
              <View style={[styles.group, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Total Pages</Text>
                <TextInput
                  value={pages}
                  onChangeText={setPages}
                  keyboardType="number-pad"
                  placeholder="e.g. 384"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                  ]}
                />
              </View>
              <View style={[styles.group, { flex: 1 }]}>
                <Text style={[styles.label, { color: colors.textSecondary }]}>Year</Text>
                <TextInput
                  value={year}
                  onChangeText={setYear}
                  keyboardType="number-pad"
                  placeholder="e.g. 2024"
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                  ]}
                />
              </View>
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Shelf</Text>
              <View style={[styles.segmentBar, { backgroundColor: colors.elevated }]}>
                {(
                  [
                    { key: 'to_read', label: 'To Read' },
                    { key: 'reading', label: 'Reading' },
                    { key: 'finished', label: 'Finished' },
                  ] as const
                ).map((item) => {
                  const active = status === item.key;
                  return (
                    <Pressable
                      key={item.key}
                      onPress={() => setStatus(item.key)}
                      style={[
                        styles.segmentItem,
                        active && { backgroundColor: colors.primary },
                      ]}>
                      <Text
                        style={[
                          styles.segmentText,
                          { color: active ? colors.onPrimary : colors.textSecondary },
                        ]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>Format</Text>
              <View style={[styles.segmentBar, { backgroundColor: colors.elevated }]}>
                {(
                  [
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
                        styles.segmentItem,
                        active && { backgroundColor: colors.primary },
                      ]}>
                      <Text
                        style={[
                          styles.segmentText,
                          { color: active ? colors.onPrimary : colors.textSecondary },
                        ]}>
                        {item.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Genres (up to 3)
              </Text>
              <View style={styles.chipsWrap}>
                {CORE_GENRES.slice(0, 12).map((genre) => {
                  const active = selectedGenres.includes(genre);
                  return (
                    <Pressable
                      key={genre}
                      onPress={() => toggleGenre(genre)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primary : colors.elevated,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}>
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.onPrimary : colors.textSecondary },
                        ]}>
                        {genre}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Synopsis (Optional)
              </Text>
              <TextInput
                value={synopsis}
                onChangeText={setSynopsis}
                placeholder="Short summary or why you want to read it..."
                placeholderTextColor={colors.textMuted}
                multiline
                numberOfLines={3}
                textAlignVertical="top"
                style={[
                  styles.input,
                  styles.multiline,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>

            <View style={styles.group}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>
                Cover Image URL (Optional)
              </Text>
              <TextInput
                value={coverUrl}
                onChangeText={setCoverUrl}
                placeholder="https://..."
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[
                  styles.input,
                  { backgroundColor: colors.inputBg, borderColor: colors.border, color: colors.text },
                ]}
              />
            </View>
          </ScrollView>

          <Pressable
            disabled={!canSubmit}
            onPress={handleSave}
            style={({ pressed }) => [
              styles.saveBtn,
              {
                backgroundColor: !canSubmit
                  ? colors.elevated
                  : pressed
                  ? colors.primaryPressed
                  : colors.primary,
              },
            ]}>
            <Ionicons
              name="add-circle-outline"
              size={19}
              color={canSubmit ? colors.onPrimary : colors.textMuted}
            />
            <Text
              style={[
                styles.saveBtnText,
                { color: canSubmit ? colors.onPrimary : colors.textMuted },
              ]}>
              {submitting ? 'Saving...' : 'Add to Library'}
            </Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '88%',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 24,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  headerTitle: {
    fontFamily: FONTS.headingBold,
    fontSize: 19,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    gap: 14,
    paddingBottom: 16,
  },
  group: {
    gap: 6,
  },
  twoCol: {
    flexDirection: 'row',
    gap: 12,
  },
  label: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  input: {
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
  },
  multiline: {
    minHeight: 82,
  },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 14,
    padding: 4,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    borderRadius: 10,
    paddingVertical: 9,
    alignItems: 'center',
  },
  segmentText: {
    fontFamily: FONTS.headingSemiBold,
    fontSize: 13,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12,
  },
  saveBtn: {
    marginTop: 8,
    borderRadius: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveBtnText: {
    fontFamily: FONTS.headingBold,
    fontSize: 15,
  },
});
