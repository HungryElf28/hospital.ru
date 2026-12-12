import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
import { Ionicons } from '@expo/vector-icons';
import { HospitalCaseSummary, formatRuDate, isTreatmentExpired } from '@hospital/shared';
import { Badge, Card, FilterChips, SearchBar } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function NursePatientsScreen() {
  const navigation = useNavigation<any>();
  const { palette } = useTheme();
  const { client, user, logout, lastUpdatedTick } = useApp();

  const [cases, setCases] = useState<HospitalCaseSummary[]>([]);
  const [search, setSearch] = useState('');
  const [selectedWard, setSelectedWard] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadCases = useCallback(async () => {
    try {
      const list = await client.getCases();
      setCases(list);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client]);

  useEffect(() => {
    loadCases();
  }, [loadCases, lastUpdatedTick]);

  const wardChips = useMemo(() => {
    const wards = Array.from(new Set(cases.map((c) => c.wardNumber)));
    return [
      { key: 'ALL', label: `Все (${cases.length})` },
      ...wards.map((w) => ({ key: w, label: `Палата ${w}` })),
    ];
  }, [cases]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return cases.filter((c) => {
      if (selectedWard !== 'ALL' && c.wardNumber !== selectedWard) return false;
      if (!q) return true;
      return (
        c.patientName.toLowerCase().includes(q) ||
        c.diagnosis.toLowerCase().includes(q) ||
        c.wardNumber.includes(q)
      );
    });
  }, [cases, selectedWard, search]);

  const openReadOnlyEmr = (caseId: string) => {
    navigation.navigate('ExaminationDetail', { caseId, readOnlyEmr: true });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadCases();
            }}
          />
        }
      >
        <View style={styles.header}>
          <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
            <Text style={styles.avatarText}>{user?.initials || 'КЕ'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.nurseName, { color: palette.textPrimary }]}>
              {user?.fullName}
            </Text>
            <Text style={[styles.nurseMeta, { color: palette.textMuted }]}>
              {user?.institutionName} • {user?.department} • {cases.length} пац.
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            style={[
              styles.iconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="settings-outline" size={18} color={palette.textPrimary} />
          </TouchableOpacity>
          <TouchableOpacity
            onPress={logout}
            style={[
              styles.iconBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="log-out-outline" size={18} color={palette.warning} />
          </TouchableOpacity>
        </View>

        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Поиск по пациентам, диагнозу или палате..."
        />

        <View style={{ marginVertical: 12 }}>
          <FilterChips
            options={wardChips}
            selected={selectedWard}
            onSelect={setSelectedWard}
          />
        </View>

        <View
          style={[
            styles.roBanner,
            { backgroundColor: palette.warningTint, borderColor: palette.warning },
          ]}
        >
          <Ionicons name="lock-closed" size={15} color={palette.warning} />
          <Text style={[styles.roBannerText, { color: palette.warning }]}>
            Режим медсестры: Read-Only доступ к ЭМК (US-11)
          </Text>
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 28 }} color={palette.primary} />
        ) : (
          filtered.map((c) => (
            <Card key={c.id} style={{ marginBottom: 12 }}>
              <View style={styles.badgesRow}>
                <Badge label={`Палата №${c.wardNumber}`} variant="info" />
                <Badge label={c.department} variant="success" />
                {isTreatmentExpired(c.treatmentEndDate) && (
                  <Badge label="Срок завершён" variant="warning" />
                )}
              </View>

              <Text style={[styles.patientName, { color: palette.textPrimary }]}>
                {c.patientName}, {c.patientAge} лет
              </Text>
              <Text style={[styles.diagMeta, { color: palette.textMuted }]}>
                Диагноз: {c.diagnosis} • {c.doctorName} • До {formatRuDate(c.treatmentEndDate)}
              </Text>

              <TouchableOpacity
                onPress={() => openReadOnlyEmr(c.id)}
                style={[
                  styles.roBtn,
                  { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                ]}
              >
                <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                  Лист назначений и осмотры (Read-Only) ↗
                </Text>
              </TouchableOpacity>
            </Card>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 16, paddingBottom: 28 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  nurseName: { fontSize: 15, fontWeight: '700' },
  nurseMeta: { fontSize: 11, marginTop: 1 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  roBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  roBannerText: { fontSize: 11, fontWeight: '700', flex: 1 },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  patientName: { fontSize: 15, fontWeight: '800', marginBottom: 3 },
  diagMeta: { fontSize: 11, marginBottom: 4 },
  highlight: { fontSize: 11, fontWeight: '600', marginBottom: 8 },
  roBtn: {
    marginTop: 6,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  modalOverlay: { flex: 1, justifyContent: 'center', padding: 18 },
  modalCard: { borderRadius: 20, padding: 18 },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    marginBottom: 12,
  },
  modalTitle: { fontSize: 15, fontWeight: '800' },
  modalSecTitle: { fontSize: 13, fontWeight: '700', marginBottom: 6 },
  modalRow: { borderBottomWidth: 1, paddingVertical: 8 },
  closeBtn: {
    marginTop: 14,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
});
