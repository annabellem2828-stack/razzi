import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts } from './ui';

/** An empty profile section: "yours to fill." in the same style as "all caught up." */
export function YoursToFill() {
  return (
    <View style={s.wrap}>
      <Text style={s.title}>
        yours to <Text style={s.mark}>fill</Text>
        <Text style={s.dot}>.</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingTop: 90, paddingBottom: 40, alignItems: 'center' },
  title: { fontFamily: fonts.serifItalic, fontSize: 22, lineHeight: 26, color: colors.muted },
  mark: { backgroundColor: '#DDD3F3' },
  dot: { fontFamily: fonts.serif, color: '#A99BCB' },
});
