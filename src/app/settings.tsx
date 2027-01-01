import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProfileAvatar } from '@/components/ProfileAvatar';
import { maskCredential, useSettings, type Credential } from '@/context/SettingsContext';
import { ApiError } from '@/lib/api';
import { getRatingCacheSizeBytes } from '@/lib/db';
import { useTheme } from '@/context/ThemeContext';
import { elevation, motion, radius, spacing, tabularNums, typography } from '@/theme';

const apiKeys = [
  { id: 'tmdbToken', label: 'TMDB Access Token', docs: 'https://developer.themoviedb.org/docs/getting-started' },
  { id: 'omdbApiKey', label: 'OMDb API Key', docs: 'https://www.omdbapi.com/apikey.aspx' },
] as const;

function selectionFeedback() {
  void Haptics.selectionAsync().catch(() => {});
}

function Action({ label, onPress, disabled = false, bordered = true }: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  bordered?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={[styles.action, bordered && { borderWidth: elevation.borderWidth, borderColor: theme.outline }]}>
      <Text style={[typography.labelMd, { color: disabled ? theme.onSurfaceVariant : theme.onSurface }]}>{label}</Text>
    </Pressable>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  const { theme } = useTheme();
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={[styles.sectionTitle, typography.labelSm, { color: theme.onSurfaceVariant }]}>
        {title.toUpperCase()}
      </Text>
      <View style={[styles.card, { backgroundColor: theme.surfaceCard, borderColor: theme.outline }]}>{children}</View>
    </View>
  );
}

function Segments<T extends string>({ label, options, value, onChange, disabled = false }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label}
      style={[styles.segments, { backgroundColor: theme.surface, borderColor: theme.outline }]}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected, disabled }}
            disabled={disabled} onPress={() => {
              if (!selected) { selectionFeedback(); onChange(option.value); }
            }} style={[styles.segment, selected && { backgroundColor: theme.primary }]}>
            <Text style={[typography.labelSm, { color: selected ? theme.onPrimary : theme.onSurfaceVariant }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function SettingsScreen() {
  const { mode, theme, setMode } = useTheme();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState<Credential | 'docs' | null>(null);
  const [draft, setDraft] = useState('');
  const [sheetError, setSheetError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingPreference, setSavingPreference] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [clearing, setClearing] = useState(false);
  const cacheSize = useQuery({
    queryKey: ['ratingCacheSize'],
    queryFn: getRatingCacheSizeBytes,
    refetchOnMount: 'always',
  });
  const bytes = cacheSize.data;
  const sizeLabel = bytes === undefined
    ? cacheSize.isError ? 'Size unavailable' : 'Checking cache…'
    : bytes < 1024 ? `${bytes} B stored locally` : `${(bytes / 1024).toFixed(1)} KB stored locally`;
  const selectedKey = apiKeys.find((key) => key.id === sheet);
  const currentCredential = selectedKey ? settings[selectedKey.id] : null;
  const body = [typography.bodyMd, { color: theme.onSurface }];
  const muted = [typography.labelSm, { color: theme.onSurfaceVariant }];
  const border = { borderColor: theme.outline };

  function openSheet(next: Credential | 'docs') {
    setDraft('');
    setSheetError('');
    setSheet(next);
  }

  function closeSheet() {
    if (!saving) setSheet(null);
  }

  async function saveCredential(value: string | null) {
    if (!selectedKey || saving) return;
    setSaving(true);
    setSheetError('');
    try {
      await settings.setCredential(selectedKey.id, value);
      selectionFeedback();
      setDraft('');
      setSheet(null);
    } catch (error) {
      setSheetError(error instanceof ApiError ? error.message : 'Could not verify or save the key. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  async function openDocs(url: string) {
    try {
      await Linking.openURL(url);
      closeSheet();
    } catch {
      setSheetError('Could not open this link.');
    }
  }

  async function clearCache() {
    if (clearing) return;
    setClearing(true);
    setFeedback('');
    try {
      await settings.clearRatingCache();
      selectionFeedback();
      setFeedback('Local rating cache cleared.');
    } catch {
      setFeedback('Could not clear the rating cache. Try again.');
    } finally {
      setClearing(false);
    }
  }
  return (
    <View style={[styles.screen, { backgroundColor: theme.surface }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, {
        paddingTop: insets.top + spacing.gutterLg,
        paddingBottom: insets.bottom + spacing.gutterXl,
        paddingLeft: insets.left + spacing.pageMargin,
        paddingRight: insets.right + spacing.pageMargin,
      }]}>
        <View style={styles.heading}>
          <Pressable accessibilityRole="button" accessibilityLabel="Back" hitSlop={spacing.gutterXs}
            onPress={() => router.canGoBack() ? router.back() : router.replace('/')}
            style={[styles.back, border, { backgroundColor: theme.surfaceCard }]}>
            <Ionicons name="arrow-back" size={typography.headlineMd.fontSize} color={theme.onSurface} />
          </Pressable>
          <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>Settings</Text>
        </View>

        <View style={[styles.card, styles.row, border, { backgroundColor: theme.surfaceCard }]}>
          <ProfileAvatar user={settings.user} size={2 * spacing.gutterXl} />
          <View style={styles.flex}>
            <Text style={[typography.titleSm, { color: theme.onSurface }]}>{settings.user?.name ?? 'Guest'}</Text>
            {settings.user && <Text style={muted}>{settings.user.email}</Text>}
          </View>
          <Action
            label={settings.authBusy ? 'Please wait…' : settings.user ? 'Sign out' : 'Sign in with Google'}
            disabled={settings.authLoading || settings.authBusy}
            onPress={() => {
              selectionFeedback();
              void (settings.user ? settings.signOut() : settings.signInWithGoogle());
            }}
          />
        </View>

        {!!settings.authError && <Text accessibilityRole="alert" style={muted}>{settings.authError}</Text>}
        {!!settings.syncError && <Text accessibilityLiveRegion="polite" style={muted}>{settings.syncError}</Text>}

        <Section title="API keys">
          {apiKeys.map(({ id, label }) => {
            const value = settings[id]?.trim();
            const isTmdb = id === 'tmdbToken';
            const connected = !!value;
            const status = connected ? 'Connected' : isTmdb ? 'Required' : 'Optional';
            return (
              <View key={id} style={[styles.row, styles.divided, border]}>
                <View style={[styles.flex, styles.keyDetails]}>
                  <View style={styles.keyTitle}>
                    <Text style={body}>{label}</Text>
                    <View style={[styles.badge, border, { backgroundColor: theme.surface }]}>
                      {connected && <Ionicons name="checkmark" size={typography.caption.fontSize} color={theme.onSurface} />}
                      <Text style={[typography.caption, { color: connected ? theme.onSurface : theme.onSurfaceVariant }]}>{status}</Text>
                    </View>
                  </View>
                  <Text selectable={false} style={[muted, tabularNums]}>
                    {settings.loading ? 'Loading…' : value ? maskCredential(value) : 'Not set'}
                  </Text>
                </View>
                <Action label={isTmdb || value ? 'Edit' : 'Add'} bordered={false} disabled={settings.loading} onPress={() => openSheet(id)} />
              </View>
            );
          })}
          <Text style={[styles.helper, muted]}>
            {Platform.OS === 'web' ? 'Keys last for this browser session' : 'Keys are stored locally on your device'}
            {' · '}
            <Text accessibilityRole="link" onPress={() => openSheet('docs')} style={{ color: theme.onSurface }}>Get free keys ↗</Text>
          </Text>
        </Section>

        <Section title="Preferences">
          <View style={[styles.row, styles.preference, styles.divided, border]}>
            <Text style={body}>Appearance</Text>
            <Segments label="Appearance" value={mode} options={[{ value: 'system', label: 'System' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]}
              onChange={setMode} />
          </View>
          <View style={styles.preferenceBlock}>
            <View style={[styles.row, styles.preference, styles.preferenceInner]}>
              <Text style={body}>Episode Ratings Source</Text>
              <Segments label="Episode Ratings Source" value={settings.episodeRatingsSource}
                options={[{ value: 'tmdb', label: 'TMDB' }, { value: 'imdb', label: 'IMDb' }]}
                disabled={settings.loading || savingPreference}
                onChange={(source) => {
                  setSavingPreference(true);
                  setFeedback('');
                  void settings.setEpisodeRatingsSource(source)
                    .catch(() => setFeedback('Could not save the ratings preference.'))
                    .finally(() => setSavingPreference(false));
                }} />
            </View>
            <Text style={muted}>IMDb episode ratings use Series Graph, with OMDb as a fallback.</Text>
          </View>
        </Section>

        <Section title="Storage / Data">
          <Pressable accessibilityRole="button" onPress={() => {
            selectionFeedback();
            router.push('/import');
          }} style={[styles.row, styles.divided, border]}>
            <View style={styles.flex}>
              <Text style={body}>Import Library</Text>
              <Text style={muted}>IMDb, Google Saved, or CSV</Text>
            </View>
            <Ionicons name="chevron-forward" size={typography.headlineMd.fontSize} color={theme.onSurfaceVariant} />
          </Pressable>
          <View style={[styles.row, styles.preference]}>
            <View style={styles.flex}>
              <Text style={body}>Rating Cache</Text>
              <Text style={[muted, tabularNums]}>{sizeLabel}</Text>
            </View>
            <Action label={clearing ? 'Clearing…' : 'Clear'} disabled={clearing} onPress={() => void clearCache()} />
          </View>
        </Section>

        {settings.storageError && <Text accessibilityRole="alert" style={muted}>Could not load saved settings.</Text>}
        {!!feedback && <Text accessibilityLiveRegion="polite" style={muted}>{feedback}</Text>}

        <View style={styles.footer}>
          <Text style={[styles.centered, typography.caption, tabularNums, { color: theme.onSurfaceVariant }]}>Mark · v1.0.0</Text>
          <Text style={[styles.centered, typography.caption, { color: theme.onSurfaceVariant }]}>
            This product uses the TMDB API but is not endorsed or certified by TMDB.
          </Text>
        </View>
      </ScrollView>

      {sheet !== null && (
        <Modal transparent onRequestClose={closeSheet}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={[styles.overlay, { backgroundColor: theme.scrim + 'B3' }]}>
            <Pressable accessibilityElementsHidden importantForAccessibility="no" onPress={closeSheet} style={StyleSheet.absoluteFill} />
            <Animated.View entering={FadeIn.duration(motion.stateChange.duration)}
              accessibilityViewIsModal style={[styles.sheet, border, {
                backgroundColor: theme.surfaceCard,
                paddingBottom: insets.bottom + spacing.gutterLg,
                paddingLeft: insets.left + spacing.gutterLg,
                paddingRight: insets.right + spacing.gutterLg,
              }]}>
              <Text accessibilityRole="header" style={[typography.headlineMd, { color: theme.onSurface }]}>
                {selectedKey?.label ?? 'Get free API keys'}
              </Text>
              {selectedKey ? (
                <>
                  <TextInput autoFocus autoCapitalize="none" autoCorrect={false} secureTextEntry
                    accessibilityLabel={selectedKey.label} value={draft} onChangeText={setDraft}
                    editable={!saving} placeholder={currentCredential ? 'Paste a replacement key' : 'Paste your key'}
                    placeholderTextColor={theme.onSurfaceVariant}
                    style={[styles.input, typography.bodyMd, border, { color: theme.onSurface, backgroundColor: theme.surface }]} />
                  <View style={styles.sheetActions}>
                    {!!currentCredential && <Action label="Clear key" disabled={saving} onPress={() => void saveCredential(null)} />}
                    <Action label="Cancel" disabled={saving} onPress={closeSheet} />
                    <Action label={saving ? 'Checking…' : 'Save'} disabled={saving || !draft.trim()} onPress={() => void saveCredential(draft)} />
                  </View>
                </>
              ) : (
                <View style={styles.sheetActions}>
                  {apiKeys.map(({ id, docs }) => (
                    <Action key={id} label={id === 'tmdbToken' ? 'TMDB ↗' : 'OMDb ↗'} onPress={() => void openDocs(docs)} />
                  ))}
                  <Action label="Close" onPress={closeSheet} />
                </View>
              )}
              {!!sheetError && <Text accessibilityRole="alert" style={muted}>{sheetError}</Text>}
            </Animated.View>
          </KeyboardAvoidingView>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { flexGrow: 1, gap: spacing.gutterXl },
  heading: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterMd },
  back: { borderRadius: radius.full, borderWidth: elevation.borderWidth, padding: spacing.gutterSm },
  card: { borderRadius: radius.lg, borderWidth: elevation.borderWidth, overflow: 'hidden' },
  section: { gap: spacing.gutterSm },
  sectionTitle: { paddingHorizontal: spacing.gutterXs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterMd, padding: spacing.gutterLg },
  divided: { borderBottomWidth: elevation.borderWidth },
  flex: { flex: 1, minWidth: 0 },
  action: { borderRadius: radius.full, paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterXs },
  keyDetails: { gap: spacing.gutterXs },
  keyTitle: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.gutterSm },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.gutterXs, borderRadius: radius.full,
    borderWidth: elevation.borderWidth, paddingHorizontal: spacing.gutterSm, paddingVertical: elevation.borderWidth,
  },
  helper: { paddingHorizontal: spacing.gutterLg, paddingVertical: spacing.gutterMd },
  preference: { justifyContent: 'space-between', flexWrap: 'wrap' },
  preferenceBlock: { padding: spacing.gutterLg, gap: spacing.gutterSm },
  preferenceInner: { padding: 0 },
  segments: { flexDirection: 'row', padding: spacing.gutterXs, borderRadius: radius.full, borderWidth: elevation.borderWidth },
  segment: { borderRadius: radius.full, paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterXs },
  footer: { marginTop: 'auto', gap: spacing.gutterXs, paddingTop: spacing.gutterXl, paddingHorizontal: spacing.gutterXl },
  centered: { textAlign: 'center' },
  overlay: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderWidth: elevation.borderWidth, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
    paddingTop: spacing.gutterLg, gap: spacing.gutterMd,
  },
  input: { borderWidth: elevation.borderWidth, borderRadius: radius.md, padding: spacing.gutterMd },
  sheetActions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap', gap: spacing.gutterSm },
});
