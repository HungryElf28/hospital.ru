import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import {
  LoginRequest,
  NotificationSettings,
  ReadmitPatientRequest,
  RegisterRequest,
  SosAlert,
  UserProfile,
  UserRole,
} from '@hospital/shared';
import { ApiHospitalClient } from '../data/apiClient';
import { DataMode, IHospitalClient } from '../data/client';
import { LocalHospitalClient } from '../data/localClient';

const STORAGE_KEYS = {
  DATA_MODE: 'hospital.data_mode',
  SERVER_URL: 'hospital.server_url',
  SESSION: 'hospital.session',
  NOTIFICATIONS: 'hospital.notifications',
} as const;

interface StoredSession {
  token: string;
  user: UserProfile;
  defaultCaseId: string | null;
  mode: DataMode;
}

interface AppContextValue {
  dataMode: DataMode;
  switchDataMode: (mode: DataMode) => void;
  serverUrl: string;
  setServerUrl: (url: string) => void;
  client: IHospitalClient;
  user: UserProfile | null;
  defaultCaseId: string | null;
  activeSosAlert: SosAlert | null;
  dismissSosOverlay: () => void;
  lastUpdatedTick: number;
  bumpUpdatedTick: () => void;
  notificationSettings: NotificationSettings;
  setNotificationSettings: React.Dispatch<React.SetStateAction<NotificationSettings>>;
  login: (req: LoginRequest) => Promise<void>;
  register: (req: RegisterRequest) => Promise<void>;
  demoLogin: (role: UserRole) => Promise<void>;
  readmitPatient: (req: ReadmitPatientRequest) => Promise<void>;
  logout: () => void;
  triggerSos: (caseId?: string) => Promise<SosAlert>;
  acceptSos: (sosId: string) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const apiClientRef = useRef<ApiHospitalClient>(new ApiHospitalClient());
  const localClientRef = useRef<LocalHospitalClient>(new LocalHospitalClient());

  const [dataMode, setDataMode] = useState<DataMode>('api');
  const [serverUrl, setServerUrlState] = useState<string>(apiClientRef.current.getServerUrl());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [defaultCaseId, setDefaultCaseId] = useState<string | null>(null);
  const [activeSosAlert, setActiveSosAlert] = useState<SosAlert | null>(null);
  const [lastUpdatedTick, setLastUpdatedTick] = useState(0);
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    sosSoundBypassSilent: true,
    medicationReminders: true,
    procedureVibration: true,
  });

  // Restore saved settings & session on startup
  useEffect(() => {
    (async () => {
      try {
        const [savedMode, savedUrl, savedNotif, savedSessionRaw] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.DATA_MODE),
          AsyncStorage.getItem(STORAGE_KEYS.SERVER_URL),
          AsyncStorage.getItem(STORAGE_KEYS.NOTIFICATIONS),
          AsyncStorage.getItem(STORAGE_KEYS.SESSION),
        ]);

        if (savedUrl) {
          setServerUrlState(savedUrl);
          apiClientRef.current.setServerUrl(savedUrl);
        }
        const resolvedMode: DataMode =
          savedMode === 'local' || savedMode === 'api' ? savedMode : 'api';
        setDataMode(resolvedMode);

        if (savedNotif) {
          setNotificationSettings(JSON.parse(savedNotif) as NotificationSettings);
        }

        if (savedSessionRaw) {
          const sess = JSON.parse(savedSessionRaw) as StoredSession;
          if (sess?.user && sess?.token && sess.mode === resolvedMode) {
            const targetClient =
              resolvedMode === 'api' ? apiClientRef.current : localClientRef.current;
            targetClient.setToken(sess.token);
            if (resolvedMode === 'local') {
              await localClientRef.current.demoLogin(sess.user.role);
            }
            setUser(sess.user);
            setDefaultCaseId(sess.defaultCaseId ?? null);
          }
        }
      } catch {
        // Ignore storage read errors
      }
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem(STORAGE_KEYS.NOTIFICATIONS, JSON.stringify(notificationSettings)).catch(
      () => {},
    );
  }, [notificationSettings]);

  const client: IHospitalClient =
    dataMode === 'api' ? apiClientRef.current : localClientRef.current;

  const setServerUrl = useCallback((url: string) => {
    setServerUrlState(url);
    apiClientRef.current.setServerUrl(url);
    AsyncStorage.setItem(STORAGE_KEYS.SERVER_URL, url).catch(() => {});
  }, []);

  const persistSession = useCallback(
    (token: string, nextUser: UserProfile, nextCaseId: string | null, mode: DataMode) => {
      const payload: StoredSession = { token, user: nextUser, defaultCaseId: nextCaseId, mode };
      AsyncStorage.setItem(STORAGE_KEYS.SESSION, JSON.stringify(payload)).catch(() => {});
    },
    [],
  );

  const switchDataMode = useCallback((mode: DataMode) => {
    setDataMode(mode);
    AsyncStorage.setItem(STORAGE_KEYS.DATA_MODE, mode).catch(() => {});
    AsyncStorage.removeItem(STORAGE_KEYS.SESSION).catch(() => {});
    setUser(null);
    setDefaultCaseId(null);
    setActiveSosAlert(null);
  }, []);

  const login = useCallback(
    async (req: LoginRequest) => {
      const res = await client.login(req);
      client.setToken(res.token);
      const nextCaseId = res.defaultCaseId ?? null;
      setUser(res.user);
      setDefaultCaseId(nextCaseId);
      persistSession(res.token, res.user, nextCaseId, dataMode);
    },
    [client, dataMode, persistSession],
  );

  const register = useCallback(
    async (req: RegisterRequest) => {
      const res = await client.register(req);
      client.setToken(res.token);
      const nextCaseId = res.defaultCaseId ?? null;
      setUser(res.user);
      setDefaultCaseId(nextCaseId);
      persistSession(res.token, res.user, nextCaseId, dataMode);
    },
    [client, dataMode, persistSession],
  );

  const demoLogin = useCallback(
    async (role: UserRole) => {
      const res = await client.demoLogin(role);
      client.setToken(res.token);
      const nextCaseId = res.defaultCaseId ?? null;
      setUser(res.user);
      setDefaultCaseId(nextCaseId);
      persistSession(res.token, res.user, nextCaseId, dataMode);
    },
    [client, dataMode, persistSession],
  );

  const readmitPatient = useCallback(
    async (req: ReadmitPatientRequest) => {
      const res = await client.readmitPatient(req);
      setUser(res.user);
      setDefaultCaseId(res.defaultCaseId);
      setLastUpdatedTick((t) => t + 1);
      const savedRaw = await AsyncStorage.getItem(STORAGE_KEYS.SESSION).catch(() => null);
      const token = savedRaw ? (JSON.parse(savedRaw) as StoredSession).token : `token-${res.user.id}`;
      persistSession(token, res.user, res.defaultCaseId, dataMode);
    },
    [client, dataMode, persistSession],
  );

  const logout = useCallback(() => {
    client.setToken(null);
    AsyncStorage.removeItem(STORAGE_KEYS.SESSION).catch(() => {});
    setUser(null);
    setDefaultCaseId(null);
    setActiveSosAlert(null);
  }, [client]);

  const triggerSos = useCallback(
    async (caseId?: string) => {
      const alert = await client.triggerSos(caseId ?? defaultCaseId ?? undefined);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return alert;
    },
    [client, defaultCaseId],
  );

  const acceptSos = useCallback(
    async (sosId: string) => {
      await client.acceptSos(sosId);
      setActiveSosAlert(null);
      setLastUpdatedTick((t) => t + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    },
    [client],
  );

  const dismissSosOverlay = useCallback(() => {
    setActiveSosAlert(null);
  }, []);

  const bumpUpdatedTick = useCallback(() => {
    setLastUpdatedTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!user) return;
    const disconnect = client.connectRealtime({
      onSosCreated: (alert) => {
        setLastUpdatedTick((t) => t + 1);
        if (user.role === 'NURSE' || user.role === 'DOCTOR') {
          if (!user.postNumber || user.postNumber === alert.postNumber) {
            setActiveSosAlert(alert);
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          }
        }
      },
      onSosAccepted: () => {
        setLastUpdatedTick((t) => t + 1);
        setActiveSosAlert(null);
      },
      onCaseUpdated: () => {
        setLastUpdatedTick((t) => t + 1);
      },
      onScheduleUpdated: () => {
        setLastUpdatedTick((t) => t + 1);
      },
    });
    return disconnect;
  }, [client, user]);

  const value = useMemo<AppContextValue>(
    () => ({
      dataMode,
      switchDataMode,
      serverUrl,
      setServerUrl,
      client,
      user,
      defaultCaseId,
      activeSosAlert,
      dismissSosOverlay,
      lastUpdatedTick,
      bumpUpdatedTick,
      notificationSettings,
      setNotificationSettings,
      login,
      register,
      demoLogin,
      readmitPatient,
      logout,
      triggerSos,
      acceptSos,
    }),
    [
      dataMode,
      switchDataMode,
      serverUrl,
      setServerUrl,
      client,
      user,
      defaultCaseId,
      activeSosAlert,
      dismissSosOverlay,
      lastUpdatedTick,
      bumpUpdatedTick,
      notificationSettings,
      login,
      register,
      demoLogin,
      readmitPatient,
      logout,
      triggerSos,
      acceptSos,
    ],
  );

  return React.createElement(AppContext.Provider, { value }, children);
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
