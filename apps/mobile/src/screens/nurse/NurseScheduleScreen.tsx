import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import { Prescription, formatLocalDateKey } from '@hospital/shared';
import { Badge, Card, DateStrip, FilterChips } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function NurseScheduleScreen() {
  const navigation = useNavigation<any>();
  const { palette } = useTheme();
  const { client, lastUpdatedTick, notificationSettings } = useApp();

  const [selectedDate, setSelectedDate] = useState(() => formatLocalDateKey(new Date()));
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING' | 'DONE' | 'CANCELLED'>('ALL');
  const [items, setItems] = useState<Prescription[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const scheduleList = await client.getSchedule({ date: selectedDate });
      const sorted = [...scheduleList].sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
      );
      setItems(sorted);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client, selectedDate]);

  useEffect(() => {
    loadAll();
  }, [loadAll, lastUpdatedTick]);

  const counts = useMemo(
    () => ({
      all: items.length,
      pending: items.filter((i) => i.status === 'PENDING').length,
      done: items.filter((i) => i.status === 'DONE').length,
      cancelled: items.filter((i) => i.status === 'CANCELLED').length,
    }),
    [items],
  );

  const filtered = useMemo(() => {
    const list =
      statusFilter === 'ALL' ? items : items.filter((i) => i.status === statusFilter);
    return [...list].sort(
      (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
    );
  }, [items, statusFilter]);

  const handleToggleStatus = async (item: Prescription) => {
    if (item.status === 'CANCELLED') return;
    const next = item.status === 'DONE' ? 'PENDING' : 'DONE';
    await client.updatePrescriptionStatus(item.id, next);
    if (notificationSettings.procedureVibration) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    }
    await loadAll();
  };

  const handleCancel = (item: Prescription) => {
    Alert.alert('Отменить назначение?', `${item.title} (${item.patientName})`, [
      { text: 'Нет', style: 'cancel' },
      {
        text: 'Отменить',
        style: 'destructive',
        onPress: async () => {
          await client.updatePrescriptionStatus(item.id, 'CANCELLED');
          await loadAll();
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Назначения смены</Text>
        <TouchableOpacity
          onPress={() =>
            navigation.navigate('CreatePrescription', {
              mode: 'nurse',
              defaultDate: selectedDate,
            })
          }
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
              loadAll();
            }}
          />
        }
      >
        <DateStrip selectedDate={selectedDate} onSelectDate={setSelectedDate} />

        <View style={{ marginVertical: 12 }}>
          <FilterChips
            options={[
              { key: 'ALL', label: `Все (${counts.all})` },
              { key: 'PENDING', label: `Ожидают (${counts.pending})` },
              { key: 'DONE', label: `Выполнено (${counts.done})` },
              { key: 'CANCELLED', label: `Отменено (${counts.cancelled})` },
            ]}
            selected={statusFilter}
            onSelect={(k) => setStatusFilter(k as typeof statusFilter)}
          />
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 28 }} color={palette.primary} />
        ) : filtered.length === 0 ? (
          <Card>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              По выбранному фильтру на эту дату задач нет.
            </Text>
          </Card>
        ) : (
          filtered.map((item) => {
            const isDone = item.status === 'DONE';
            const isCancelled = item.status === 'CANCELLED';
            const time = new Date(item.scheduledAt).toLocaleTimeString('ru-RU', {
              hour: '2-digit',
              minute: '2-digit',
            });
            return (
              <Card
                key={item.id}
                style={{ marginBottom: 10, opacity: isCancelled ? 0.65 : 1 }}
              >
                <View style={styles.topRow}>
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '800' }}>
                    {time}
                  </Text>
                  <Badge label={`Палата ${item.wardNumber ?? '204'}`} variant="info" />
                  <Text
                    style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700', flex: 1 }}
                    numberOfLines={1}
                  >
                    {item.patientName}
                  </Text>
                  {isCancelled && <Badge label="Отменено" variant="neutral" />}
                </View>

                <Text style={[styles.rxTitle, { color: palette.textPrimary }]}>
                  {item.type === 'MEDICATION' ? '💊 ' : '💨 '}
                  {item.title}
                </Text>
                {(!!item.instructions || !!item.locationOrNote) && (
                  <Text style={[styles.rxSub, { color: palette.textMuted }]}>
                    {item.instructions}
                    {item.instructions && item.locationOrNote ? ' • ' : ''}
                    {item.locationOrNote ?? ''}
                  </Text>
                )}

                {!isCancelled && (
                  <View style={styles.actionsRow}>
                    <TouchableOpacity
                      onPress={() => handleToggleStatus(item)}
                      style={[
                        styles.actionBtn,
                        {
                          flex: 1,
                          backgroundColor: isDone ? palette.successTint : palette.primary,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: isDone ? palette.success : '#FFFFFF',
                          fontSize: 11,
                          fontWeight: '700',
                        }}
                      >
                        {isDone ? '✓ Выполнено (снять)' : '✓ Отметить выполненным'}
                      </Text>
                    </TouchableOpacity>
                    {!isDone && (
                      <TouchableOpacity
                        onPress={() => handleCancel(item)}
                        style={[
                          styles.cancelSmallBtn,
                          { backgroundColor: palette.dangerTint },
                        ]}
                      >
                        <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>
                          Отменить
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              </Card>
            );
          })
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
  addBtn: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8 },
  addBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  container: { padding: 16, paddingBottom: 28 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  rxTitle: { fontSize: 13, fontWeight: '700' },
  rxSub: { fontSize: 11, marginTop: 2, marginBottom: 10 },
  actionsRow: { flexDirection: 'row', gap: 8 },
  actionBtn: { borderRadius: RADII.pill, paddingVertical: 9, alignItems: 'center' },
  cancelSmallBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
});
