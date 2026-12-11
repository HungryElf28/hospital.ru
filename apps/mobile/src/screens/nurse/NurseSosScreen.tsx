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
import { SosAlert } from '@hospital/shared';
import { Badge, Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function NurseSosScreen() {
  const { palette } = useTheme();
  const { client, acceptSos, lastUpdatedTick } = useApp();

  const [alerts, setAlerts] = useState<SosAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadAlerts = useCallback(async () => {
    try {
      const list = await client.getSosAlerts();
      setAlerts(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client]);

  useEffect(() => {
    loadAlerts();
  }, [loadAlerts, lastUpdatedTick]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: palette.textPrimary }]}>Журнал SOS и Чаты</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadAlerts();
            }}
          />
        }
      >
        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Экстренные вызовы с палат (US-15)
        </Text>

        {loading ? (
          <ActivityIndicator color={palette.primary} style={{ marginVertical: 16 }} />
        ) : alerts.length === 0 ? (
          <Card style={{ marginBottom: 18 }}>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              Активных и недавних вызовов SOS нет. При нажатии кнопки пациентом сигнал появится
              здесь и на всплывающем экране тревоги.
            </Text>
          </Card>
        ) : (
          alerts.map((alert) => {
            const isActive = alert.status === 'ACTIVE';
            return (
              <Card
                key={alert.id}
                style={{
                  marginBottom: 10,
                  borderColor: isActive ? palette.danger : palette.border,
                }}
              >
                <View style={styles.topRow}>
                  <Badge label={`ПАЛАТА №${alert.wardNumber}`} variant="danger" />
                  <Badge
                    label={isActive ? 'АКТИВНЫЙ ВЫЗОВ' : 'ПРИНЯТ'}
                    variant={isActive ? 'danger' : 'success'}
                  />
                  <Text style={{ color: palette.textMuted, fontSize: 11, marginLeft: 'auto' }}>
                    {new Date(alert.createdAt).toLocaleTimeString('ru-RU', {
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit',
                    })}
                  </Text>
                </View>

                <Text style={[styles.patientName, { color: palette.textPrimary }]}>
                  {alert.patientName}, {alert.patientAge} лет
                </Text>
                <Text style={[styles.diag, { color: palette.textMuted }]}>
                  {alert.diagnosis} • {alert.doctorName}
                </Text>

                {isActive ? (
                  <TouchableOpacity
                    onPress={() => acceptSos(alert.id)}
                    style={[styles.acceptBtn, { backgroundColor: palette.success }]}
                  >
                    <Text style={styles.acceptText}>✓ ПРИНЯЛ ВЫЗОВ (ПРИБЫЛ)</Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={{ color: palette.success, fontSize: 11, fontWeight: '700' }}>
                    Принято: {alert.acceptedByName || 'Дежурный сотрудник'}
                  </Text>
                )}
              </Card>
            );
          })
        )}

        <Text style={[styles.sectionTitle, { color: palette.textPrimary, marginTop: 14 }]}>
          Чаты с пациентами
        </Text>
        <Card tinted>
          <Badge label="Release 2" variant="info" />
          <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700', marginTop: 6 }}>
            Текстовые чаты запланированы на Release 2
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 4 }}>
            В текущем Release 1 (MVP) раздел сфокусирован на мгновенном приёме и журнале сигналов SOS.
          </Text>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: { paddingHorizontal: 16, paddingVertical: 10 },
  title: { fontSize: 18, fontWeight: '800' },
  container: { padding: 16, paddingBottom: 32 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 10 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  patientName: { fontSize: 14, fontWeight: '800' },
  diag: { fontSize: 11, marginTop: 2, marginBottom: 10 },
  acceptBtn: { borderRadius: RADII.pill, paddingVertical: 11, alignItems: 'center' },
  acceptText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
});
