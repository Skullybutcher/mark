import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated, { Easing, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { canExtractPublicLists, HiddenListExtractor } from '@/components/HiddenListExtractor';
import { OnboardingBack, OnboardingPrimary } from '@/components/OnboardingControls';
import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import { pickLibraryCsv } from '@/lib/import-file';
import { parsePublicListUrl } from '@/lib/import-links';
import { runLibraryImport, tryFetchImdbListDirectly, type ImportCandidate, type ImportProgress } from '@/lib/importer';
import { elevation, motion, radius, spacing, tabularNums, typography } from '@/theme';

type Source = 'link' | 'csv';
type Target = 'watchlist' | 'watched';
type Csv = NonNullable<Awaited<ReturnType<typeof pickLibraryCsv>>>;
type ImportAttempt = { controller: AbortController; targetStatus: Target; skipExisting: boolean };

const sources = [{ value: 'link', label: 'From Link' }, { value: 'csv', label: 'From CSV' }] as const;
const targets = [{ value: 'watchlist', label: 'Watchlist' }, { value: 'watched', label: 'Watched' }] as const;
const families = new Set(['library', 'home', 'search', 'mediaDetail']);
const progressTransition = LinearTransition.duration(motion.stateChange.duration)
  .easing(Easing.bezier(...motion.stateChange.bezier)).reduceMotion(ReduceMotion.System);

function selectionFeedback() {
  void Haptics.selectionAsync().catch(() => {});
}

function notificationFeedback(type: Haptics.NotificationFeedbackType) {
  void Haptics.notificationAsync(type).catch(() => {});
}

function Segments<T extends string>({ options, value, onChange, label, disabled, compact = false }: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  disabled: boolean;
  compact?: boolean;
}) {
  const { theme } = useTheme();
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={[styles.segments, {
      backgroundColor: compact ? theme.surface : theme.surfaceCard, borderColor: theme.outline,
    }]}>
      {options.map((option) => {
        const selected = value === option.value;
        return (
          <Pressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected, disabled }}
            disabled={disabled} onPress={() => {
              if (selected) return;
              selectionFeedback();
              onChange(option.value);
            }}
            style={[
              styles.segment, compact ? styles.compactSegment : styles.sourceSegment,
              selected && { backgroundColor: theme.primary },
            ]}>
            <Text style={[compact ? typography.labelSm : typography.labelMd, {
              textAlign: 'center', color: selected ? theme.onPrimary : theme.onSurfaceVariant,
            }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function ProgressCard({ progress }: { progress: ImportProgress }) {
  const { theme } = useTheme();
  const { processed, total, matched, skipped, failed, statusText } = progress;
  const ratio = total ? processed / total : 0;
  const caption = total ? `${processed < total ? 'Resolving metadata via TMDB · ' : ''}${matched} matched · ${skipped} skipped${failed ? ` · ${failed} failed` : ''}`
    : 'Looking for titles in the public list.';
  return (
    <View style={[styles.card, styles.progressCard, { borderColor: theme.outline, backgroundColor: theme.surfaceCard }]}>
      <View style={styles.row} accessibilityLiveRegion="polite">
        <Text style={[styles.grow, typography.labelMd, { color: theme.onSurface }]}>{statusText}</Text>
        {!!total && <Text style={[typography.labelMd, tabularNums, { color: theme.onSurfaceVariant }]}>{processed} / {total}</Text>}
      </View>
      <View accessibilityRole="progressbar" accessibilityLabel="Import progress"
        accessibilityValue={total ? { min: 0, max: total, now: processed } : { text: statusText }}
        style={[styles.track, { backgroundColor: theme.surfaceMuted }]}>
        <Animated.View layout={progressTransition} style={[styles.fill, {
          width: `${ratio * 100}%`, backgroundColor: theme.primary,
        }]} />
      </View>
      <Text style={[typography.labelSm, { color: theme.onSurfaceVariant }]}>{caption}</Text>
    </View>
  );
}

export function ImportLibraryView({ mode }: { mode: 'onboarding' | 'settings' }) {
  const { theme } = useTheme();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const [source, setSource] = useState<Source>('link');
  const [url, setUrl] = useState('');
  const [csv, setCsv] = useState<Csv | null>(null);
  const [targetStatus, setTargetStatus] = useState<Target>('watchlist');
  const [skipExisting, setSkipExisting] = useState(true);
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [finished, setFinished] = useState(false);
  const [working, setWorking] = useState(false);
  const [reading, setReading] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');
  const attempt = useRef<ImportAttempt | null>(null);
  const busy = working || reading || finishing;
  const onboarding = mode === 'onboarding';
  const canStart = source === 'link' ? canExtractPublicLists && !!url.trim() : !!csv?.candidates.length;
  const border = { borderColor: theme.outline };
  const muted = { color: theme.onSurfaceVariant };
  const primary = { color: theme.onSurface };
  const card = [styles.card, border, { backgroundColor: theme.surfaceCard }];

  useEffect(() => () => {
    attempt.current?.controller.abort();
    attempt.current = null;
  }, []);

  const resolveImport = useCallback(async (candidates: ImportCandidate[]) => {
    const current = attempt.current;
    if (!current) return;
    const { controller, targetStatus, skipExisting } = current;
    try {
      const result = await runLibraryImport(candidates, { targetStatus, skipExisting, signal: controller.signal }, setProgress);
      const filters = { predicate: ({ queryKey }: { queryKey: readonly unknown[] }) => families.has(String(queryKey[0])) };
      await queryClient.cancelQueries(filters);
      void queryClient.invalidateQueries(filters);
      if (controller.signal.aborted) return;
      setFinished(true);
      notificationFeedback(result.failed ? Haptics.NotificationFeedbackType.Warning : Haptics.NotificationFeedbackType.Success);
    } catch (cause) {
      if (controller.signal.aborted) return;
      setProgress(null);
      setError(cause instanceof Error ? cause.message : 'Couldn’t import the list. Try again.');
      notificationFeedback(Haptics.NotificationFeedbackType.Error);
    } finally {
      if (attempt.current === current) {
        attempt.current = null;
        setWorking(false);
      }
    }
  }, [queryClient]);

  const onExtracted = useCallback((candidates: ImportCandidate[]) => {
    setActiveUrl(null);
    void resolveImport(candidates);
  }, [resolveImport]);

  const onExtractionError = useCallback((message: string) => {
    attempt.current = null;
    setActiveUrl(null);
    setWorking(false);
    setProgress(null);
    setError(message);
    notificationFeedback(Haptics.NotificationFeedbackType.Error);
  }, []);

  function resetResult() {
    setError('');
    setProgress(null);
    setFinished(false);
  }

  async function readSource(read: () => Promise<void>) {
    if (busy) return;
    selectionFeedback();
    setReading(true);
    setError('');
    try {
      await read();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn’t read the source. Try again.');
    } finally {
      setReading(false);
    }
  }

  async function startImport() {
    if (attempt.current || busy || !canStart) return;
    const list = source === 'link' ? parsePublicListUrl(url) : null;
    if (source === 'link' && !list) {
      setError('Enter a public IMDb list, IMDb watchlist, or Google Saved list link.');
      notificationFeedback(Haptics.NotificationFeedbackType.Error);
      return;
    }
    resetResult();
    Keyboard.dismiss();
    setWorking(true);
    const current = { controller: new AbortController(), targetStatus, skipExisting };
    attempt.current = current;
    if (list) {
      setProgress({ total: 0, processed: 0, matched: 0, skipped: 0, failed: 0, statusText: 'Reading public list…' });
      if (list.source === 'imdb') {
        const candidates = await tryFetchImdbListDirectly(list.url, current.controller.signal);
        if (attempt.current !== current || current.controller.signal.aborted) return;
        if (candidates?.length) {
          await resolveImport(candidates);
          return;
        }
      }
      setActiveUrl(list.url);
    } else if (csv) {
      void resolveImport(csv.candidates);
    }
  }

  async function finish() {
    if (busy) return;
    setError('');
    setFinishing(true);
    try {
      await settings.finishOnboarding();
      // The completed-onboarding guard replaces this route with Home.
    } catch {
      setError('Couldn’t finish setup. Try again.');
      setFinishing(false);
    }
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, {
        backgroundColor: theme.surface, paddingTop: insets.top + spacing.gutterLg,
        paddingLeft: insets.left + spacing.pageMargin, paddingRight: insets.right + spacing.pageMargin,
      }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <View style={styles.row}>
            <OnboardingBack disabled={busy} onPress={() => {
              if (router.canGoBack()) router.back();
              else router.replace(onboarding ? '/onboarding/api-keys' : '/settings');
            }} />
            <Text accessibilityRole="header" style={[styles.grow, typography.headlineLg, primary]}>Import Library</Text>
            {onboarding && (
              <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy }} disabled={busy}
                hitSlop={spacing.gutterSm} onPress={() => { selectionFeedback(); void finish(); }} style={styles.skip}>
                <Text style={[typography.labelMd, muted]}>Skip</Text>
              </Pressable>
            )}
          </View>
          <Text style={[typography.bodyMd, muted]}>
            Bring your existing watchlist from IMDb, Google Saved, or Letterboxd. Everything is saved locally first.
          </Text>
        </View>

        <Segments label="Import source" options={sources} value={source} disabled={busy}
          onChange={(value) => { resetResult(); setSource(value); }} />

        {source === 'link' ? (
          <View style={card}>
            <Text style={[typography.labelMd, primary]}>Public List URL</Text>
            <View style={[styles.inputRow, border, { backgroundColor: theme.surface }]}>
              <TextInput accessibilityLabel="Public List URL" value={url} editable={!busy} autoCorrect={false}
                autoCapitalize="none" keyboardType="url" keyboardAppearance={theme.mode}
                placeholder="https://imdb.com/list/… or google.com/interests/…" placeholderTextColor={theme.onSurfaceVariant}
                onChangeText={(value) => { resetResult(); setUrl(value); }} style={[styles.input, typography.bodyMd, primary]} />
              <Pressable accessibilityRole="button" disabled={busy} accessibilityState={{ disabled: busy }}
                hitSlop={spacing.gutterXs} onPress={() => void readSource(async () => {
                  const value = (await Clipboard.getStringAsync()).trim();
                  if (!value) throw new Error('The clipboard is empty.');
                  resetResult();
                  setUrl(value);
                })}
                style={[styles.badge, border, { backgroundColor: theme.surfaceCard }]}>
                <Text style={[typography.labelSm, primary]}>Paste</Text>
              </Pressable>
            </View>
            <View style={styles.badges}>
              {['IMDb List / Watchlist', 'Google Saved List'].map((label) => (
                <View key={label} style={[styles.badge, border, { backgroundColor: theme.surface }]}>
                  <Text style={[typography.labelSm, muted]}>{label}</Text>
                </View>
              ))}
            </View>
            <Text style={[typography.labelSm, styles.help, muted]}>
              {canExtractPublicLists ? 'Make sure anyone with the link can view the list before pasting.'
                : Platform.OS === 'web' ? 'Use From CSV to import in your browser.'
                  : 'Update Mark to import a public link, or use From CSV.'}
            </Text>
          </View>
        ) : (
          <View style={card}>
            <Pressable accessibilityRole="button" accessibilityLabel={csv ? 'Choose a different CSV file' : 'Choose a CSV file'}
              accessibilityState={{ disabled: busy }} disabled={busy} onPress={() => void readSource(async () => {
                const selected = await pickLibraryCsv();
                if (!selected) return;
                resetResult();
                setCsv(selected);
                if (!selected.candidates.length) setError('No importable titles were detected in this CSV.');
              })}
              style={[styles.dropzone, border, { backgroundColor: theme.surface }]}>
              <Ionicons name="document-text-outline" size={typography.headlineLg.fontSize} color={theme.onSurface} />
              <Text numberOfLines={2} style={[typography.titleSm, styles.center, primary]}>{csv?.name ?? 'Choose a CSV file'}</Text>
              <Text style={[typography.labelSm, tabularNums, muted]}>
                {csv ? `${csv.rowCount} rows · ${csv.candidates.length} unique titles` : 'Tap to browse files'}
              </Text>
            </Pressable>
            <Text style={[typography.labelSm, styles.help, muted]}>Supports IMDb Export, Letterboxd, and Google Takeout CSVs.</Text>
          </View>
        )}

        <View style={[styles.options, border, { backgroundColor: theme.surfaceCard }]}>
          <View style={[styles.optionRow, styles.divided, border]}>
            <Text style={[styles.grow, typography.labelMd, primary]}>Import into</Text>
            <Segments label="Import into" options={targets} value={targetStatus} disabled={busy} compact
              onChange={(value) => { resetResult(); setTargetStatus(value); }} />
          </View>
          <Pressable accessibilityRole="switch" accessibilityLabel="Skip titles already in library"
            accessibilityState={{ checked: skipExisting, disabled: busy }} disabled={busy}
            onPress={() => { selectionFeedback(); resetResult(); setSkipExisting(!skipExisting); }} style={styles.optionRow}>
            <Text style={[styles.grow, typography.labelMd, primary]}>Skip titles already in library</Text>
            <View style={[styles.switch, {
              alignItems: skipExisting ? 'flex-end' : 'flex-start',
              backgroundColor: skipExisting ? theme.primary : theme.surfaceMuted,
            }]}>
              <View style={[styles.thumb, { backgroundColor: skipExisting ? theme.onPrimary : theme.onSurfaceVariant }]} />
            </View>
          </Pressable>
        </View>

        {progress && <ProgressCard progress={progress} />}
        {!!error && <Text accessibilityRole="alert" style={[typography.bodyMd, primary]}>{error}</Text>}
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.gutterXl }]}>
        <OnboardingPrimary label={onboarding && finished ? 'Continue to Mark' : 'Import Titles'}
          busy={working || finishing} disabled={busy || (!(onboarding && finished) && !canStart)}
          onPress={() => { if (onboarding && finished) void finish(); else void startImport(); }} />
      </View>

      {activeUrl && <HiddenListExtractor key={activeUrl} url={activeUrl} onExtracted={onExtracted} onError={onExtractionError} />}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: spacing.gutterMd, paddingBottom: spacing.gutterLg },
  header: { gap: spacing.gutterSm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterMd },
  grow: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  skip: { paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs },
  segments: { flexDirection: 'row', borderWidth: elevation.borderWidth, borderRadius: radius.full, padding: spacing.gutterXs },
  segment: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  sourceSegment: { flex: 1, paddingVertical: spacing.gutterSm, paddingHorizontal: spacing.gutterXs },
  compactSegment: { paddingHorizontal: spacing.gutterMd, paddingVertical: spacing.gutterXs },
  card: { padding: spacing.gutterLg, borderWidth: elevation.borderWidth, borderRadius: radius.lg, gap: spacing.gutterMd },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm,
    paddingStart: spacing.gutterMd, paddingEnd: spacing.gutterXs,
    borderRadius: radius.default, borderWidth: elevation.borderWidth,
  },
  input: { flex: 1, minWidth: 0, paddingVertical: spacing.gutterSm },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.gutterSm },
  badge: { paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs, borderRadius: radius.full, borderWidth: elevation.borderWidth },
  help: { lineHeight: typography.bodyMd.lineHeight },
  dropzone: {
    alignItems: 'center', padding: spacing.gutterXl, gap: spacing.gutterSm,
    borderStyle: 'dashed', borderWidth: elevation.borderWidth, borderRadius: radius.default,
  },
  options: { borderWidth: elevation.borderWidth, borderRadius: radius.lg },
  optionRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm,
    paddingHorizontal: spacing.gutterLg, paddingVertical: spacing.gutterMd,
  },
  divided: { borderBottomWidth: elevation.borderWidth },
  switch: {
    width: spacing.gutterXl * 2 - spacing.gutterXs, height: spacing.gutterXl,
    paddingHorizontal: spacing.gutterXs, justifyContent: 'center', borderRadius: radius.full,
  },
  thumb: { width: spacing.gutterLg, height: spacing.gutterLg, borderRadius: radius.full },
  progressCard: { gap: spacing.gutterSm },
  track: { height: spacing.gutterXs, borderRadius: radius.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radius.full },
  footer: { paddingTop: spacing.gutterMd },
});
