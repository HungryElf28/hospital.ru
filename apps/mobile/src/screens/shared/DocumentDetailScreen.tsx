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
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '@expo/vector-icons';
import { HospitalCaseDetail } from '@hospital/shared';
import { Badge, Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function DocumentDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const caseId: string = route.params?.caseId;
  const initialDocId: string | undefined = route.params?.documentId;

  const { palette } = useTheme();
  const { client, dataMode, lastUpdatedTick } = useApp();

  const [detail, setDetail] = useState<HospitalCaseDetail | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | undefined>(initialDocId);
  const [loading, setLoading] = useState(true);

  const loadDetail = useCallback(async () => {
    try {
      const res = await client.getCaseDetail(caseId);
      setDetail(res);
      if (!selectedDocId && res.documents[0]) {
        setSelectedDocId(res.documents[0].id);
      }
    } catch (err) {
      Alert.alert('Ошибка', err instanceof Error ? err.message : 'Не удалось загрузить документы');
    } finally {
      setLoading(false);
    }
  }, [client, caseId, selectedDocId]);

  useEffect(() => {
    loadDetail();
  }, [loadDetail, lastUpdatedTick]);

  if (loading || !detail) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      </SafeAreaView>
    );
  }

  const activeDoc =
    detail.documents.find((d) => d.id === selectedDocId) || detail.documents[0];

  const formatBytes = (sizeBytes: number) =>
    sizeBytes >= 1024 * 1024
      ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} МБ`
      : `${Math.max(1, Math.round(sizeBytes / 1024))} КБ`;

  const handleOpenExternalPdf = async () => {
    if (!activeDoc) return;
    if (dataMode === 'local') return;
    await WebBrowser.openBrowserAsync(client.getDocumentViewUrl(activeDoc.id));
  };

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
            Протоколы обследований
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 11 }} numberOfLines={1}>
            {detail.summary.patientName} • Палата №{detail.summary.wardNumber}
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        {!activeDoc ? (
          <Card>
            <Text style={{ color: palette.textMuted, fontSize: 13 }}>
              Прикреплённых протоколов обследований пока нет.
            </Text>
          </Card>
        ) : (
          <Card style={{ marginBottom: 16 }}>
            <View style={styles.topRow}>
              <View style={[styles.pdfTag, { backgroundColor: palette.danger }]}>
                <Text style={styles.pdfTagText}>PDF</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.docTitle, { color: palette.textPrimary }]}>
                  {activeDoc.title}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                  {activeDoc.category} • {new Date(activeDoc.createdAt).toLocaleDateString('ru-RU')}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.metaBox,
                { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>Файл:</Text>
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700', marginTop: 2 }}>
                {activeDoc.fileName} ({formatBytes(activeDoc.fileSizeBytes)})
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 8 }}>
                Медучреждение и диагноз:
              </Text>
              <Text style={{ color: palette.textPrimary, fontSize: 12, marginTop: 2 }}>
                {detail.summary.institutionName} • {detail.summary.diagnosis}
              </Text>
            </View>

            {dataMode === 'api' ? (
              <TouchableOpacity
                onPress={handleOpenExternalPdf}
                style={[styles.openBtn, { backgroundColor: palette.primary }]}
              >
                <Ionicons name="open-outline" size={16} color="#FFFFFF" />
                <Text style={styles.openBtnText}>Открыть PDF-файл</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ marginTop: 10 }}>
                <Badge label="Локальный демо-режим: файл доступен в карточке" variant="info" />
              </View>
            )}
          </Card>
        )}

        {detail.documents.length > 0 && (
          <>
            <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
              Все документы ({detail.documents.length})
            </Text>
            {detail.documents.map((doc) => {
              const selected = doc.id === activeDoc?.id;
              return (
                <TouchableOpacity
                  key={doc.id}
                  onPress={() => setSelectedDocId(doc.id)}
                  style={[
                    styles.docRow,
                    {
                      backgroundColor: selected ? palette.primaryTint : palette.surface,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Ionicons
                    name="document-text-outline"
                    size={18}
                    color={selected ? palette.primary : palette.textMuted}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: selected ? palette.primary : palette.textPrimary,
                        fontSize: 13,
                        fontWeight: '700',
                      }}
                    >
                      {doc.title}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                      {doc.fileName} • {formatBytes(doc.fileSizeBytes)}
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
          </>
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
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  pdfTag: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5 },
  pdfTagText: { color: '#FFFFFF', fontSize: 10, fontWeight: '800' },
  docTitle: { fontSize: 15, fontWeight: '800' },
  metaBox: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 12,
  },
  openBtn: {
    marginTop: 14,
    borderRadius: RADII.pill,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  openBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '700' },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 12,
    marginBottom: 8,
  },
});
