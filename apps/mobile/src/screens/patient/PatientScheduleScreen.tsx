import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Prescription, formatLocalDateKey } from '@hospital/shared';
import { Badge, Card, DateStrip, SosPillButton } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

export function PatientScheduleScreen({ onOpenSos }: { onOpenSos: () => void }) {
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

  const medications = useMemo(
    () => items.filter((i) => i.type === 'MEDICATION'),
    [items],
  );
  const procedures = useMemo(
    () => items.filter((i) => i.type !== 'MEDICATION'),
    [items],
  );

  const renderStatusBadge = (item: Prescription) => {
    if (item.status === 'DONE') {
      const time = item.completedAt ? ` в ${formatTime(item.completedAt)}` : '';
      return <Badge label={`✓ Выполнено${time}`} variant="success" />;
    }
    if (item.status === 'CANCELLED') {
      return <Badge label="Отменено" variant="neutral" />;
    }
    return <Badge label="⏳ Ожидает" variant="info" />;
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Моё расписание</Text>
        <SosPillButton onPress={onOpenSos} />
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

        {loading ? (
          <ActivityIndicator style={{ marginTop: 32 }} color={palette.primary} />
        ) : (
          <>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Приём медикаментов
            </Text>
            {medications.length === 0 ? (
              <Card style={{ marginBottom: 14 }}>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                  На выбранную дату приём препаратов не назначен.
                </Text>
              </Card>
            ) : (
              medications.map((item) => (
                <Card key={item.id} style={{ marginBottom: 10 }}>
                  <View style={styles.row}>
                    <View style={[styles.timeBox, { backgroundColor: palette.surfaceAlt }]}>
                      <Text style={[styles.timeText, { color: palette.textPrimary }]}>
                        {formatTime(item.scheduledAt)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
                        {item.title}
                      </Text>
                      {!!item.instructions && (
                        <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                          {item.instructions}
                        </Text>
                      )}
                    </View>
                    {renderStatusBadge(item)}
                  </View>
                </Card>
              ))
            )}

            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Процедуры и обследования
            </Text>
            {procedures.length === 0 ? (
              <Card>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                  На выбранную дату процедур нет.
                </Text>
              </Card>
            ) : (
              procedures.map((item) => (
                <Card key={item.id} style={{ marginBottom: 10 }}>
                  <View style={styles.row}>
                    <View style={[styles.timeBox, { backgroundColor: palette.surfaceAlt }]}>
                      <Text style={[styles.timeText, { color: palette.textPrimary }]}>
                        {formatTime(item.scheduledAt)}
                      </Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemTitle, { color: palette.textPrimary }]}>
                        {item.title}
                      </Text>
                      <Text style={[styles.itemSub, { color: palette.textMuted }]}>
                        {item.locationOrNote || item.instructions}
                      </Text>
                    </View>
                    {renderStatusBadge(item)}
                  </View>
                </Card>
              ))
            )}
          </>
        )}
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
  title: { fontSize: 18, fontWeight: '800' },
  container: { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginTop: 18, marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  timeBox: {
    borderRadius: RADII.nested,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  timeText: { fontSize: 12, fontWeight: '800' },
  itemTitle: { fontSize: 13, fontWeight: '700' },
  itemSub: { fontSize: 11, marginTop: 2 },
});
