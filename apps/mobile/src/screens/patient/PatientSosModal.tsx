import React, { useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function PatientSosModal({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const { user, triggerSos } = useApp();
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleConfirm = async () => {
    setSending(true);
    setErrorMsg(null);
    try {
      await triggerSos();
      setSentSuccess(true);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Ошибка отправки SOS');
    } finally {
      setSending(false);
    }
  };

  const handleClose = () => {
    setSentSuccess(false);
    setErrorMsg(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View style={[styles.overlay, { backgroundColor: palette.overlay }]}>
        <View
          style={[
            styles.dialog,
            { backgroundColor: palette.surface, borderColor: palette.danger },
          ]}
        >
          <View style={[styles.iconCircle, { backgroundColor: palette.dangerTint }]}>
            <Ionicons name="warning" size={34} color={palette.danger} />
          </View>

          <Text style={[styles.title, { color: palette.danger }]}>
            {sentSuccess ? 'СИГНАЛ SOS ОТПРАВЛЕН!' : 'ЭКСТРЕННЫЙ ВЫЗОВ ПЕРСОНАЛА'}
          </Text>

          <Text style={[styles.patientInfo, { color: palette.textPrimary }]}>
            Палата №{user?.wardNumber ?? '204'} • {user?.fullName}
          </Text>

          <Text style={[styles.description, { color: palette.textMuted }]}>
            {sentSuccess
              ? 'Постовая медсестра и лечащий врач получили сигнал. Ожидайте прибытия (норматив до 2 минут).'
              : 'Дежурный персонал получит звуковой сигнал и экстренное уведомление с номером палаты.'}
          </Text>

          {errorMsg && (
            <Text style={{ color: palette.danger, fontSize: 12, marginBottom: 10 }}>
              {errorMsg}
            </Text>
          )}

          {!sentSuccess ? (
            <TouchableOpacity
              onPress={handleConfirm}
              disabled={sending}
              style={[styles.confirmBtn, { backgroundColor: palette.danger }]}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.confirmText}>ПОДТВЕРДИТЬ ВЫЗОВ (SOS)</Text>
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={handleClose}
              style={[styles.confirmBtn, { backgroundColor: palette.success }]}
            >
              <Text style={styles.confirmText}>ПОНЯТНО</Text>
            </TouchableOpacity>
          )}

          {!sentSuccess && (
            <TouchableOpacity
              onPress={handleClose}
              style={[styles.cancelBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <Text style={[styles.cancelText, { color: palette.textPrimary }]}>
                Отмена (ложное нажатие)
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  dialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 20,
    borderWidth: 1.5,
    padding: 22,
    alignItems: 'center',
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  patientInfo: {
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
    marginBottom: 18,
  },
  confirmBtn: {
    width: '100%',
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  confirmText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  cancelBtn: {
    width: '100%',
    borderRadius: RADII.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
