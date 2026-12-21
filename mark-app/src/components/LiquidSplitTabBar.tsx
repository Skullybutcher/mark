import React from 'react';
import { View, Pressable, Text, StyleSheet, Platform, type ViewStyle } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import Animated, { Easing, FadeIn, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';

import { themes } from '@/theme';

type Props = BottomTabBarProps & { isDark: boolean };

const PILL_TRANSITION = LinearTransition.duration(360)
  .easing(Easing.inOut(Easing.cubic))
  .reduceMotion(ReduceMotion.System);
const LABEL_TRANSITION = FadeIn.duration(240).reduceMotion(ReduceMotion.System);
const COMPACT_TAB_WIDTH = 58;
const PILL_GAP = 10;

function GlassPill({
  isDark,
  layoutStyle,
  children,
}: {
  isDark: boolean;
  layoutStyle: ViewStyle;
  children: React.ReactNode;
}) {
  const useNativeGlass = Platform.OS === 'ios' && isLiquidGlassAvailable();
  const theme = themes[isDark ? 'dark' : 'light'];
  const pillStyle = [styles.pill, { borderColor: theme.glassBorder }];

  if (useNativeGlass) {
    return (
      <Animated.View layout={PILL_TRANSITION} style={[styles.pillFrame, layoutStyle]}>
        <GlassView
          style={pillStyle}
          glassEffectStyle="regular"
          isInteractive
          colorScheme={isDark ? 'dark' : 'light'}
        >
          {children}
        </GlassView>
      </Animated.View>
    );
  }

  return (
    <Animated.View layout={PILL_TRANSITION} style={[styles.pillFrame, layoutStyle]}>
      <BlurView
        intensity={isDark ? 60 : 75}
        tint={isDark ? 'dark' : 'light'}
        style={[
          pillStyle,
          { backgroundColor: theme.glassBg },
        ]}
      >
        {children}
      </BlurView>
    </Animated.View>
  );
}

export function LiquidSplitTabBar({ state, descriptors, emitter, navigateToTab, insets, isDark }: Props) {
  const activeIndex = state.index;

  // Group contiguous inactive routes on the left & right of the active tab
  const leftRoutes = state.routes.slice(0, activeIndex);
  const activeRoute = state.routes[activeIndex];
  const rightRoutes = state.routes.slice(activeIndex + 1);

  const theme = themes[isDark ? 'dark' : 'light'];
  const activeColor = theme.primary;
  const inactiveColor = theme.inactiveIcon;

  const handlePress = (routeKey: string, isFocused: boolean) => {
    Haptics.selectionAsync();
    const event = emitter.emit({
      type: 'tabPress',
      target: routeKey,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      navigateToTab(routeKey);
    }
  };

  const renderIconButton = (route: typeof activeRoute) => {
    const { options } = descriptors[route.key];
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityLabel={options.title ?? route.name}
        accessibilityState={{ selected: false }}
        onPress={() => handlePress(route.key, false)}
        style={styles.iconOnlyBtn}
      >
        {options.tabBarIcon?.({ focused: false, color: inactiveColor, size: 20 })}
      </Pressable>
    );
  };

  const activeOptions = descriptors[activeRoute.key].options;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.container, { bottom: Math.max(insets.bottom, 20) }]}
    >
      <GlassPill isDark={isDark} layoutStyle={{ width: COMPACT_TAB_WIDTH * leftRoutes.length }}>
        <View style={styles.groupRow}>{leftRoutes.map(renderIconButton)}</View>
      </GlassPill>

      <GlassPill isDark={isDark} layoutStyle={{
        flex: 1,
        minWidth: 0,
        marginStart: leftRoutes.length ? PILL_GAP : 0,
        marginEnd: rightRoutes.length ? PILL_GAP : 0,
      }}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: true }}
          onPress={() => handlePress(activeRoute.key, true)}
          style={styles.activeBtn}
        >
          {activeOptions.tabBarIcon?.({ focused: true, color: activeColor, size: 20 })}
          <Animated.View key={activeRoute.key} entering={LABEL_TRANSITION}>
            <Text style={[styles.activeLabel, { color: activeColor }]}>
              {activeOptions.title ?? activeRoute.name}
            </Text>
          </Animated.View>
        </Pressable>
      </GlassPill>

      <GlassPill isDark={isDark} layoutStyle={{ width: COMPACT_TAB_WIDTH * rightRoutes.length }}>
        <View style={styles.groupRow}>{rightRoutes.map(renderIconButton)}</View>
      </GlassPill>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: '4.1%',
    right: '4.1%',
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
  },
  pillFrame: { overflow: 'hidden' },
  pill: {
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    overflow: 'hidden',
  },
  groupRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconOnlyBtn: {
    width: 44,
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeBtn: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
  },
  activeLabel: {
    fontSize: 13,
    fontWeight: '500',
    letterSpacing: -0.2,
  },
});
