import { lazy, Suspense, useCallback, useEffect, useRef } from 'react';
import { Platform, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import type { WebView as WebViewHandle } from 'react-native-webview';

import { isPublicListMessage, logListExtraction, parsePublicListUrl, publicListError, publicListMobileUserAgent, publicListScript } from '@/lib/import-links';
import { uniqueImportCandidates, type ImportCandidate } from '@/lib/importer';

const WebView = lazy(() => import('react-native-webview'));
const viewport = { width: 390, height: 844 };
export const canExtractPublicLists = !!TurboModuleRegistry.get('RNCWebViewModule');

export type HiddenListExtractorProps = {
  url: string | null;
  onExtracted: (candidates: ImportCandidate[]) => void;
  onError: (message: string) => void;
};

export function HiddenListExtractor({ url, onExtracted, onError }: HiddenListExtractorProps) {
  const webView = useRef<WebViewHandle>(null);
  const settled = useRef(false);
  const loadedUrl = useRef<string | null>(null);
  const pageTitle = useRef('');
  const watchdog = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const list = url ? parsePublicListUrl(url) : null;

  const fail = useCallback((reason: string, title = pageTitle.current) => {
    if (settled.current) return;
    settled.current = true;
    clearTimeout(watchdog.current);
    logListExtraction('timeout', { reason, pageTitle: title.trim().slice(0, 120) });
    onError(publicListError);
  }, [onError]);

  useEffect(() => {
    if (!url) return;
    settled.current = false;
    loadedUrl.current = null;
    watchdog.current = setTimeout(() => fail('page did not finish loading'), 15_000);
    return () => clearTimeout(watchdog.current);
  }, [fail, url]);

  if (!list || !canExtractPublicLists) return null;

  return (
    <View collapsable={false} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={styles.hidden}>
      <Suspense fallback={null}>
        <WebView ref={webView} source={{ uri: list.url }}
          containerStyle={styles.viewport} style={styles.viewport}
          userAgent={Platform.OS === 'android' ? publicListMobileUserAgent : undefined}
          javaScriptEnabled domStorageEnabled sharedCookiesEnabled
          originWhitelist={['*']} thirdPartyCookiesEnabled={false}
          allowFileAccess={false} geolocationEnabled={false} setSupportMultipleWindows={false}
          onShouldStartLoadWithRequest={(request) => request.url === 'about:blank'
            || (!settled.current && parsePublicListUrl(request.url)?.source === list.source)}
          onNavigationStateChange={(state) => { pageTitle.current = state.title ?? ''; }}
          onLoadEnd={({ nativeEvent }) => {
            const page = parsePublicListUrl(nativeEvent.url);
            if (settled.current || page?.source !== list.source || loadedUrl.current === page.url) return;
            loadedUrl.current = page.url;
            clearTimeout(watchdog.current);
            watchdog.current = setTimeout(() => fail('no titles found after polling'), 16_000);
            webView.current?.injectJavaScript(publicListScript(list.source));
          }}
          onError={({ nativeEvent }) => fail(`load error ${nativeEvent.code}`)}
          onHttpError={({ nativeEvent }) => {
            if (parsePublicListUrl(nativeEvent.url)?.source === list.source) fail(`HTTP ${nativeEvent.statusCode}`);
          }}
          onMessage={({ nativeEvent }) => {
            const expectedPage = loadedUrl.current;
            if (settled.current || !expectedPage || nativeEvent.data.length > 1_500_000) return;
            try {
              const message = JSON.parse(nativeEvent.data) as Record<string, unknown>;
              if (typeof message?.pageUrl !== 'string' || !isPublicListMessage(nativeEvent.url, message.pageUrl, expectedPage)) return;
              const title = typeof message.pageTitle === 'string' ? message.pageTitle.trim().slice(0, 120) : pageTitle.current;
              if (message.type === 'timeout') {
                fail('no titles found after polling', title);
                return;
              }
              const { stage, candidates: values } = message;
              if (message.type !== 'result' || (stage !== 'webview-jsonld' && stage !== 'webview-dom')
                || !Array.isArray(values) || values.length > 5000) return;
              const candidates = uniqueImportCandidates(values.flatMap<ImportCandidate>((value: unknown) => {
                if (!value || typeof value !== 'object') return [];
                const { imdbId, title } = value as Record<string, unknown>;
                if (list.source === 'imdb') return typeof imdbId === 'string' && imdbId.length <= 11 ? [{ imdbId }] : [];
                return typeof title === 'string' && title.length <= 240 ? [{ title }] : [];
              }));
              if (!candidates.length) return;
              settled.current = true;
              clearTimeout(watchdog.current);
              logListExtraction(stage, { matched: candidates.length, pageTitle: title });
              onExtracted(candidates);
            } catch {
              // Ignore messages other than the extractor's list payload.
            }
          }} />
      </Suspense>
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { ...viewport, position: 'absolute', top: 0, left: -10_000, opacity: 0.01 },
  viewport: { ...viewport, flex: 0 },
});
