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

export function DoctorPatientsScreen() {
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
    const counts = new Map<string, number>();
    for (const c of cases) {
      counts.set(c.wardNumber, (counts.get(c.wardNumber) || 0) + 1);
    }
    return [
      { key: 'ALL', label: `Все (${cases.length})` },
      ...[...counts.entries()].map(([ward, count]) => ({
        key: ward,
        label: `Палата ${ward} (${count})`,
      })),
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
            <Text style={styles.avatarText}>{user?.initials || 'СА'}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.doctorName, { color: palette.textPrimary }]}>
              {user?.fullName}
            </Text>
            <Text style={[styles.doctorMeta, { color: palette.textMuted }]}>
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
          placeholder="Поиск по ФИО, палате, диагнозу..."
        />

        <View style={{ marginVertical: 12 }}>
          <FilterChips
            options={wardChips}
            selected={selectedWard}
            onSelect={setSelectedWard}
          />
        </View>

        {loading ? (
          <ActivityIndicator style={{ marginTop: 32 }} color={palette.primary} />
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
              <Text style={[styles.diagnosis, { color: palette.textPrimary }]}>
                Диагноз: {c.diagnosis}
              </Text>
              <Text style={[styles.subInfo, { color: palette.textMuted }]}>
                Срок лечения до {formatRuDate(c.treatmentEndDate)} • Документов PDF: {c.documentCount}
              </Text>

              <TouchableOpacity
                onPress={() => navigation.navigate('DoctorEmr', { caseId: c.id })}
                style={[styles.emkBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={styles.emkBtnText}>Открыть полную ЭМК ↗</Text>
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
  doctorName: { fontSize: 15, fontWeight: '700' },
  doctorMeta: { fontSize: 11, marginTop: 1 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  patientName: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  diagnosis: { fontSize: 12, marginBottom: 4 },
  subInfo: { fontSize: 11, marginBottom: 12 },
  emkBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 11,
    alignItems: 'center',
  },
  emkBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
});
