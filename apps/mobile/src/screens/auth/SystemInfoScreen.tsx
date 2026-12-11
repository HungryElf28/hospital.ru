import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Badge, Card } from '../../components/UiKit';
import { useTheme } from '../../theme/tokens';

export function SystemInfoScreen() {
  const navigation = useNavigation();
  const route = useRoute<any>();
  const topic: 'egisz' | 'rules' = route.params?.topic || 'egisz';
  const { palette } = useTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[
            styles.backBtn,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Ionicons name="arrow-back" size={18} color={palette.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {topic === 'egisz' ? 'Защищённый контур ЕГИСЗ' : 'Распорядок дня отделения'}
        </Text>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        {topic === 'egisz' ? (
          <Card>
            <Badge label="ЕГИСЗ • Защита данных" variant="success" />
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              Безопасность медицинских сведений
            </Text>
            <Text style={[styles.body, { color: palette.textMuted }]}>
              Доступ к электронной медицинской карте разграничен по ролям (Пациент, Врач,
              Медсестра). Пациент просматривает только собственную карту, медработник имеет
              Read-Only доступ к ЭМК, а редактирование осмотров и сроков лечения доступно
              только лечащему врачу.
            </Text>
          </Card>
        ) : (
          <Card>
            <Badge label="Режим стационара" variant="info" />
            <Text style={[styles.title, { color: palette.textPrimary }]}>
              Ежедневный распорядок отделения
            </Text>
            <View style={{ gap: 8, marginTop: 8 }}>
              {[
                '07:30 — Измерение температуры, утренние процедуры',
                '08:30 — Завтрак, утренний приём медикаментов',
                '09:30 — Врачебный обход палат',
                '13:00 — Обед',
                '14:30 — Тихий час',
                '18:00 — Ужин, вечерний приём медикаментов',
                '22:00 — Отбой',
              ].map((line) => (
                <Text key={line} style={[styles.body, { color: palette.textPrimary }]}>
                  • {line}
                </Text>
              ))}
            </View>
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '800', flex: 1 },
  container: { padding: 16 },
  title: { fontSize: 16, fontWeight: '800', marginTop: 10, marginBottom: 8 },
  body: { fontSize: 13, lineHeight: 20 },
});
