import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { Examination } from '@hospital/shared';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function ExaminationFormScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const caseId: string = route.params?.caseId;
  const editingExam: Examination | undefined = route.params?.examination;

  const { palette } = useTheme();
  const { client, bumpUpdatedTick } = useApp();

  const [complaints, setComplaints] = useState(editingExam?.complaints || '');
  const [objectiveStatus, setObjectiveStatus] = useState(editingExam?.objectiveStatus || '');
  const [summary, setSummary] = useState(editingExam?.summary || '');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setErrorMsg(null);
    if (!complaints.trim() || !objectiveStatus.trim() || !summary.trim()) {
      setErrorMsg('Укажите жалобы, объективный статус и заключение');
      return;
    }
    setSaving(true);
    try {
      if (editingExam) {
        await client.updateExamination(editingExam.id, {
          complaints: complaints.trim(),
          objectiveStatus: objectiveStatus.trim(),
          summary: summary.trim(),
        });
      } else {
        await client.createExamination(caseId, {
          complaints: complaints.trim(),
          objectiveStatus: objectiveStatus.trim(),
          summary: summary.trim(),
        });
      }
      bumpUpdatedTick();
      navigation.goBack();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сохранить осмотр');
    } finally {
      setSaving(false);
    }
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
        <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
          {editingExam ? 'Редактировать осмотр' : 'Новый клинический осмотр'}
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container}>
          <Card>
            <Text style={[styles.label, { color: palette.textPrimary }]}>Жалобы пациента</Text>
            <TextInput
              value={complaints}
              onChangeText={setComplaints}
              placeholder="Опишите жалобы на момент осмотра"
              placeholderTextColor={palette.textMuted}
              multiline
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceAlt,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
            />

            <Text style={[styles.label, { color: palette.textPrimary }]}>Объективный статус</Text>
            <TextInput
              value={objectiveStatus}
              onChangeText={setObjectiveStatus}
              placeholder="Дыхание, ЧСС, SpO2, температура..."
              placeholderTextColor={palette.textMuted}
              multiline
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceAlt,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
            />

            <Text style={[styles.label, { color: palette.textPrimary }]}>
              Заключение и рекомендации
            </Text>
            <TextInput
              value={summary}
              onChangeText={setSummary}
              placeholder="Динамика и режим лечения"
              placeholderTextColor={palette.textMuted}
              multiline
              style={[
                styles.input,
                {
                  backgroundColor: palette.surfaceAlt,
                  color: palette.textPrimary,
                  borderColor: palette.border,
                },
              ]}
            />

            {errorMsg && (
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '700', marginBottom: 10 }}>
                {errorMsg}
              </Text>
            )}

            <TouchableOpacity
              onPress={handleSave}
              disabled={saving}
              style={[styles.saveBtn, { backgroundColor: palette.primary }]}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                  Сохранить осмотр
                </Text>
              )}
            </TouchableOpacity>
          </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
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
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  input: {
    minHeight: 74,
    textAlignVertical: 'top',
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 12,
  },
  saveBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
});
