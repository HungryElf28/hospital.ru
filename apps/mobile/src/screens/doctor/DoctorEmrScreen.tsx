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
import * as DocumentPicker from 'expo-document-picker';
import { Ionicons } from '@expo/vector-icons';
import {
  HospitalCaseDetail,
  calcTreatmentDaysLeft,
  formatLocalDateKey,
  formatRuDate,
  isTreatmentExpired,
} from '@hospital/shared';
import { Badge, Card, PdfProtocolRow } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function DoctorEmrScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const caseId: string = route.params?.caseId;

  const { palette } = useTheme();
  const { client, lastUpdatedTick } = useApp();

  const [detail, setDetail] = useState<HospitalCaseDetail | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async () => {
    try {
      const res = await client.getCaseDetail(caseId);
      setDetail({
        ...res,
        prescriptions: [...res.prescriptions].sort(
          (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
        ),
      });
    } catch (err) {
      Alert.alert('Ошибка', err instanceof Error ? err.message : 'Не удалось загрузить ЭМК');
    } finally {
      setLoading(false);
    }
  }, [client, caseId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, lastUpdatedTick]);

  const handlePickPdf = async () => {
    try {
      const picked = await DocumentPicker.getDocumentAsync({
        type: 'application/pdf',
        copyToCacheDirectory: true,
      });
      if (picked.canceled || !picked.assets?.[0]) return;
      const file = picked.assets[0];
      if (file.size && file.size > 20 * 1024 * 1024) {
        Alert.alert('Файл слишком большой', 'Максимальный размер PDF — 20 МБ');
        return;
      }
      await client.uploadDocument(caseId, {
        uri: file.uri,
        name: file.name || 'protocol.pdf',
        mimeType: file.mimeType || 'application/pdf',
        sizeBytes: file.size,
      });
      await loadDetail();
    } catch (err) {
      Alert.alert('Ошибка загрузки PDF', err instanceof Error ? err.message : 'Сбой загрузки');
    }
  };

  const handleCancelRx = (rxId: string, rxTitle: string) => {
    Alert.alert('Отменить назначение?', rxTitle, [
      { text: 'Нет', style: 'cancel' },
      {
        text: 'Отменить',
        style: 'destructive',
        onPress: async () => {
          await client.updatePrescriptionStatus(rxId, 'CANCELLED');
          await loadDetail();
        },
      },
    ]);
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
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]} numberOfLines={1}>
            {detail.summary.patientName} (Палата {detail.summary.wardNumber})
          </Text>
          <Badge label="Полный доступ врача (RW)" variant="success" />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.actionsRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate('ExaminationForm', { caseId })}
            style={[
              styles.actionPill,
              { backgroundColor: palette.surface, borderColor: palette.primary },
            ]}
          >
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
              + Осмотр
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handlePickPdf}
            style={[
              styles.actionPill,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
              📄 Загрузить PDF
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              navigation.navigate('CreatePrescription', {
                mode: 'doctor',
                defaultDate: formatLocalDateKey(new Date()),
                fixedCaseId: caseId,
              })
            }
            style={[
              styles.actionPill,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
              📅 Назначить
            </Text>
          </TouchableOpacity>
        </View>

        <Card tinted style={{ marginBottom: 14 }}>
          <View style={styles.termTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '800' }}>
                {detail.summary.institutionName.toUpperCase()} • {detail.summary.department}
              </Text>
              <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700', marginTop: 4 }}>
                Срок лечения: {formatRuDate(detail.summary.treatmentStartDate)} —{' '}
                {formatRuDate(detail.summary.treatmentEndDate)}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                {isTreatmentExpired(detail.summary.treatmentEndDate)
                  ? 'Срок лечения истёк — пациент может поступить в другое медучреждение'
                  : `Осталось дней: ${Math.max(0, calcTreatmentDaysLeft(detail.summary.treatmentEndDate))}`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('TreatmentTerm', {
                  caseId,
                  patientName: detail.summary.patientName,
                  treatmentStartDate: detail.summary.treatmentStartDate,
                  treatmentEndDate: detail.summary.treatmentEndDate,
                })
              }
              style={[styles.editChip, { backgroundColor: palette.surface }]}
            >
              <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                Изменить срок
              </Text>
            </TouchableOpacity>
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Клинический осмотр врача (US-7)
        </Text>
        {detail.examinations.map((exam) => (
          <Card key={exam.id} style={{ marginBottom: 10 }}>
            <View style={styles.examHeader}>
              <Text style={[styles.examMeta, { color: palette.primary }]}>
                {new Date(exam.examinedAt).toLocaleString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                • {exam.doctorName}
              </Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ExaminationForm', { caseId, examination: exam })
                }
                style={[styles.editChip, { backgroundColor: palette.primaryTint }]}
              >
                <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '700' }}>
                  ✏️ Изменить
                </Text>
              </TouchableOpacity>
            </View>
            <Text style={[styles.examText, { color: palette.textPrimary }]}>
              {exam.complaints}
            </Text>
            <Text style={[styles.examText, { color: palette.textPrimary }]}>
              {exam.objectiveStatus}
            </Text>
            <Text style={[styles.examSummary, { color: palette.textMuted }]}>
              {exam.summary}
            </Text>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate('ExaminationDetail', {
                  caseId: detail.summary.id,
                  examinationId: exam.id,
                })
              }
              style={{ marginTop: 8 }}
            >
              <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                Открыть протокол осмотра →
              </Text>
            </TouchableOpacity>
          </Card>
        ))}

        <Text style={[styles.sectionTitle, { color: palette.textPrimary, marginTop: 14 }]}>
          Протоколы обследований (PDF) (US-8)
        </Text>
        {detail.documents.map((doc) => (
          <PdfProtocolRow
            key={doc.id}
            title={doc.title}
            subtitle={`${doc.category} • ${new Date(doc.createdAt).toLocaleDateString('ru-RU')}`}
            fileName={doc.fileName}
            sizeBytes={doc.fileSizeBytes}
            actionLabel="Открыть"
            actionVariant="soft"
            onPress={() =>
              navigation.navigate('DocumentDetail', {
                caseId: detail.summary.id,
                documentId: doc.id,
              })
            }
          />
        ))}

        <TouchableOpacity
          onPress={handlePickPdf}
          style={[
            styles.uploadBox,
            { backgroundColor: palette.surface, borderColor: palette.borderAccent },
          ]}
        >
          <Ionicons name="folder-open-outline" size={22} color={palette.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
              Прикрепить протокол (PDF до 20 МБ)
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 10, marginTop: 2 }}>
              Выбор через системный проводник Android (SAF)
            </Text>
          </View>
        </TouchableOpacity>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary, marginTop: 18 }]}>
          Назначенное лечение (US-10)
        </Text>
        <Card style={{ marginBottom: 14 }}>
          {detail.prescriptions.map((rx) => (
            <View key={rx.id} style={styles.rxLineRow}>
              <Text
                style={[
                  styles.rxText,
                  {
                    color: rx.status === 'CANCELLED' ? palette.textMuted : palette.textPrimary,
                    textDecorationLine: rx.status === 'CANCELLED' ? 'line-through' : 'none',
                    flex: 1,
                  },
                ]}
              >
                • {rx.title}
                {rx.instructions ? ` — ${rx.instructions}` : ''} (
                {new Date(rx.scheduledAt).toLocaleDateString('ru-RU', {
                  day: '2-digit',
                  month: '2-digit',
                })}{' '}
                {new Date(rx.scheduledAt).toLocaleTimeString('ru-RU', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
                )
              </Text>
              {rx.status === 'PENDING' && (
                <TouchableOpacity onPress={() => handleCancelRx(rx.id, rx.title)}>
                  <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>
                    Отменить
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
          <TouchableOpacity
            onPress={() =>
              navigation.navigate('CreatePrescription', {
                mode: 'doctor',
                defaultDate: formatLocalDateKey(new Date()),
                fixedCaseId: caseId,
              })
            }
            style={[styles.primaryBtn, { backgroundColor: palette.primary, marginTop: 12 }]}
          >
            <Text style={styles.primaryBtnText}>+ Назначить курс / обследование</Text>
          </TouchableOpacity>
        </Card>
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
  headerTitle: { fontSize: 15, fontWeight: '800', marginBottom: 4 },
  container: { padding: 16, paddingBottom: 32 },
  actionsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  actionPill: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  examHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  examMeta: { fontSize: 11, fontWeight: '700', flex: 1 },
  editChip: { borderRadius: RADII.badge, paddingHorizontal: 8, paddingVertical: 4 },
  examText: { fontSize: 12, lineHeight: 17 },
  examSummary: { fontSize: 11, marginTop: 4 },
  uploadBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: RADII.card,
    borderWidth: 1,
    borderStyle: 'dashed',
    padding: 14,
  },
  rxLineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  rxText: { fontSize: 12, lineHeight: 17 },
  primaryBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  termTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
