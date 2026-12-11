import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { ThemePreference, UserRole } from '@hospital/shared';
import { Badge, Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

export function SettingsScreen() {
  const navigation = useNavigation();
  const { palette, preference, setPreference } = useTheme();
  const {
    user,
    demoLogin,
    logout,
    dataMode,
    switchDataMode,
    serverUrl,
    setServerUrl,
    notificationSettings,
    setNotificationSettings,
  } = useApp();

  if (!user) return null;

  const roleSubtitle =
    user.role === 'PATIENT'
      ? `Пациент • Палата №${user.wardNumber ?? '204'} • ИБ №${user.login}`
      : user.role === 'DOCTOR'
        ? `Врач • ${user.department}`
        : `Медсестра • Пост №${user.postNumber ?? 2} • ${user.department}`;

  const handleDemoSwitch = async (targetRole: UserRole) => {
    try {
      await demoLogin(targetRole);
    } catch {
      // Fallback automatically to local mode if server unreachable during quick demo switch
      switchDataMode('local');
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
            Настройки и профиль
          </Text>
          <Badge label="hospital.ru v1.0.4" variant="info" />
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Card style={{ marginBottom: 16 }}>
          <View style={styles.profileRow}>
            <View style={[styles.avatar, { backgroundColor: palette.primary }]}>
              <Text style={styles.avatarText}>{user.initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.profileName, { color: palette.textPrimary }]}>
                {user.fullName}
              </Text>
              <Text style={[styles.profileSub, { color: palette.textMuted }]}>{roleSubtitle}</Text>
              <Text style={[styles.profileSub, { color: palette.primary, fontWeight: '600' }]}>
                🏥 {user.institutionName}
              </Text>
              {user.omsPolicy && (
                <Text style={[styles.omsText, { color: palette.primary }]}>
                  Полис ОМС: {user.omsPolicy} (Активен)
                </Text>
              )}
            </View>
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Тема оформления (Интерфейс)
        </Text>
        <Card style={{ marginBottom: 16 }}>
          <View style={styles.themeRow}>
            {(
              [
                { key: 'dark', label: '🌙 Тёмная' },
                { key: 'light', label: '☀️ Светлая' },
                { key: 'auto', label: '⚙️ Авто' },
              ] as { key: ThemePreference; label: string }[]
            ).map((item) => {
              const active = preference === item.key;
              return (
                <TouchableOpacity
                  key={item.key}
                  onPress={() => setPreference(item.key)}
                  style={[
                    styles.themeBtn,
                    {
                      backgroundColor: active ? palette.primary : palette.surfaceAlt,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: active ? '#FFFFFF' : palette.textMuted,
                      fontSize: 12,
                      fontWeight: active ? '700' : '500',
                    }}
                  >
                    {item.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={[styles.hintText, { color: palette.textMuted }]}>
            {palette.mode === 'dark'
              ? 'Выбрана контрастная тёмная тема для стационара'
              : 'Выбрана мягкая светлая тема для комфортного чтения'}
          </Text>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Оповещения и сигналы
        </Text>
        <Card style={{ marginBottom: 16, gap: 14 }}>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.switchTitle, { color: palette.textPrimary }]}>
                🚨 Звуковой сигнал экстренного SOS
              </Text>
              <Text style={[styles.switchSub, { color: palette.textMuted }]}>
                Максимальная громкость в обход беззвучного
              </Text>
            </View>
            <Switch
              value={notificationSettings.sosSoundBypassSilent}
              onValueChange={(v) =>
                setNotificationSettings((prev) => ({ ...prev, sosSoundBypassSilent: v }))
              }
              trackColor={{ false: palette.border, true: palette.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.switchTitle, { color: palette.textPrimary }]}>
                💊 Напоминания о приёме лекарств
              </Text>
              <Text style={[styles.switchSub, { color: palette.textMuted }]}>
                Уведомление за 15 мин до приёма
              </Text>
            </View>
            <Switch
              value={notificationSettings.medicationReminders}
              onValueChange={(v) =>
                setNotificationSettings((prev) => ({ ...prev, medicationReminders: v }))
              }
              trackColor={{ false: palette.border, true: palette.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.switchTitle, { color: palette.textPrimary }]}>
                📳 Вибросигнал при назначении процедур
              </Text>
              <Text style={[styles.switchSub, { color: palette.textMuted }]}>
                Тактильный отклик при новых отметках
              </Text>
            </View>
            <Switch
              value={notificationSettings.procedureVibration}
              onValueChange={(v) =>
                setNotificationSettings((prev) => ({ ...prev, procedureVibration: v }))
              }
              trackColor={{ false: palette.border, true: palette.primary }}
            />
          </View>
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Источник данных (Сервер / Локально)
        </Text>
        <Card style={{ marginBottom: 16 }}>
          <View style={styles.themeRow}>
            <TouchableOpacity
              onPress={() => switchDataMode('api')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: dataMode === 'api' ? palette.primary : palette.surfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: dataMode === 'api' ? '#FFFFFF' : palette.textMuted,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                Сервер API + WS
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => switchDataMode('local')}
              style={[
                styles.themeBtn,
                {
                  backgroundColor: dataMode === 'local' ? palette.primary : palette.surfaceAlt,
                },
              ]}
            >
              <Text
                style={{
                  color: dataMode === 'local' ? '#FFFFFF' : palette.textMuted,
                  fontSize: 12,
                  fontWeight: '700',
                }}
              >
                Локальный (Вариант 1)
              </Text>
            </TouchableOpacity>
          </View>
          {dataMode === 'api' && (
            <TextInput
              value={serverUrl}
              onChangeText={setServerUrl}
              placeholder="http://10.0.2.2:3001"
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              style={[
                styles.urlInput,
                {
                  backgroundColor: palette.surfaceAlt,
                  borderColor: palette.border,
                  color: palette.textPrimary,
                },
              ]}
            />
          )}
        </Card>

        <Text style={[styles.sectionTitle, { color: palette.textPrimary }]}>
          Демо-доступ (Быстрая смена роли)
        </Text>
        <View style={styles.demoRow}>
          {(
            [
              { role: 'PATIENT', label: 'Пациент' },
              { role: 'DOCTOR', label: 'Врач' },
              { role: 'NURSE', label: 'Медсестра' },
            ] as { role: UserRole; label: string }[]
          ).map((item) => {
            const active = user.role === item.role;
            return (
              <TouchableOpacity
                key={item.role}
                onPress={() => handleDemoSwitch(item.role)}
                style={[
                  styles.demoBtn,
                  {
                    backgroundColor: active ? palette.primary : palette.surface,
                    borderColor: active ? palette.primary : palette.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : palette.textPrimary,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <TouchableOpacity
          onPress={logout}
          style={[
            styles.logoutBtn,
            { backgroundColor: palette.dangerTint, borderColor: palette.danger },
          ]}
        >
          <Ionicons name="log-out-outline" size={16} color={palette.danger} />
          <Text style={[styles.logoutText, { color: palette.danger }]}>Выйти из системы</Text>
        </TouchableOpacity>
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
  headerTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4 },
  container: { padding: 16, paddingBottom: 40 },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  profileName: { fontSize: 15, fontWeight: '700' },
  profileSub: { fontSize: 11, marginTop: 2 },
  omsText: { fontSize: 11, fontWeight: '600', marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '700', marginBottom: 8 },
  themeRow: { flexDirection: 'row', gap: 8 },
  themeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: RADII.pill,
    alignItems: 'center',
  },
  hintText: { fontSize: 11, marginTop: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchTitle: { fontSize: 12, fontWeight: '700' },
  switchSub: { fontSize: 10, marginTop: 2 },
  urlInput: {
    marginTop: 10,
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
  },
  demoRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  demoBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 10,
    alignItems: 'center',
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingVertical: 14,
  },
  logoutText: { fontSize: 13, fontWeight: '700' },
});
