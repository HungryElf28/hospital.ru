import React, { useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { formatLocalDateKey, formatRuDate, shiftDateKey } from '@hospital/shared';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function TreatmentTermScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const caseId: string = route.params?.caseId;
  const patientName: string = route.params?.patientName || 'Пациент';
  const initialStart: string = route.params?.treatmentStartDate || formatLocalDateKey(new Date());
  const initialEnd: string =
    route.params?.treatmentEndDate || shiftDateKey(formatLocalDateKey(new Date()), 7);

  const { palette } = useTheme();
  const { client, bumpUpdatedTick } = useApp();

  const [termStart, setTermStart] = useState(initialStart);
  const [termEnd, setTermEnd] = useState(initialEnd);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setErrorMsg(null);
    if (termEnd < termStart) {
      setErrorMsg('Дата окончания лечения не может быть раньше даты начала');
      return;
    }
    setSaving(true);
    try {
      await client.updateTreatmentTerm(caseId, {
        treatmentStartDate: termStart,
        treatmentEndDate: termEnd,
      });
      bumpUpdatedTick();
      navigation.goBack();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось обновить срок');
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
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: palette.textPrimary }]}>
            Срок прохождения лечения
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 11 }}>{patientName}</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <Card>
          <View
            style={[
              styles.termDateBox,
              { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>Начало лечения:</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => setTermStart(shiftDateKey(termStart, -1))}
                style={[styles.stepBtn, { backgroundColor: palette.surface }]}
              >
                <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>−</Text>
              </TouchableOpacity>
              <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>
                {formatRuDate(termStart)}
              </Text>
              <TouchableOpacity
                onPress={() => {
                  const next = shiftDateKey(termStart, 1);
                  setTermStart(next);
                  if (termEnd < next) setTermEnd(next);
                }}
                style={[styles.stepBtn, { backgroundColor: palette.surface }]}
              >
                <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View
            style={[
              styles.termDateBox,
              { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
            ]}
          >
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>Окончание:</Text>
            <View style={styles.stepper}>
              <TouchableOpacity
                onPress={() => {
                  const next = shiftDateKey(termEnd, -1);
                  if (next >= termStart) setTermEnd(next);
                }}
                style={[styles.stepBtn, { backgroundColor: palette.surface }]}
              >
                <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>−</Text>
              </TouchableOpacity>
              <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '700' }}>
                {formatRuDate(termEnd)}
              </Text>
              <TouchableOpacity
                onPress={() => setTermEnd(shiftDateKey(termEnd, 1))}
                style={[styles.stepBtn, { backgroundColor: palette.surface }]}
              >
                <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.termPresets}>
            {[3, 7, 14].map((d) => (
              <TouchableOpacity
                key={d}
                onPress={() => setTermEnd(shiftDateKey(formatLocalDateKey(new Date()), d))}
                style={[styles.termPresetBtn, { backgroundColor: palette.primaryTint }]}
              >
                <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                  +{d} дн. от сегодня
                </Text>
              </TouchableOpacity>
            ))}
            <TouchableOpacity
              onPress={() => {
                const yesterday = shiftDateKey(formatLocalDateKey(new Date()), -1);
                if (termStart > yesterday) setTermStart(shiftDateKey(yesterday, -3));
                setTermEnd(yesterday);
              }}
              style={[styles.termPresetBtn, { backgroundColor: palette.dangerTint }]}
            >
              <Text style={{ color: palette.danger, fontSize: 11, fontWeight: '700' }}>
                Завершить (истёк вчера)
              </Text>
            </TouchableOpacity>
          </View>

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
                Сохранить срок лечения
              </Text>
            )}
          </TouchableOpacity>
        </Card>
      </ScrollView>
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
  container: { padding: 16 },
  termDateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 12,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  termPresets: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 },
  termPresetBtn: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 7 },
  saveBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
  },
});
