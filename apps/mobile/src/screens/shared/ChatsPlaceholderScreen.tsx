import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card, SosPillButton } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { useTheme } from '../../theme/tokens';

export function ChatsPlaceholderScreen({ onOpenSos }: { onOpenSos?: () => void }) {
  const { palette } = useTheme();
  const { user } = useApp();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Связь с персоналом</Text>
        {user?.role === 'PATIENT' && onOpenSos && <SosPillButton onPress={onOpenSos} />}
      </View>

      <View style={styles.content}>
        <Card tinted style={{ marginBottom: 14 }}>
          <View style={styles.bannerRow}>
            <Ionicons name="chatbubbles-outline" size={24} color={palette.primary} />
            <View style={{ flex: 1 }}>
              <Badge label="Release 2" variant="info" />
              <Text style={[styles.cardTitle, { color: palette.textPrimary, marginTop: 6 }]}>
                Чаты с врачом и дежурной медсестрой
              </Text>
              <Text style={[styles.cardDesc, { color: palette.textMuted }]}>
                Согласно User Story Map, текстовые чаты запланированы на Release 2. В Release 1 для
                оперативной связи пациента с дежурным персоналом используется тревожная кнопка SOS.
              </Text>
            </View>
          </View>
        </Card>

        <Card>
          <Text style={[styles.contactTitle, { color: palette.textPrimary }]}>
            Дежурные контакты отделения
          </Text>
          <Text style={[styles.contactLine, { color: palette.textMuted }]}>
            • Лечащий врач: Смирнов Алексей Владимирович
          </Text>
          <Text style={[styles.contactLine, { color: palette.textMuted }]}>
            • Дежурная медсестра: Ковалева Е.Н.
          </Text>
        </Card>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  title: { fontSize: 18, fontWeight: '700' },
  content: { padding: 16 },
  bannerRow: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  cardTitle: { fontSize: 15, fontWeight: '700' },
  cardDesc: { fontSize: 12, lineHeight: 18, marginTop: 4 },
  contactTitle: { fontSize: 14, fontWeight: '700', marginBottom: 8 },
  contactLine: { fontSize: 12, marginBottom: 4 },
});
