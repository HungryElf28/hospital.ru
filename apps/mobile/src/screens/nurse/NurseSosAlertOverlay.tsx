import React, { useEffect, useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Audio } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function NurseSosAlertOverlay() {
  const { palette } = useTheme();
  const { activeSosAlert, acceptSos, dismissSosOverlay, notificationSettings } = useApp();
  const [elapsedSec, setElapsedSec] = useState(0);

  useEffect(() => {
    if (!activeSosAlert) return;
    const updateElapsed = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - new Date(activeSosAlert.createdAt).getTime()) / 1000),
      );
      setElapsedSec(diff);
    };
    updateElapsed();
    const timer = setInterval(updateElapsed, 1000);
    return () => clearInterval(timer);
  }, [activeSosAlert]);

  useEffect(() => {
    if (!activeSosAlert || !notificationSettings.sosSoundBypassSilent) return;
    let sound: Audio.Sound | null = null;
    let cancelled = false;

    (async () => {
      try {
        await Audio.setAudioModeAsync({
          playsInSilentModeIOS: true,
          shouldDuckAndroid: false,
        });
        const created = await Audio.Sound.createAsync(
          require('../../../assets/sos-alarm.wav'),
          { isLooping: true, shouldPlay: true, volume: 1.0 },
        );
        sound = created.sound;
        if (cancelled) {
          await sound.stopAsync();
          await sound.unloadAsync();
        }
      } catch {
        // Ignore audio errors on unsupported environments
      }
    })();

    return () => {
      cancelled = true;
      if (sound) {
        sound.stopAsync().catch(() => {});
        sound.unloadAsync().catch(() => {});
      }
    };
  }, [activeSosAlert, notificationSettings.sosSoundBypassSilent]);

  if (!activeSosAlert) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={[styles.container, { backgroundColor: palette.background }]}>
        <View style={[styles.sirenCircle, { backgroundColor: palette.dangerTint }]}>
          <Ionicons name="warning" size={44} color={palette.danger} />
        </View>

        <Text style={[styles.title, { color: palette.danger }]}>ЭКСТРЕННЫЙ ВЫЗОВ SOS!</Text>
        <Text style={[styles.subtitle, { color: palette.textMuted }]}>
          Сигнал наивысшего приоритета (US-15)
        </Text>

        <Card style={{ width: '100%', borderColor: palette.danger, marginVertical: 18 }}>
          <View style={[styles.wardBox, { backgroundColor: palette.dangerTint }]}>
            <Text style={[styles.wardText, { color: palette.danger }]}>
              ПАЛАТА №{activeSosAlert.wardNumber}
            </Text>
          </View>

          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>Пациент:</Text>
          <Text style={[styles.fieldValLarge, { color: palette.textPrimary }]}>
            {activeSosAlert.patientName}, {activeSosAlert.patientAge} лет
          </Text>

          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
            Клинический диагноз:
          </Text>
          <Text style={[styles.fieldVal, { color: palette.textPrimary }]}>
            {activeSosAlert.diagnosis}
          </Text>

          <Text style={[styles.fieldLabel, { color: palette.textMuted }]}>
            Лечащий врач отделения:
          </Text>
          <Text style={[styles.fieldVal, { color: palette.primary }]}>
            {activeSosAlert.doctorName} (Оповещён параллельно)
          </Text>

          <View style={[styles.timerBox, { backgroundColor: palette.surfaceAlt }]}>
            <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
              ⏱ Время вызова:{' '}
              {new Date(activeSosAlert.createdAt).toLocaleTimeString('ru-RU')} • Прошло:{' '}
              {elapsedSec} сек
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 10, marginTop: 2 }}>
              Норматив прибытия в палату: до 2 минут
            </Text>
          </View>
        </Card>

        <TouchableOpacity
          onPress={() => acceptSos(activeSosAlert.id)}
          style={[styles.acceptBtn, { backgroundColor: palette.success }]}
        >
          <Text style={styles.acceptText}>✓ ПРИНЯЛ ВЫЗОВ (ПРИБЫЛ)</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={dismissSosOverlay}
          style={[
            styles.secondaryBtn,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text style={{ color: palette.textPrimary, fontSize: 13, fontWeight: '600' }}>
            Свернуть в журнал SOS
          </Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sirenCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 12, marginTop: 4 },
  wardBox: {
    borderRadius: RADII.nested,
    paddingVertical: 10,
    alignItems: 'center',
    marginBottom: 14,
  },
  wardText: { fontSize: 22, fontWeight: '900' },
  fieldLabel: { fontSize: 11, marginTop: 6 },
  fieldValLarge: { fontSize: 16, fontWeight: '800', marginTop: 2 },
  fieldVal: { fontSize: 13, fontWeight: '700', marginTop: 2 },
  timerBox: {
    borderRadius: RADII.nested,
    padding: 10,
    marginTop: 14,
  },
  acceptBtn: {
    width: '100%',
    borderRadius: RADII.pill,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: 10,
  },
  acceptText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  secondaryBtn: {
    width: '100%',
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
  },
});
