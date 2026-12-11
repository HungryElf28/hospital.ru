import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Prescription, formatLocalDateKey } from '@hospital/shared';
import { Badge, Card, DateStrip } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { useTheme } from '../../theme/tokens';

export function DoctorScheduleScreen() {
  const navigation = useNavigation<any>();
  const { palette } = useTheme();
  const { client, lastUpdatedTick } = useApp();

  const [selectedDate, setSelectedDate] = useState(() => formatLocalDateKey(new Date()));
  const [items, setItems] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadSchedule = useCallback(async () => {
    try {
      const list = await client.getSchedule({ date: selectedDate });
      setItems(
        [...list].sort(
          (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
        ),
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client, selectedDate]);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule, lastUpdatedTick]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>
          График и операции врача
        </Text>
        <TouchableOpacity
          onPress={() => navigation.navigate('DoctorPatientsTab')}
          style={[styles.addBtn, { backgroundColor: palette.primary }]}
        >
          <Text style={styles.addBtnText}>+ Назначить</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadSchedule();
            }}
          />
        }
      >
        <DateStrip selectedDate={selectedDate} onSelectDate={setSelectedDate} />

        <View style={{ marginTop: 16 }}>
          {loading ? (
            <ActivityIndicator color={palette.primary} />
          ) : items.length === 0 ? (
            <Card>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                На выбранную дату процедур и операций не запланировано.
              </Text>
            </Card>
          ) : (
            items.map((item) => {
              const isSurgery = item.type === 'SURGERY';
              const time = new Date(item.scheduledAt).toLocaleTimeString('ru-RU', {
                hour: '2-digit',
                minute: '2-digit',
              });
              return (
                <Card
                  key={item.id}
                  style={{
                    marginBottom: 10,
                    borderColor: isSurgery ? palette.danger : palette.border,
                  }}
                >
                  <View style={styles.topRow}>
                    <Text
                      style={{
                        color: isSurgery ? palette.danger : palette.primary,
                        fontSize: 12,
                        fontWeight: '800',
                      }}
                    >
                      {time}
                    </Text>
                    {isSurgery ? (
                      <Badge label="⚡ ХИРУРГИЯ / МАНИПУЛЯЦИЯ" variant="danger" />
                    ) : item.status === 'DONE' ? (
                      <Badge label="✓ Выполнено" variant="success" />
                    ) : (
                      <Badge label="⏳ Запланировано" variant="info" />
                    )}
                  </View>
                  <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
                    {item.title}
                  </Text>
                  <Text style={[styles.itemMeta, { color: palette.textMuted }]}>
                    Пациент: {item.patientName} (Палата №{item.wardNumber})
                    {item.locationOrNote ? ` • ${item.locationOrNote}` : ''}
                  </Text>
                </Card>
              );
            })
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  title: { fontSize: 17, fontWeight: '800' },
  addBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  addBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  container: { padding: 16, paddingBottom: 28 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  itemTitle: { fontSize: 14, fontWeight: '700' },
  itemMeta: { fontSize: 11, marginTop: 3 },
});
