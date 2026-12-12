import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { HospitalCaseDetail, formatRuDate } from '@hospital/shared';
import { Badge, Card, PdfProtocolRow } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function ExaminationDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const caseId: string = route.params?.caseId;
  const initialExamId: string | undefined = route.params?.examinationId;
  const readOnlyEmr: boolean = Boolean(route.params?.readOnlyEmr);

  const { palette } = useTheme();
  const { client, lastUpdatedTick } = useApp();

  const [detail, setDetail] = useState<HospitalCaseDetail | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string | undefined>(initialExamId);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async () => {
    try {
      const res = await client.getCaseDetail(caseId);
      setDetail(res);
      if (!selectedExamId && res.examinations[0]) {
        setSelectedExamId(res.examinations[0].id);
      }
    } catch (err) {
      Alert.alert('Ошибка', err instanceof Error ? err.message : 'Не удалось загрузить протокол');
    } finally {
      setLoading(false);
    }
  }, [client, caseId, selectedExamId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, lastUpdatedTick]);

  const handleOpenPdf = (docId: string) => {
    navigation.navigate('DocumentDetail', { caseId, documentId: docId });
  };

  if (loading || !detail) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const activeExam =
    detail.examinations.find((e) => e.id === selectedExamId) || detail.examinations[0];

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
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            {readOnlyEmr ? 'Протоколы и назначения' : 'Протокол осмотра врача'}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 11 }} numberOfLines={1}>
            {detail.summary.patientName} • Палата №{detail.summary.wardNumber}
          </Text>
        </View>
        {readOnlyEmr && <Badge label="Read-Only" variant="warning" />}
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Card tinted style={{ marginBottom: 14 }}>
          <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '800' }}>
            {detail.summary.institutionName.toUpperCase()} • {detail.summary.department}
          </Text>
          <Text style={[styles.diagTitle, { color: palette.textPrimary }]}>
            {detail.summary.diagnosis}
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 3 }}>
            Лечащий врач: {detail.summary.doctorName} • Срок:{' '}
            {formatRuDate(detail.summary.treatmentStartDate)} —{' '}
            {formatRuDate(detail.summary.treatmentEndDate)}
          </Text>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Клинический протокол осмотра
        </Text>

        {!activeExam ? (
          <Card style={{ marginBottom: 16 }}>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              Записей осмотров врача пока нет.
            </Text>
          </Card>
        ) : (
          <Card style={{ marginBottom: 16 }}>
            <View style={styles.metaBar}>
              <Badge
                label={new Date(activeExam.examinedAt).toLocaleString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                variant="info"
              />
              <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700', flex: 1 }}>
                {activeExam.doctorName}
              </Text>
            </View>

            <View style={[styles.block, { borderColor: palette.border }]}>
              <Text style={[styles.blockLabel, { color: palette.textMuted }]}>
                Жалобы пациента
              </Text>
              <Text style={[styles.blockText, { color: palette.textPrimary }]}>
                {activeExam.complaints}
              </Text>
            </View>

            <View style={[styles.block, { borderColor: palette.border }]}>
              <Text style={[styles.blockLabel, { color: palette.textMuted }]}>
                Объективный статус
              </Text>
              <Text style={[styles.blockText, { color: palette.textPrimary }]}>
                {activeExam.objectiveStatus}
              </Text>
            </View>

            <View style={{ paddingTop: 10 }}>
              <Text style={[styles.blockLabel, { color: palette.textMuted }]}>
                Заключение и рекомендации
              </Text>
              <Text style={[styles.blockText, { color: palette.textPrimary, fontWeight: '600' }]}>
                {activeExam.summary}
              </Text>
            </View>
          </Card>
        )}

        {detail.examinations.length > 1 && (
          <View style={{ marginBottom: 16 }}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Все осмотры ({detail.examinations.length})
            </Text>
            {detail.examinations.map((exam) => {
              const selected = exam.id === activeExam?.id;
              return (
                <TouchableOpacity
                  key={exam.id}
                  onPress={() => setSelectedExamId(exam.id)}
                  style={[
                    styles.examPickRow,
                    {
                      backgroundColor: selected ? palette.primaryTint : palette.surface,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: selected ? palette.primary : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {new Date(exam.examinedAt).toLocaleString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}{' '}
                      • {exam.doctorName}
                    </Text>
                    <Text
                      style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}
                      numberOfLines={1}
                    >
                      {exam.summary}
                    </Text>
                  </View>
                  <Ionicons
                    name={selected ? 'checkmark-circle' : 'chevron-forward'}
                    size={16}
                    color={selected ? palette.primary : palette.textMuted}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {readOnlyEmr && (
          <View style={{ marginBottom: 16 }}>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Лист назначений ({detail.prescriptions.length})
            </Text>
            {detail.prescriptions.length === 0 ? (
              <Card>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>Назначений нет.</Text>
              </Card>
            ) : (
              <Card>
                {detail.prescriptions.map((rx) => (
                  <View
                    key={rx.id}
                    style={[styles.rxItem, { borderColor: palette.border }]}
                  >
                    <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      {rx.title}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                      {rx.instructions ? `${rx.instructions} • ` : ''}
                      {new Date(rx.scheduledAt).toLocaleDateString('ru-RU', {
                        day: '2-digit',
                        month: '2-digit',
                      })}{' '}
                      {new Date(rx.scheduledAt).toLocaleTimeString('ru-RU', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                ))}
              </Card>
            )}
          </View>
        )}

        {detail.documents.length > 0 && (
          <View>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Прикреплённые PDF-протоколы ({detail.documents.length})
            </Text>
            {detail.documents.map((doc) => (
              <PdfProtocolRow
                key={doc.id}
                title={doc.title}
                subtitle={`${new Date(doc.createdAt).toLocaleDateString('ru-RU')} • ${doc.category}`}
                fileName={doc.fileName}
                sizeBytes={doc.fileSizeBytes}
                onPress={() => handleOpenPdf(doc.id)}
              />
            ))}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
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
  headerTitle: { fontSize: 16, fontWeight: '800' },
  container: { padding: 16, paddingBottom: 32 },
  diagTitle: { fontSize: 15, fontWeight: '800', marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  metaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  block: {
    borderBottomWidth: 1,
    paddingVertical: 10,
  },
  blockLabel: { fontSize: 11, fontWeight: '600', marginBottom: 4 },
  blockText: { fontSize: 13, lineHeight: 19 },
  examPickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
  rxItem: {
    borderBottomWidth: 1,
    paddingVertical: 8,
  },
});
