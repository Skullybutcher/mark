import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';

import { LiquidSplitTabBar } from '@/components/LiquidSplitTabBar';
import { useThemeContext } from '@/context/ThemeContext';

export default function TabLayout() {
  const { theme } = useThemeContext();

  return (
    <Tabs
      screenOptions={{ headerShown: false }}
      tabBar={(props) => <LiquidSplitTabBar {...props} isDark={theme.mode === 'dark'} />}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home-outline" color={color as string} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="watched"
        options={{
          title: 'Watched',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="eye-outline" color={color as string} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="watchlist"
        options={{
          title: 'Watchlist',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bookmark-outline" color={color as string} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
