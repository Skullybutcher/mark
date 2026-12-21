import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { OnboardingBack, OnboardingIcon, OnboardingPrimary } from '@/components/OnboardingControls';
import { useSettings, type Credential } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import { elevation, radius, spacing, typography } from '@/theme';

const keyFields = {
  tmdbToken: {
    title: 'TMDB Read Access Token', placeholder: 'Paste your TMDB token...',
    url: 'https://developer.themoviedb.org/docs/getting-started', link: 'Get a free TMDB token ↗',
  },
  omdbApiKey: {
    title: 'OMDb API Key', placeholder: 'Paste your OMDb key...',
    url: 'https://www.omdbapi.com/apikey.aspx', link: 'Get free key ↗',
  },
} as const;

function KeyCard({ kind, value, onChange, error, busy }: {
  kind: Credential;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  busy: boolean;
}) {
  const { theme } = useTheme();
  const [feedback, setFeedback] = useState('');
  const [pasting, setPasting] = useState(false);
  const field = keyFields[kind];
  const required = kind === 'tmdbToken';
  const muted = { color: theme.onSurfaceVariant };
  const border = { borderColor: theme.outline };

  async function paste() {
    if (pasting || busy) return;
    void Haptics.selectionAsync().catch(() => {});
    setPasting(true);
    setFeedback('');
    try {
      const text = (await Clipboard.getStringAsync()).trim();
      if (text) onChange(text);
      else setFeedback('The clipboard is empty.');
    } catch {
      setFeedback('Could not read the clipboard. You can paste using the keyboard.');
    } finally {
      setPasting(false);
    }
  }

  function openHelp() {
    void Haptics.selectionAsync().catch(() => {});
    void Linking.openURL(field.url).catch(() => setFeedback('Could not open the link. Try again.'));
  }

  return (
    <View style={[styles.card, border, { backgroundColor: theme.surfaceCard }]}>
      <View style={styles.fieldHeader}>
        <Text style={[styles.flex, typography.titleSm, { color: theme.onSurface }]}>{field.title}</Text>
        <View style={[styles.chip, border, { backgroundColor: theme.surface }]}>
          <Text style={[typography.labelSm, { color: required ? theme.onSurface : theme.onSurfaceVariant }]}>
            {required ? 'Required' : 'Optional'}
          </Text>
        </View>
      </View>
      <View style={[styles.inputRow, border, { backgroundColor: theme.surface }]}>
        <TextInput accessibilityLabel={field.title} value={value} editable={!busy && !pasting}
          placeholder={field.placeholder} placeholderTextColor={theme.onSurfaceVariant}
          autoCapitalize="none" autoCorrect={false} secureTextEntry keyboardAppearance={theme.mode}
          onChangeText={(text) => { setFeedback(''); onChange(text); }}
          style={[styles.input, typography.bodyMd, { color: theme.onSurface }]} />
        <Pressable accessibilityRole="button" accessibilityLabel={`Paste ${field.title}`}
          accessibilityState={{ disabled: busy || pasting, busy: pasting }} disabled={busy || pasting}
          onPress={() => void paste()} hitSlop={spacing.gutterXs}
          style={[styles.chip, border, { backgroundColor: theme.surfaceCard }]}>
          <Text style={[typography.labelSm, { color: theme.onSurface }]}>Paste</Text>
        </Pressable>
      </View>
      {(error || feedback || (busy && value.trim())) && (
        <Text accessibilityRole={error ? 'alert' : undefined} accessibilityLiveRegion="polite"
          style={[typography.labelSm, { color: theme.onSurface }]}>
          {error || feedback || 'Verifying…'}
        </Text>
      )}
      <Text style={[typography.labelSm, muted, styles.help]}>
        {!required && 'Unlocks IMDb ratings & episode heatmaps. You can add this later in Settings · '}
        <Text accessibilityRole="link" onPress={openHelp} style={!required && styles.underlined}>{field.link}</Text>
      </Text>
    </View>
  );
}

export default function ApiKeySetupScreen() {
  const { theme } = useTheme();
  const settings = useSettings();
  const insets = useSafeAreaInsets();
  const [token, setToken] = useState(settings.tmdbToken ?? '');
  const [key, setKey] = useState(settings.omdbApiKey ?? '');
  const [errors, setErrors] = useState<Partial<Record<Credential, string>>>({});
  const [saveError, setSaveError] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const muted = { color: theme.onSurfaceVariant };
  const border = { borderColor: theme.outline };
  const web = Platform.OS === 'web';

  async function submit() {
    if (submitting.current || !token.trim()) return;
    submitting.current = true;
    setBusy(true);
    setErrors({});
    setSaveError('');
    Keyboard.dismiss();
    try {
      const invalid = await settings.saveOnboardingKeys(token, key);
      if (invalid) setErrors(invalid);
      else router.push('/onboarding/import');
    } catch {
      setSaveError('Could not save your setup on this device. Try again.');
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.screen, {
        backgroundColor: theme.surface, paddingTop: insets.top + spacing.gutterLg,
        paddingLeft: insets.left + spacing.pageMargin, paddingRight: insets.right + spacing.pageMargin,
      }]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <OnboardingBack disabled={busy} onPress={() => router.canGoBack() ? router.back() : router.replace('/onboarding/auth')} />
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={[typography.headlineLg, { color: theme.onSurface }]}>Connect Your Keys</Text>
            <Text style={[typography.bodyMd, muted]}>Mark connects directly to TMDB and OMDb from your device.</Text>
          </View>
        </View>

        <View style={[styles.banner, border, { backgroundColor: theme.surfaceCard }]}>
          <View style={[styles.badgeIcon, border, { backgroundColor: theme.surface }]}>
            <OnboardingIcon name="keyShield" color={theme.onSurface} />
          </View>
          <View style={[styles.flex, styles.copy]}>
            <Text style={[typography.labelMd, { color: theme.onSurface }]}>
              {web ? 'Stored in This Browser Session' : 'Stored Locally & Encrypted'}
            </Text>
            <Text style={[typography.labelSm, muted, styles.help]}>
              {web
                ? 'Your keys stay in this browser session and are sent only to the provider you use.'
                : 'Your keys are saved directly in your device’s secure keychain. They are sent only to TMDB or OMDb to make requests.'}
            </Text>
          </View>
        </View>

        <View style={styles.fields}>
          <KeyCard kind="tmdbToken" value={token} error={errors.tmdbToken} busy={busy} onChange={(value) => {
            setToken(value); setErrors((previous) => ({ ...previous, tmdbToken: undefined }));
          }} />
          <KeyCard kind="omdbApiKey" value={key} error={errors.omdbApiKey} busy={busy} onChange={(value) => {
            setKey(value); setErrors((previous) => ({ ...previous, omdbApiKey: undefined }));
          }} />
        </View>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.gutterXl }]}>
        {!!saveError && <Text accessibilityRole="alert" style={[typography.bodyMd, { color: theme.onSurface }]}>{saveError}</Text>}
        <OnboardingPrimary label={busy ? 'Verifying…' : 'Verify & Continue'} busy={busy}
          disabled={!token.trim()} onPress={() => void submit()} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  header: { gap: spacing.gutterMd },
  copy: { gap: spacing.gutterXs },
  content: { gap: spacing.gutterLg, paddingBottom: spacing.gutterLg },
  banner: {
    flexDirection: 'row', alignItems: 'flex-start', gap: spacing.gutterMd,
    padding: spacing.gutterMd, borderWidth: elevation.borderWidth, borderRadius: radius.lg,
  },
  badgeIcon: { padding: spacing.gutterSm, borderWidth: elevation.borderWidth, borderRadius: radius.full },
  fields: { gap: spacing.gutterMd },
  card: {
    gap: spacing.gutterMd, padding: spacing.gutterLg, borderWidth: elevation.borderWidth, borderRadius: radius.lg,
  },
  fieldHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm },
  chip: { paddingHorizontal: spacing.gutterSm, paddingVertical: spacing.gutterXs, borderWidth: elevation.borderWidth, borderRadius: radius.full },
  inputRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.gutterSm, paddingStart: spacing.gutterMd,
    paddingEnd: spacing.gutterXs, borderWidth: elevation.borderWidth, borderRadius: radius.default,
  },
  input: { flex: 1, minWidth: 0, paddingVertical: spacing.gutterSm },
  help: { lineHeight: typography.bodyMd.lineHeight },
  underlined: { textDecorationLine: 'underline' },
  footer: { gap: spacing.gutterSm, paddingTop: spacing.gutterMd },
});
