import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_CLEARANCE } from '@/src/components/FloatingTabBar';
import { useLibrary } from '@/src/context/LibraryContext';
import { useAppTheme } from '@/src/context/ThemeContext';
import { exportLibraryToJson, pickAndParseBackupJson } from '@/src/services/backup';
import { testGeminiConnection } from '@/src/services/geminiApi';
import { FONTS, LAYOUT } from '@/src/theme/colors';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { colors, mode, setThemeMode } = useAppTheme();
  const {
    books,
    quoteCount,
    geminiApiKey,
    savedGeminiApiKey,
    isGeminiKeyFromEnv,
    googleBooksApiKey,
    saveGeminiApiKey,
    saveGoogleBooksApiKey,
    loadSampleBooks,
    clearAllData,
    restoreBackup,
  } = useLibrary();

  const [geminiInput, setGeminiInput] = useState(savedGeminiApiKey);
  const [showGemini, setShowGemini] = useState(false);
  const [testingGemini, setTestingGemini] = useState(false);
  const [geminiStatus, setGeminiStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const [gbInput, setGbInput] = useState(googleBooksApiKey);
  const [showGb, setShowGb] = useState(false);
  const [gbSavedBadge, setGbSavedBadge] = useState(false);

  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    setGeminiInput(savedGeminiApiKey);
  }, [savedGeminiApiKey]);

  useEffect(() => {
    setGbInput(googleBooksApiKey);
  }, [googleBooksApiKey]);

  const handleSaveGemini = async () => {
    await saveGeminiApiKey(geminiInput);
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setGeminiStatus({
      ok: true,
      text: geminiInput.trim()
        ? 'API key saved locally on this device.'
        : isGeminiKeyFromEnv
        ? 'Cleared local override (using .env key).'
        : 'API key cleared.',
    });
  };

  const handleSaveAndTestGemini = async () => {
    await saveGeminiApiKey(geminiInput);
    const keyToTest = geminiInput.trim() || geminiApiKey;
    if (!keyToTest) {
      setGeminiStatus({ ok: false, text: 'Enter a Gemini API key first.' });
      return;
    }
    setTestingGemini(true);
    setGeminiStatus(null);
    try {
      const res = await testGeminiConnection(keyToTest);
      setGeminiStatus({ ok: res.ok, text: res.message });
      if (res.ok && Platform.OS !== 'web') {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    } finally {
      setTestingGemini(false);
    }
  };

  const handleSaveGoogleBooks = async () => {
    await saveGoogleBooksApiKey(gbInput);
    setGbSavedBadge(true);
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setTimeout(() => setGbSavedBadge(false), 2200);
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await exportLibraryToJson();
      Alert.alert(
        'Backup Ready',
        `Exported ${res.bookCount} books and ${res.quoteCount} quotes to ${res.fileName}.`
      );
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Could not create backup file.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleRestore = async () => {
    setRestoring(true);
    try {
      const payload = await pickAndParseBackupJson();
      if (!payload) return;

      Alert.alert(
        'Restore Backup',
        `Found ${payload.books.length} books and ${payload.quotes.length} quotes. How would you like to restore?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Merge',
            onPress: async () => {
              await restoreBackup(payload, 'merge');
              Alert.alert('Restored', 'Backup merged into your library.');
            },
          },
          {
            text: 'Replace All',
            style: 'destructive',
            onPress: async () => {
              await restoreBackup(payload, 'replace');
              Alert.alert('Restored', 'Library replaced with backup.');
            },
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Restore Failed',
        err instanceof Error ? err.message : 'Invalid backup JSON file.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const handleClearData = () => {
    Alert.alert(
      'Clear Library Data',
      'This removes all books, bookmarks, and quotes stored on this device. Your API keys will remain saved.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear Everything',
          style: 'destructive',
          onPress: async () => {
            await clearAllData();
          },
        },
      ]
    );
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
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: colors.text }]}>Settings</Text>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
              Theme, AI keys & offline SQLite backup
            </Text>
          </View>
        </View>

        {/* Appearance */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Appearance</Text>
          <View style={styles.themeRow}>
            <Pressable
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                setThemeMode('dark');
              }}
              style={[
                styles.themeOption,
                {
                  backgroundColor: '#0E100F',
                  borderColor: mode === 'dark' ? colors.primary : colors.border,
                  borderWidth: mode === 'dark' ? 2 : 1,
                },
              ]}>
              <View style={styles.swatchRow}>
                <View style={[styles.swatchDot, { backgroundColor: '#161918' }]} />
                <View style={[styles.swatchDot, { backgroundColor: '#34C386' }]} />
              </View>
              <Text style={styles.darkOptionTitle}>Editorial Dark</Text>
              <Text style={styles.darkOptionSub}>#0E100F</Text>
            </Pressable>

            <Pressable
              onPress={() => {
                if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
                setThemeMode('light');
              }}
              style={[
                styles.themeOption,
                {
                  backgroundColor: '#F9F7F2',
                  borderColor: mode === 'light' ? colors.primary : colors.border,
                  borderWidth: mode === 'light' ? 2 : 1,
                },
              ]}>
              <View style={styles.swatchRow}>
                <View
                  style={[
                    styles.swatchDot,
                    { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E5E0D6' },
                  ]}
                />
                <View style={[styles.swatchDot, { backgroundColor: '#1F8A60' }]} />
              </View>
              <Text style={styles.lightOptionTitle}>Warm Paper</Text>
              <Text style={styles.lightOptionSub}>#F9F7F2</Text>
            </Pressable>
          </View>
        </View>

        {/* Gemini API Key */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.cardTitleRow}>
            <View style={styles.titleWithIcon}>
              <Ionicons name="sparkles" size={17} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>Gemini AI Key</Text>
            </View>
            {isGeminiKeyFromEnv ? (
              <View style={[styles.envPill, { backgroundColor: colors.primaryMuted }]}>
                <Text style={[styles.envPillText, { color: colors.primary }]}>From .env</Text>
              </View>
            ) : null}
          </View>

          <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
            Powers Discover mood recommendations and Stats “Because You Recently Read” picks via gemini-3-flash-preview.
          </Text>

          <View
            style={[
              styles.inputWrap,
              { backgroundColor: colors.inputBg, borderColor: colors.border },
            ]}>
            <TextInput
              value={geminiInput}
              onChangeText={setGeminiInput}
              secureTextEntry={!showGemini}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={
                isGeminiKeyFromEnv
                  ? 'Loaded from .env (enter to override)'
                  : 'AIza...'
              }
              placeholderTextColor={colors.textMuted}
              style={[styles.secretInput, { color: colors.text }]}
            />
            <Pressable onPress={() => setShowGemini((p) => !p)} hitSlop={8}>
              <Ionicons
                name={showGemini ? 'eye-off-outline' : 'eye-outline'}
                size={19}
                color={colors.textSecondary}
              />
            </Pressable>
          </View>

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleSaveGemini}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.elevated, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Save</Text>
            </Pressable>
            <Pressable
              onPress={handleSaveAndTestGemini}
              disabled={testingGemini}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}>
              {testingGemini ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <>
                  <Ionicons name="flash-outline" size={16} color={colors.onPrimary} />
                  <Text style={[styles.primaryBtnText, { color: colors.onPrimary }]}>
                    Save & Test
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          {geminiStatus ? (
            <View
              style={[
                styles.statusBanner,
                {
                  backgroundColor: geminiStatus.ok
                    ? colors.primaryMuted
                    : colors.dangerMuted,
                  borderColor: geminiStatus.ok ? colors.primaryBorder : colors.danger,
                },
              ]}>
              <Ionicons
                name={geminiStatus.ok ? 'checkmark-circle' : 'alert-circle'}
                size={16}
                color={geminiStatus.ok ? colors.primary : colors.danger}
              />
              <Text
                style={[
                  styles.statusText,
                  { color: geminiStatus.ok ? colors.primary : colors.danger },
                ]}>
                {geminiStatus.text}
              </Text>
            </View>
          ) : null}
        </View>

        {/* Optional Google Books API Key */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.cardTitleRow}>
            <View style={styles.titleWithIcon}>
              <Ionicons name="search" size={17} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Google Books Key (Optional)
              </Text>
            </View>
            {gbSavedBadge ? (
              <Text style={[styles.savedBadgeText, { color: colors.primary }]}>Saved ✓</Text>
            ) : null}
          </View>

          <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
            Book search works out of the box with Google Books + Open Library hybrid. Add a key only if you want higher personal quota.
          </Text>

          <View style={styles.inlineSaveRow}>
            <View
              style={[
                styles.inputWrap,
                { flex: 1, backgroundColor: colors.inputBg, borderColor: colors.border },
              ]}>
              <TextInput
                value={gbInput}
                onChangeText={setGbInput}
                secureTextEntry={!showGb}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="Optional API key..."
                placeholderTextColor={colors.textMuted}
                style={[styles.secretInput, { color: colors.text }]}
              />
              <Pressable onPress={() => setShowGb((p) => !p)} hitSlop={8}>
                <Ionicons
                  name={showGb ? 'eye-off-outline' : 'eye-outline'}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>
            <Pressable
              onPress={handleSaveGoogleBooks}
              style={[
                styles.compactSaveBtn,
                { backgroundColor: colors.elevated, borderColor: colors.border },
              ]}>
              <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Save</Text>
            </Pressable>
          </View>
        </View>

        {/* Offline SQLite & JSON Backup */}
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.cardTitleRow}>
            <View style={styles.titleWithIcon}>
              <Ionicons name="server-outline" size={17} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Offline SQLite & Backup
              </Text>
            </View>
          </View>

          <Text style={[styles.cardDesc, { color: colors.textSecondary }]}>
            {books.length} {books.length === 1 ? 'book' : 'books'} and {quoteCount}{' '}
            {quoteCount === 1 ? 'quote' : 'quotes'} stored privately on your device.
          </Text>

          <View style={styles.btnRow}>
            <Pressable
              onPress={handleExport}
              disabled={exporting}
              style={[
                styles.secondaryBtn,
                { flex: 1, backgroundColor: colors.elevated, borderColor: colors.border },
              ]}>
              {exporting ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Ionicons name="download-outline" size={16} color={colors.primary} />
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                    Export JSON
                  </Text>
                </>
              )}
            </Pressable>

            <Pressable
              onPress={handleRestore}
              disabled={restoring}
              style={[
                styles.secondaryBtn,
                { flex: 1, backgroundColor: colors.elevated, borderColor: colors.border },
              ]}>
              {restoring ? (
                <ActivityIndicator size="small" color={colors.primary} />
              ) : (
                <>
                  <Ionicons name="cloud-upload-outline" size={16} color={colors.primary} />
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>
                    Restore JSON
                  </Text>
                </>
              )}
            </Pressable>
          </View>

          <View style={styles.utilityLinks}>
            <Pressable
              onPress={async () => {
                await loadSampleBooks();
                Alert.alert('Sample Books Added', '6 starter books and 2 quotes were added to your library.');
              }}
              style={[
                styles.utilityRow,
                { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              ]}>
              <Ionicons name="albums-outline" size={17} color={colors.primary} />
              <Text style={[styles.utilityText, { color: colors.text }]}>
                Load 6 Starter Books
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>

            <Pressable
              onPress={handleClearData}
              style={[
                styles.utilityRow,
                { borderTopColor: colors.border, borderTopWidth: StyleSheet.hairlineWidth },
              ]}>
              <Ionicons name="trash-outline" size={17} color={colors.danger} />
              <Text style={[styles.utilityText, { color: colors.danger }]}>
                Clear All Library Data
              </Text>
              <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        </View>

        {/* Footer */}
        <Text style={[styles.footerText, { color: colors.textMuted }]}>
          Reading List v1.0.0 · Local-first SQLite · Zero cloud tracking
        </Text>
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
    gap: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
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
  card: {
    borderRadius: 22,
    padding: 20,
    gap: 13,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 18,
  },
  cardDesc: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 13.5,
    lineHeight: 20,
  },
  themeRow: {
    flexDirection: 'row',
    gap: 12,
  },
  themeOption: {
    flex: 1,
    borderRadius: 18,
    padding: 15,
    gap: 6,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 4,
  },
  swatchDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
  },
  darkOptionTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 14.5,
    color: '#F4F6F5',
  },
  darkOptionSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 11.5,
    color: '#9BA5A0',
  },
  lightOptionTitle: {
    fontFamily: FONTS.serifSemiBold,
    fontSize: 14.5,
    color: '#161B18',
  },
  lightOptionSub: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 11.5,
    color: '#5E6862',
  },
  envPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  envPillText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 11,
  },
  savedBadgeText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 12,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 46,
    gap: 8,
  },
  secretInput: {
    flex: 1,
    fontFamily: FONTS.bodyRegular,
    fontSize: 14,
    paddingVertical: 0,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 10,
  },
  primaryBtn: {
    flex: 1.4,
    borderRadius: 999,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  primaryBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  secondaryBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  secondaryBtnText: {
    fontFamily: FONTS.bodySemiBold,
    fontSize: 14,
  },
  inlineSaveRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
  },
  compactSaveBtn: {
    borderRadius: 999,
    paddingHorizontal: 18,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  statusText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 12.5,
    flex: 1,
  },
  utilityLinks: {
    marginTop: 4,
  },
  utilityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    gap: 10,
  },
  utilityText: {
    fontFamily: FONTS.bodyMedium,
    fontSize: 14.5,
    flex: 1,
  },
  footerText: {
    fontFamily: FONTS.bodyRegular,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 4,
  },
});
