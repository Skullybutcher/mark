import { StyleSheet, Text, View } from 'react-native';

import { useThemeContext } from '@/context/ThemeContext';

export function ShellPlaceholder({ title }: { title: string }) {
  const { theme } = useThemeContext();

  return (
    <View style={[styles.container, { backgroundColor: theme.surface }]}>
      <Text style={[styles.title, { color: theme.onSurface }]}>{title}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 18,
  },
});
