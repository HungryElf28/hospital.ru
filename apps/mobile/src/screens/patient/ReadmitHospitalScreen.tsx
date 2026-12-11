import React, { useEffect, useState } from 'react';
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
import { DEFAULT_INSTITUTIONS, MedicalInstitution } from '@hospital/shared';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function ReadmitHospitalScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const currentInstitutionId: string | undefined = route.params?.currentInstitutionId;

  const { palette } = useTheme();
  const { client, readmitPatient } = useApp();

  const [institutions, setInstitutions] = useState<MedicalInstitution[]>(DEFAULT_INSTITUTIONS);
  const [targetInstId, setTargetInstId] = useState(
    DEFAULT_INSTITUTIONS.find((i) => i.id !== currentInstitutionId)?.id || DEFAULT_INSTITUTIONS[0].id,
  );
  const [targetDept, setTargetDept] = useState('Терапия');
  const [targetWard, setTargetWard] = useState('101');
  const [targetDiag, setTargetDiag] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    client
      .getInstitutions()
      .then((list) => {
        if (list.length > 0) {
          setInstitutions(list);
          const other = list.find((i) => i.id !== currentInstitutionId) || list[0];
          setTargetInstId(other.id);
          setTargetDept(other.departments[0] || 'Терапия');
        }
      })
      .catch(() => {});
  }, [client, currentInstitutionId]);

  const selectedInst =
    institutions.find((i) => i.id === targetInstId) || institutions[0] || DEFAULT_INSTITUTIONS[0];

  const handleConfirm = async () => {
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await readmitPatient({
        institutionId: selectedInst.id,
        department: targetDept,
        wardNumber: targetWard.trim() || '101',
        diagnosis: targetDiag.trim() || undefined,
      });
      navigation.goBack();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось оформить поступление');
    } finally {
      setSubmitting(false);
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
          Поступление в медучреждение
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <Card>
            <Text style={{ color: palette.textMuted, fontSize: 12, marginBottom: 12 }}>
              Предыдущий срок лечения завершён. Выберите новый стационар, отделение и палату:
            </Text>

            {institutions.map((inst) => {
              const active = inst.id === selectedInst.id;
              return (
                <TouchableOpacity
                  key={inst.id}
                  onPress={() => {
                    setTargetInstId(inst.id);
                    if (!inst.departments.includes(targetDept)) {
                      setTargetDept(inst.departments[0] || 'Терапия');
                    }
                  }}
                  style={[
                    styles.instCard,
                    {
                      backgroundColor: active ? palette.primaryTint : palette.surfaceAlt,
                      borderColor: active ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? palette.primary : palette.textPrimary,
                      fontSize: 13,
                      fontWeight: '700',
                    }}
                  >
                    {inst.shortName}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 11, marginTop: 2 }}>
                    {inst.name} • {inst.address}
                  </Text>
                </TouchableOpacity>
              );
            })}

            <Text style={[styles.label, { color: palette.textPrimary, marginTop: 8 }]}>
              Отделение:
            </Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
              {selectedInst.departments.map((dep) => {
                const active = dep === targetDept;
                return (
                  <TouchableOpacity
                    key={dep}
                    onPress={() => setTargetDept(dep)}
                    style={[
                      styles.deptChip,
                      { backgroundColor: active ? palette.primary : palette.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#FFFFFF' : palette.textPrimary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {dep}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: palette.textPrimary }]}>Палата:</Text>
            <TextInput
              value={targetWard}
              onChangeText={setTargetWard}
              placeholder="101"
              placeholderTextColor={palette.textMuted}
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
              Причина / диагноз (необязательно):
            </Text>
            <TextInput
              value={targetDiag}
              onChangeText={setTargetDiag}
              placeholder="Напр. Плановая реабилитация"
              placeholderTextColor={palette.textMuted}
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
              onPress={handleConfirm}
              disabled={submitting}
              style={[styles.submitBtn, { backgroundColor: palette.primary }]}
            >
              {submitting ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '700' }}>
                  Оформить поступление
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
  instCard: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 11,
    marginBottom: 8,
  },
  label: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  deptChip: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 8 },
  input: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 12,
  },
  submitBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
});
