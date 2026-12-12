import React, { useEffect, useMemo, useState } from 'react';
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
import {
  HospitalCaseSummary,
  PrescriptionType,
  enumerateDateKeys,
  formatLocalDateKey,
  formatRuDate,
  parseStrictTimeHHMM,
  shiftDateKey,
} from '@hospital/shared';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

const TIME_PRESETS = ['08:30', '12:00', '14:00', '18:00', '20:30'];

function formatTimeInput(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 2) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

export function CreatePrescriptionScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const mode: 'doctor' | 'nurse' = route.params?.mode || 'nurse';
  const defaultDate: string = route.params?.defaultDate || formatLocalDateKey(new Date());
  const fixedCaseId: string | undefined = route.params?.fixedCaseId;

  const { palette } = useTheme();
  const { client, bumpUpdatedTick } = useApp();

  const allowedTypes: { key: PrescriptionType; label: string }[] =
    mode === 'doctor'
      ? [
          { key: 'EXAM', label: 'Обслед.' },
          { key: 'SURGERY', label: 'Операция' },
          { key: 'PROCEDURE', label: 'Процед.' },
          { key: 'MEDICATION', label: 'Лекарство' },
        ]
      : [
          { key: 'MEDICATION', label: '💊 Лекарство' },
          { key: 'PROCEDURE', label: '💨 Процедура' },
        ];

  const [cases, setCases] = useState<HospitalCaseSummary[]>([]);
  const [caseId, setCaseId] = useState(fixedCaseId || '');
  const [type, setType] = useState<PrescriptionType>(allowedTypes[0].key);
  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [locationOrNote, setLocationOrNote] = useState('');

  const [isCourse, setIsCourse] = useState(false);
  const [startDate, setStartDate] = useState(defaultDate);
  const [endDate, setEndDate] = useState(defaultDate);

  const [timeDraft, setTimeDraft] = useState('');
  const [times, setTimes] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (fixedCaseId) {
      setCaseId(fixedCaseId);
      return;
    }
    client
      .getCases()
      .then((list) => {
        setCases(list);
        if (list[0]) setCaseId(list[0].id);
      })
      .catch(() => {});
  }, [client, fixedCaseId]);

  const effectiveEndDate = isCourse ? endDate : startDate;
  const dayCount = useMemo(
    () => enumerateDateKeys(startDate, effectiveEndDate).length,
    [startDate, effectiveEndDate],
  );

  const handleAddTime = (candidateRaw?: string) => {
    const raw = (candidateRaw ?? timeDraft).trim();
    const parsed = parseStrictTimeHHMM(raw);
    if (!parsed) {
      setErrorMsg(`Некорректное время "${raw}". Введите ЧЧ:ММ от 00:00 до 23:59.`);
      return;
    }
    const normalized = `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
    setErrorMsg(null);
    if (!times.includes(normalized)) {
      setTimes((prev) => [...prev, normalized].sort());
    }
    if (!candidateRaw) setTimeDraft('');
  };

  const handleRemoveTime = (t: string) => {
    setErrorMsg(null);
    setTimes((prev) => prev.filter((item) => item !== t));
  };

  const handleApplyDuration = (days: number) => {
    setIsCourse(days > 1);
    setEndDate(shiftDateKey(startDate, days - 1));
    setErrorMsg(null);
  };

  const handleSave = async () => {
    setErrorMsg(null);
    if (!caseId) {
      setErrorMsg('Выберите пациента');
      return;
    }
    if (!title.trim()) {
      setErrorMsg('Укажите название назначения');
      return;
    }
    if (type === 'MEDICATION' && !instructions.trim()) {
      setErrorMsg('Укажите дозировку / инструкцию для лекарства');
      return;
    }

    let finalTimes = [...times];
    if (timeDraft.trim().length > 0) {
      const parsed = parseStrictTimeHHMM(timeDraft);
      if (!parsed) {
        setErrorMsg(`Некорректное время "${timeDraft}". Допустимо от 00:00 до 23:59.`);
        return;
      }
      const norm = `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
      if (!finalTimes.includes(norm)) {
        finalTimes = [...finalTimes, norm].sort();
      }
    }

    if (finalTimes.length === 0) {
      setErrorMsg('Укажите хотя бы одно время приёма (ЧЧ:ММ)');
      return;
    }

    if (dayCount === 0) {
      setErrorMsg('Дата окончания курса должна быть не раньше даты начала');
      return;
    }
    if (dayCount > 60) {
      setErrorMsg('Максимальная длительность курса — 60 дней');
      return;
    }

    setSaving(true);
    try {
      await client.createPrescriptionsBatch(caseId, {
        type,
        title: title.trim(),
        instructions: instructions.trim(),
        locationOrNote: locationOrNote.trim() || undefined,
        startDate,
        endDate: effectiveEndDate,
        times: finalTimes,
      });
      bumpUpdatedTick();
      navigation.goBack();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Не удалось сохранить назначение');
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
          Новое назначение
        </Text>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <Card>
            <View style={styles.rowWrap}>
              {allowedTypes.map((t) => {
                const active = type === t.key;
                return (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setType(t.key)}
                    style={[
                      styles.typeBtn,
                      { backgroundColor: active ? palette.primary : palette.surfaceAlt },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? '#FFFFFF' : palette.textMuted,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {!fixedCaseId && cases.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 10 }}
              >
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {cases.map((c) => {
                    const active = c.id === caseId;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        onPress={() => setCaseId(c.id)}
                        style={[
                          styles.pillChip,
                          { backgroundColor: active ? palette.primary : palette.surfaceAlt },
                        ]}
                      >
                        <Text
                          style={{
                            color: active ? '#FFFFFF' : palette.textPrimary,
                            fontSize: 11,
                            fontWeight: '600',
                          }}
                        >
                          П.{c.wardNumber} • {c.patientName.split(' ')[0]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>
            )}

            <TextInput
              value={title}
              onChangeText={setTitle}
              placeholder="Название (напр. Амброксол 30 мг)"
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

            <TextInput
              value={instructions}
              onChangeText={setInstructions}
              placeholder={
                type === 'MEDICATION'
                  ? 'Дозировка / инструкция (напр. 1 таб. после еды)'
                  : 'Примечание / подготовка (необязательно)'
              }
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

            <TextInput
              value={locationOrNote}
              onChangeText={setLocationOrNote}
              placeholder="Кабинет / примечание (необязательно)"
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

            <Text style={[styles.subLabel, { color: palette.textPrimary }]}>
              Режим: разово или курсом (с даты по дату)
            </Text>
            <View style={styles.rowWrap}>
              <TouchableOpacity
                onPress={() => {
                  setIsCourse(false);
                  setEndDate(startDate);
                }}
                style={[
                  styles.typeBtn,
                  { backgroundColor: !isCourse ? palette.primary : palette.surfaceAlt },
                ]}
              >
                <Text
                  style={{
                    color: !isCourse ? '#FFFFFF' : palette.textMuted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  Один день
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  setIsCourse(true);
                  if (endDate <= startDate) {
                    setEndDate(shiftDateKey(startDate, 4));
                  }
                }}
                style={[
                  styles.typeBtn,
                  { backgroundColor: isCourse ? palette.primary : palette.surfaceAlt },
                ]}
              >
                <Text
                  style={{
                    color: isCourse ? '#FFFFFF' : palette.textMuted,
                    fontSize: 11,
                    fontWeight: '700',
                  }}
                >
                  Курс (период)
                </Text>
              </TouchableOpacity>
            </View>

            <View
              style={[
                styles.dateRow,
                { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600' }}>
                {isCourse ? 'С даты:' : 'Дата:'}
              </Text>
              <View style={styles.stepper}>
                <TouchableOpacity
                  onPress={() => {
                    const next = shiftDateKey(startDate, -1);
                    setStartDate(next);
                    if (endDate < next) setEndDate(next);
                  }}
                  style={[styles.stepBtn, { backgroundColor: palette.surface }]}
                >
                  <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>−</Text>
                </TouchableOpacity>
                <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                  {formatRuDate(startDate)}
                </Text>
                <TouchableOpacity
                  onPress={() => {
                    const next = shiftDateKey(startDate, 1);
                    setStartDate(next);
                    if (endDate < next) setEndDate(next);
                  }}
                  style={[styles.stepBtn, { backgroundColor: palette.surface }]}
                >
                  <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>+</Text>
                </TouchableOpacity>
              </View>
            </View>

            {isCourse && (
              <>
                <View
                  style={[
                    styles.dateRow,
                    { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '600' }}>
                    По дату:
                  </Text>
                  <View style={styles.stepper}>
                    <TouchableOpacity
                      onPress={() => {
                        const next = shiftDateKey(endDate, -1);
                        if (next >= startDate) setEndDate(next);
                      }}
                      style={[styles.stepBtn, { backgroundColor: palette.surface }]}
                    >
                      <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>−</Text>
                    </TouchableOpacity>
                    <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700' }}>
                      {formatRuDate(endDate)}
                    </Text>
                    <TouchableOpacity
                      onPress={() => setEndDate(shiftDateKey(endDate, 1))}
                      style={[styles.stepBtn, { backgroundColor: palette.surface }]}
                    >
                      <Text style={{ color: palette.textPrimary, fontWeight: '800' }}>+</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.presetsRow}>
                  {[3, 5, 7, 10].map((d) => (
                    <TouchableOpacity
                      key={d}
                      onPress={() => handleApplyDuration(d)}
                      style={[styles.presetChip, { backgroundColor: palette.primaryTint }]}
                    >
                      <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '700' }}>
                        {d} дн.
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </>
            )}

            <Text style={[styles.subLabel, { color: palette.textPrimary, marginTop: 8 }]}>
              Время приёма / процедуры (00:00 – 23:59)
            </Text>
            <View style={styles.timeAddRow}>
              <TextInput
                value={timeDraft}
                onChangeText={(txt) => {
                  setTimeDraft(formatTimeInput(txt));
                  setErrorMsg(null);
                }}
                keyboardType="numeric"
                maxLength={5}
                placeholder="ЧЧ:ММ (напр. 08:30)"
                placeholderTextColor={palette.textMuted}
                style={[
                  styles.input,
                  {
                    flex: 1,
                    marginBottom: 0,
                    backgroundColor: palette.surfaceAlt,
                    color: palette.textPrimary,
                    borderColor: palette.border,
                  },
                ]}
              />
              <TouchableOpacity
                onPress={() => handleAddTime()}
                style={[styles.addTimeBtn, { backgroundColor: palette.primary }]}
              >
                <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700' }}>+ Время</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.presetsRow}>
              {TIME_PRESETS.map((preset) => {
                const selected = times.includes(preset);
                return (
                  <TouchableOpacity
                    key={preset}
                    onPress={() =>
                      selected ? handleRemoveTime(preset) : handleAddTime(preset)
                    }
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: selected ? palette.primary : palette.surfaceAlt,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: selected ? '#FFFFFF' : palette.textPrimary,
                        fontSize: 11,
                        fontWeight: '700',
                      }}
                    >
                      {preset}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.selectedTimesRow}>
              {times.map((t) => (
                <TouchableOpacity
                  key={t}
                  onPress={() => handleRemoveTime(t)}
                  style={[styles.selectedTimeChip, { backgroundColor: palette.primaryTint }]}
                >
                  <Text style={{ color: palette.primary, fontSize: 11, fontWeight: '800' }}>
                    {t} ✕
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={{ color: palette.textMuted, fontSize: 11, marginBottom: 10 }}>
              Будет создано записей:{' '}
              {Math.max(1, dayCount) *
                (() => {
                  const parsed = timeDraft.trim() ? parseStrictTimeHHMM(timeDraft) : null;
                  if (!parsed) return times.length;
                  const norm = `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}`;
                  return times.includes(norm) ? times.length : times.length + 1;
                })()}{' '}
              (
              {dayCount === 1
                ? formatRuDate(startDate)
                : `${formatRuDate(startDate)} — ${formatRuDate(effectiveEndDate)}`}
              )
            </Text>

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
                  Сохранить назначение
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
  container: { padding: 16, paddingBottom: 36 },
  rowWrap: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  typeBtn: {
    flex: 1,
    borderRadius: RADII.nested,
    paddingVertical: 9,
    alignItems: 'center',
  },
  pillChip: { borderRadius: RADII.pill, paddingHorizontal: 12, paddingVertical: 7 },
  input: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    marginBottom: 10,
  },
  subLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 8,
  },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  presetChip: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 6 },
  timeAddRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  addTimeBtn: {
    borderRadius: RADII.nested,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  selectedTimesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  selectedTimeChip: { borderRadius: RADII.pill, paddingHorizontal: 10, paddingVertical: 5 },
  saveBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
  },
});
