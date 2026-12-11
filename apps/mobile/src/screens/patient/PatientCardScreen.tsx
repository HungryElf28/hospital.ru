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
import { Ionicons } from '@expo/vector-icons';
import {
  HospitalCaseDetail,
  calcTreatmentDaysLeft,
  formatRuDate,
  isTreatmentExpired,
} from '@hospital/shared';
import { Badge, Card, PdfProtocolRow, SearchBar, SosPillButton } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function PatientCardScreen({
  onOpenSos,
  onGoSchedule,
}: {
  onOpenSos: () => void;
  onGoSchedule: () => void;
}) {
  const navigation = useNavigation<any>();
  const { palette } = useTheme();
  const { client, user, defaultCaseId, lastUpdatedTick } = useApp();

  const [detail, setDetail] = useState<HospitalCaseDetail | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const targetId = defaultCaseId || (await client.getCases())[0]?.id;
      if (targetId) {
        const res = await client.getCaseDetail(targetId);
        setDetail(res);
      }
    } catch (err) {
      Alert.alert('Ошибка загрузки', err instanceof Error ? err.message : 'Попробуйте позже');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [client, defaultCaseId]);

  useEffect(() => {
    loadData();
  }, [loadData, lastUpdatedTick]);

  const filteredDocs = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    if (!q) return detail.documents;
    return detail.documents.filter(
      (d) =>
        d.title.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        d.category.toLowerCase().includes(q),
    );
  }, [detail, search]);

  const filteredExams = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    if (!q) return detail.examinations;
    return detail.examinations.filter(
      (e) =>
        e.summary.toLowerCase().includes(q) ||
        e.complaints.toLowerCase().includes(q) ||
        e.doctorName.toLowerCase().includes(q),
    );
  }, [detail, search]);

  if (loading && !detail) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const summary = detail?.summary;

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
              loadData();
            }}
          />
        }
      >
        <SearchBar
          value={search}
          onChangeText={setSearch}
          placeholder="Поиск в медкарте, анализах..."
        />

        <View style={styles.profileBar}>
          <View style={[styles.avatar, { backgroundColor: palette.primaryTint }]}>
            <Text style={[styles.avatarText, { color: palette.primary }]}>
              {user?.initials || 'ИИ'}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.userName, { color: palette.textPrimary }]} numberOfLines={1}>
              {summary?.patientName || user?.fullName}
            </Text>
            <Text style={[styles.userMeta, { color: palette.textMuted }]}>
              Палата №{summary?.wardNumber ?? '204'} • Пост №{summary?.postNumber ?? 2}
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate('Settings')}
            style={[
              styles.gearBtn,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="settings-outline" size={18} color={palette.textPrimary} />
          </TouchableOpacity>
          <SosPillButton onPress={onOpenSos} />
        </View>

        {summary && (
          <Card tinted style={{ marginBottom: 16 }}>
            <Text style={[styles.deptLabel, { color: palette.primary }]}>
              {summary.institutionName.toUpperCase()} • {summary.department.toUpperCase()}
            </Text>
            <Text style={[styles.diagnosis, { color: palette.textPrimary }]}>
              {summary.diagnosis}
            </Text>
            <Text style={[styles.doctorMeta, { color: palette.textMuted }]}>
              Лечащий врач: {summary.doctorName} • {summary.treatmentDay}-й день лечения
            </Text>
            <Text style={[styles.doctorMeta, { color: palette.textPrimary, fontWeight: '600' }]}>
              Срок лечения: {formatRuDate(summary.treatmentStartDate)} —{' '}
              {formatRuDate(summary.treatmentEndDate)}
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <Badge label={`Режим: ${summary.regimen}`} variant="info" />
              {isTreatmentExpired(summary.treatmentEndDate) ? (
                <Badge label="Срок лечения завершён" variant="warning" />
              ) : (
                <Badge
                  label={`Осталось дн.: ${Math.max(0, calcTreatmentDaysLeft(summary.treatmentEndDate))}`}
                  variant="success"
                />
              )}
            </View>

            {isTreatmentExpired(summary.treatmentEndDate) && (
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ReadmitHospital', {
                    currentInstitutionId: summary.institutionId,
                  })
                }
                style={[styles.transferBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>
                  🏥 Поступить в другое медучреждение →
                </Text>
              </TouchableOpacity>
            )}
          </Card>
        )}

        <View style={styles.quickGrid}>
          {[
            {
              icon: 'clipboard-outline' as const,
              label: 'Осмотры',
              onPress: () => {
                if (detail) {
                  navigation.navigate('ExaminationDetail', { caseId: detail.summary.id });
                }
              },
            },
            {
              icon: 'document-text-outline' as const,
              label: 'Протоколы',
              onPress: () => {
                if (detail) {
                  navigation.navigate('DocumentDetail', { caseId: detail.summary.id });
                }
              },
            },
            {
              icon: 'medkit-outline' as const,
              label: 'Лекарства',
              onPress: onGoSchedule,
            },
            {
              icon: 'pulse-outline' as const,
              label: 'Процедуры',
              onPress: onGoSchedule,
            },
          ].map((tile) => (
            <TouchableOpacity
              key={tile.label}
              onPress={tile.onPress}
              style={[
                styles.quickTile,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <View style={[styles.quickCircle, { backgroundColor: palette.surfaceAlt }]}>
                <Ionicons name={tile.icon} size={20} color={palette.primary} />
              </View>
              <Text style={[styles.quickLabel, { color: palette.textPrimary }]}>
                {tile.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {filteredExams.length > 0 && detail && (
          <View style={{ marginBottom: 16 }}>
            <View style={styles.sectionHeader}>
              <Text style={[styles.sectionTitle, { color: palette.textPrimary, marginBottom: 0 }]}>
                Последний осмотр врача
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ExaminationDetail', {
                    caseId: detail.summary.id,
                    examinationId: filteredExams[0].id,
                  })
                }
              >
                <Text style={[styles.seeAll, { color: palette.primary }]}>
                  Все ({filteredExams.length}) →
                </Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() =>
                navigation.navigate('ExaminationDetail', {
                  caseId: detail.summary.id,
                  examinationId: filteredExams[0].id,
                })
              }
            >
              <Card>
                <Text style={[styles.examMeta, { color: palette.primary }]}>
                  {new Date(filteredExams[0].examinedAt).toLocaleString('ru-RU', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}{' '}
                  • {filteredExams[0].doctorName}
                </Text>
                <Text style={[styles.examLine, { color: palette.textPrimary }]}>
                  {filteredExams[0].complaints}
                </Text>
                <Text style={[styles.examLine, { color: palette.textPrimary }]}>
                  {filteredExams[0].objectiveStatus}
                </Text>
                <Text style={[styles.examSummary, { color: palette.textMuted }]}>
                  {filteredExams[0].summary}
                </Text>
                <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700', marginTop: 8 }}>
                  Открыть протокол осмотра →
                </Text>
              </Card>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: palette.textPrimary, marginBottom: 0 }]}>
            Осмотры и обследования
          </Text>
          {detail && (
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('DocumentDetail', { caseId: detail.summary.id })
              }
            >
              <Text style={[styles.seeAll, { color: palette.primary }]}>
                Все ({filteredDocs.length}) →
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {detail &&
          filteredDocs.map((doc) => (
            <PdfProtocolRow
              key={doc.id}
              title={doc.title}
              subtitle={`${new Date(doc.createdAt).toLocaleDateString('ru-RU')} • ${doc.category}`}
              fileName={doc.fileName}
              sizeBytes={doc.fileSizeBytes}
              onPress={() =>
                navigation.navigate('DocumentDetail', {
                  caseId: detail.summary.id,
                  documentId: doc.id,
                })
              }
            />
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  container: { padding: 16, paddingBottom: 28 },
  profileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 14,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 13, fontWeight: '800' },
  userName: { fontSize: 14, fontWeight: '700' },
  userMeta: { fontSize: 11, marginTop: 1 },
  gearBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  deptLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
  diagnosis: { fontSize: 16, fontWeight: '800', marginTop: 4 },
  doctorMeta: { fontSize: 11, marginTop: 4 },
  transferBtn: {
    marginTop: 12,
    borderRadius: RADII.pill,
    paddingVertical: 11,
    alignItems: 'center',
  },
  quickGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 18,
  },
  quickTile: {
    flex: 1,
    alignItems: 'center',
    borderRadius: RADII.card,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
  },
  quickCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  quickLabel: { fontSize: 11, fontWeight: '600' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  seeAll: { fontSize: 12, fontWeight: '700' },
  examMeta: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
  examLine: { fontSize: 12, lineHeight: 17 },
  examSummary: { fontSize: 11, marginTop: 4 },
});
