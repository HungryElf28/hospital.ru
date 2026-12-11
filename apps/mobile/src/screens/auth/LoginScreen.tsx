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
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import {
  DEFAULT_INSTITUTIONS,
  MedicalInstitution,
  UserRole,
  getPasswordRuleChecks,
  validatePassword,
} from '@hospital/shared';
import { Card } from '../../components/UiKit';
import { useApp } from '../../store/AppContext';
import { RADII, useTheme } from '../../theme/tokens';

const ROLE_DEFAULTS: Record<UserRole, { label: string; login: string; placeholder: string }> = {
  PATIENT: {
    label: 'Пациент',
    login: '10482-26',
    placeholder: 'Номер истории болезни / логин',
  },
  DOCTOR: {
    label: 'Врач',
    login: 'smirnov',
    placeholder: 'Логин врача (напр. smirnov)',
  },
  NURSE: {
    label: 'Медсестра',
    login: 'kovaleva',
    placeholder: 'Логин медсестры (напр. kovaleva)',
  },
};

export function LoginScreen() {
  const navigation = useNavigation<any>();
  const { palette, preference, setPreference } = useTheme();
  const { client, login, register, dataMode, switchDataMode, serverUrl, setServerUrl } = useApp();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [role, setRole] = useState<UserRole>('PATIENT');
  const [loginValue, setLoginValue] = useState(ROLE_DEFAULTS.PATIENT.login);
  const [password, setPassword] = useState('123456');
  const [showPassword, setShowPassword] = useState(false);

  // Registration fields
  const [institutions, setInstitutions] = useState<MedicalInstitution[]>(DEFAULT_INSTITUTIONS);
  const [institutionId, setInstitutionId] = useState<string>(DEFAULT_INSTITUTIONS[0].id);
  const [department, setDepartment] = useState<string>(DEFAULT_INSTITUTIONS[0].departments[0]);
  const [fullName, setFullName] = useState('');
  const [wardNumber, setWardNumber] = useState('205');
  const [postNumber, setPostNumber] = useState('2');
  const [patientAge, setPatientAge] = useState('35');
  const [diagnosis, setDiagnosis] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showServerConfig, setShowServerConfig] = useState(false);

  useEffect(() => {
    client
      .getInstitutions()
      .then((list) => {
        if (list.length > 0) {
          setInstitutions(list);
        }
      })
      .catch(() => {
        setInstitutions(DEFAULT_INSTITUTIONS);
      });
  }, [client, dataMode, serverUrl]);

  const selectedInst =
    institutions.find((i) => i.id === institutionId) || institutions[0] || DEFAULT_INSTITUTIONS[0];

  const handleSelectInstitution = (inst: MedicalInstitution) => {
    setInstitutionId(inst.id);
    if (!inst.departments.includes(department)) {
      setDepartment(inst.departments[0] || 'Терапия');
    }
  };

  const handleModeSwitch = (next: 'login' | 'register') => {
    setAuthMode(next);
    setErrorMsg(null);
    if (next === 'login') {
      setLoginValue(ROLE_DEFAULTS[role].login);
      setPassword('123456');
    } else {
      setLoginValue('');
      setPassword('');
    }
  };

  const handleRoleChange = (nextRole: UserRole) => {
    setRole(nextRole);
    setErrorMsg(null);
    if (authMode === 'login') {
      setLoginValue(ROLE_DEFAULTS[nextRole].login);
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      if (authMode === 'login') {
        await login({ role, login: loginValue.trim(), password });
      } else {
        const pwdErr = validatePassword(password, loginValue);
        if (pwdErr) {
          setErrorMsg(pwdErr);
          return;
        }
        await register({
          role,
          login: loginValue.trim(),
          password,
          fullName: fullName.trim(),
          institutionId: selectedInst.id,
          department,
          wardNumber: role === 'PATIENT' ? wardNumber.trim() || '101' : undefined,
          postNumber: role === 'NURSE' ? Number(postNumber) || 1 : undefined,
          patientAge: role === 'PATIENT' ? Number(patientAge) || 35 : undefined,
          diagnosis: role === 'PATIENT' ? diagnosis.trim() || undefined : undefined,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Не удалось выполнить операцию';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  const toggleTheme = () => {
    setPreference(palette.mode === 'light' ? 'dark' : 'light');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => setShowServerConfig((v) => !v)}
              style={[
                styles.modePill,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Ionicons
                name={dataMode === 'api' ? 'cloud-outline' : 'phone-portrait-outline'}
                size={13}
                color={palette.primary}
              />
              <Text style={[styles.modePillText, { color: palette.textMuted }]}>
                {dataMode === 'api' ? 'Сервер API' : 'Локально'}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={toggleTheme}
              style={[
                styles.themePill,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={[styles.themePillText, { color: palette.textPrimary }]}>
                {palette.mode === 'light' ? '🌙 Тёмная' : '☀️ Светлая'}
              </Text>
            </TouchableOpacity>
          </View>

          {showServerConfig && (
            <Card style={{ marginBottom: 16 }}>
              <Text style={[styles.configTitle, { color: palette.textPrimary }]}>
                Режим источника данных
              </Text>
              <View style={styles.modeSwitchRow}>
                <TouchableOpacity
                  onPress={() => switchDataMode('api')}
                  style={[
                    styles.modeOption,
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
                    Клиент + Сервер
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => switchDataMode('local')}
                  style={[
                    styles.modeOption,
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
                    Локальный MVP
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
                    styles.serverInput,
                    {
                      backgroundColor: palette.surfaceAlt,
                      borderColor: palette.border,
                      color: palette.textPrimary,
                    },
                  ]}
                />
              )}
            </Card>
          )}

          <View style={styles.brandBlock}>
            <View style={styles.brandRow}>
              <Text style={[styles.brandName, { color: palette.primary }]}>hospital.ru</Text>
              <Text style={[styles.brandDot, { color: palette.danger }]}> •</Text>
            </View>
            <Text style={[styles.brandSubtitle, { color: palette.textMuted }]}>
              Единая цифровая система стационара
            </Text>
          </View>

          {/* Auth mode switch: Login vs Register */}
          <View
            style={[
              styles.authModeRow,
              { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
            ]}
          >
            <TouchableOpacity
              onPress={() => handleModeSwitch('login')}
              style={[
                styles.authModeBtn,
                authMode === 'login' && { backgroundColor: palette.surface },
              ]}
            >
              <Text
                style={{
                  color: authMode === 'login' ? palette.primary : palette.textMuted,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                Вход
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => handleModeSwitch('register')}
              style={[
                styles.authModeBtn,
                authMode === 'register' && { backgroundColor: palette.surface },
              ]}
            >
              <Text
                style={{
                  color: authMode === 'register' ? palette.primary : palette.textMuted,
                  fontSize: 13,
                  fontWeight: '700',
                }}
              >
                Регистрация
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.segmentWrap,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            {(['PATIENT', 'DOCTOR', 'NURSE'] as UserRole[]).map((r) => {
              const active = role === r;
              return (
                <TouchableOpacity
                  key={r}
                  onPress={() => handleRoleChange(r)}
                  style={[styles.segmentBtn, active && { backgroundColor: palette.primary }]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color: active ? '#FFFFFF' : palette.textMuted,
                        fontWeight: active ? '700' : '500',
                      },
                    ]}
                  >
                    {ROLE_DEFAULTS[r].label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {authMode === 'register' && (
            <>
              <Text style={[styles.fieldLabel, { color: palette.textPrimary }]}>
                {role === 'PATIENT'
                  ? 'Выберите медучреждение (куда поступаете):'
                  : 'Выберите медучреждение (где работаете):'}
              </Text>
              <View style={styles.instList}>
                {institutions.map((inst) => {
                  const active = inst.id === selectedInst.id;
                  return (
                    <TouchableOpacity
                      key={inst.id}
                      onPress={() => handleSelectInstitution(inst)}
                      style={[
                        styles.instCard,
                        {
                          backgroundColor: active ? palette.primaryTint : palette.surface,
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
              </View>

              <Text style={[styles.fieldLabel, { color: palette.textPrimary }]}>Отделение:</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ marginBottom: 12 }}
              >
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {selectedInst.departments.map((dep) => {
                    const active = dep === department;
                    return (
                      <TouchableOpacity
                        key={dep}
                        onPress={() => setDepartment(dep)}
                        style={[
                          styles.deptChip,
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
                            fontWeight: active ? '700' : '500',
                          }}
                        >
                          {dep}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </ScrollView>

              <View
                style={[
                  styles.inputBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="id-card-outline" size={16} color={palette.primary} />
                <TextInput
                  value={fullName}
                  onChangeText={setFullName}
                  placeholder="ФИО (напр. Петров Алексей Игоревич)"
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, { color: palette.textPrimary }]}
                />
              </View>
            </>
          )}

          <View
            style={[
              styles.inputBox,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="person" size={16} color={palette.primary} />
            <TextInput
              value={loginValue}
              onChangeText={setLoginValue}
              placeholder={ROLE_DEFAULTS[role].placeholder}
              placeholderTextColor={palette.textMuted}
              autoCapitalize="none"
              style={[styles.input, { color: palette.textPrimary }]}
            />
          </View>

          <View
            style={[
              styles.inputBox,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Ionicons name="lock-closed" size={16} color={palette.warning} />
            <TextInput
              value={password}
              onChangeText={setPassword}
              placeholder={
                authMode === 'login'
                  ? 'Пароль (демо: 123456)'
                  : 'Надёжный пароль (мин. 8 симв.)'
              }
              placeholderTextColor={palette.textMuted}
              secureTextEntry={!showPassword}
              style={[styles.input, { color: palette.textPrimary }]}
            />
            <TouchableOpacity onPress={() => setShowPassword((v) => !v)}>
              <Ionicons
                name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color={palette.textMuted}
              />
            </TouchableOpacity>
          </View>

          {authMode === 'register' && (
            <Card style={{ marginBottom: 12 }}>
              <Text style={{ color: palette.textPrimary, fontSize: 12, fontWeight: '700', marginBottom: 6 }}>
                Требования к паролю:
              </Text>
              {getPasswordRuleChecks(password, loginValue).map((rule) => (
                <View key={rule.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                  <Ionicons
                    name={rule.passed ? 'checkmark-circle' : 'ellipse-outline'}
                    size={14}
                    color={rule.passed ? palette.success : palette.textMuted}
                  />
                  <Text
                    style={{
                      fontSize: 11,
                      color: rule.passed ? palette.success : palette.textMuted,
                      fontWeight: rule.passed ? '600' : '400',
                    }}
                  >
                    {rule.label}
                  </Text>
                </View>
              ))}
            </Card>
          )}

          {authMode === 'register' && role === 'PATIENT' && (
            <>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View
                  style={[
                    styles.inputBox,
                    { flex: 1, backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>Палата:</Text>
                  <TextInput
                    value={wardNumber}
                    onChangeText={setWardNumber}
                    placeholder="205"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.input, { color: palette.textPrimary }]}
                  />
                </View>
                <View
                  style={[
                    styles.inputBox,
                    { flex: 1, backgroundColor: palette.surface, borderColor: palette.border },
                  ]}
                >
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>Возраст:</Text>
                  <TextInput
                    value={patientAge}
                    onChangeText={setPatientAge}
                    keyboardType="numeric"
                    placeholder="35"
                    placeholderTextColor={palette.textMuted}
                    style={[styles.input, { color: palette.textPrimary }]}
                  />
                </View>
              </View>
              <View
                style={[
                  styles.inputBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Ionicons name="medkit-outline" size={16} color={palette.primary} />
                <TextInput
                  value={diagnosis}
                  onChangeText={setDiagnosis}
                  placeholder="Повод обращения / диагноз (необязательно)"
                  placeholderTextColor={palette.textMuted}
                  style={[styles.input, { color: palette.textPrimary }]}
                />
              </View>
            </>
          )}

          {authMode === 'register' && role === 'NURSE' && (
            <View
              style={[
                styles.inputBox,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>Номер поста:</Text>
              <TextInput
                value={postNumber}
                onChangeText={setPostNumber}
                keyboardType="numeric"
                placeholder="2"
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { color: palette.textPrimary }]}
              />
            </View>
          )}

          {errorMsg && (
            <Card style={{ marginBottom: 12, borderColor: palette.danger }}>
              <Text style={{ color: palette.danger, fontSize: 12, fontWeight: '600' }}>
                {errorMsg}
              </Text>
              {dataMode === 'api' && (
                <TouchableOpacity
                  onPress={() => {
                    switchDataMode('local');
                    setErrorMsg(null);
                  }}
                  style={{ marginTop: 8 }}
                >
                  <Text style={{ color: palette.primary, fontSize: 12, fontWeight: '700' }}>
                    Переключиться на локальный офлайн-режим →
                  </Text>
                </TouchableOpacity>
              )}
            </Card>
          )}

          <TouchableOpacity
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.85}
            style={[styles.loginBtn, { backgroundColor: palette.primary }]}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.loginBtnText}>
                {authMode === 'login' ? 'Войти' : 'Зарегистрироваться'}
              </Text>
            )}
          </TouchableOpacity>

          <View style={styles.infoList}>
            <View style={styles.infoRow}>
              <Ionicons name="location" size={16} color={palette.danger} />
              <Text style={[styles.infoText, { color: palette.textMuted }]}>
                {selectedInst.shortName}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.infoRow}
              onPress={() => navigation.navigate('SystemInfo', { topic: 'egisz' })}
            >
              <Ionicons name="shield-checkmark" size={16} color={palette.primary} />
              <Text style={[styles.infoText, { color: palette.textMuted, flex: 1 }]}>
                Защищённый контур ЕГИСЗ (ГОСТ)
              </Text>
              <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.infoRow}
              onPress={() => navigation.navigate('SystemInfo', { topic: 'rules' })}
            >
              <Ionicons name="information-circle-outline" size={16} color={palette.textMuted} />
              <Text style={[styles.infoText, { color: palette.textMuted, flex: 1 }]}>
                Распорядок дня и правила отделения
              </Text>
              <Ionicons name="chevron-forward" size={14} color={palette.textMuted} />
            </TouchableOpacity>
            <View style={styles.infoRow}>
              <Ionicons name="call" size={16} color={palette.danger} />
              <Text style={[styles.infoText, { color: palette.textPrimary, flex: 1 }]}>
                Горячая линия стационара
              </Text>
              <Text style={{ color: palette.primary, fontSize: 13, fontWeight: '700' }}>
                8 800 700 88 88
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Ionicons name="phone-portrait-outline" size={16} color={palette.textMuted} />
              <Text style={[styles.infoText, { color: palette.textMuted }]}>
                Версия системы 1.0.5 (тема: {preference})
              </Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: 20, paddingBottom: 36 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  modePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  modePillText: { fontSize: 11, fontWeight: '600' },
  themePill: {
    borderWidth: 1,
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  themePillText: { fontSize: 11, fontWeight: '700' },
  configTitle: { fontSize: 13, fontWeight: '700', marginBottom: 8 },
  modeSwitchRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  modeOption: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADII.nested,
    alignItems: 'center',
  },
  serverInput: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12,
  },
  brandBlock: { alignItems: 'center', marginBottom: 18 },
  brandRow: { flexDirection: 'row', alignItems: 'center' },
  brandName: { fontSize: 30, fontWeight: '800', letterSpacing: -0.5 },
  brandDot: { fontSize: 30, fontWeight: '800' },
  brandSubtitle: { fontSize: 13, fontWeight: '500', marginTop: 4 },
  authModeRow: {
    flexDirection: 'row',
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 3,
    marginBottom: 12,
  },
  authModeBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    paddingVertical: 8,
    alignItems: 'center',
  },
  segmentWrap: {
    flexDirection: 'row',
    borderRadius: RADII.pill,
    borderWidth: 1,
    padding: 4,
    marginBottom: 14,
  },
  segmentBtn: {
    flex: 1,
    borderRadius: RADII.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  segmentText: { fontSize: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginLeft: 4 },
  instList: { gap: 8, marginBottom: 12 },
  instCard: {
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 11,
  },
  deptChip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 12,
  },
  input: { flex: 1, fontSize: 13, paddingVertical: 0 },
  loginBtn: {
    borderRadius: RADII.pill,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 4,
    marginBottom: 22,
  },
  loginBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  infoList: { gap: 12, paddingHorizontal: 4 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  infoText: { fontSize: 13 },
});
