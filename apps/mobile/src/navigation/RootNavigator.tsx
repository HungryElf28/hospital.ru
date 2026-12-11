import React, { useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { Ionicons } from '@expo/vector-icons';
import { useApp } from '../store/AppContext';
import { useTheme } from '../theme/tokens';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { SystemInfoScreen } from '../screens/auth/SystemInfoScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { PatientCardScreen } from '../screens/patient/PatientCardScreen';
import { PatientScheduleScreen } from '../screens/patient/PatientScheduleScreen';
import { PatientSosModal } from '../screens/patient/PatientSosModal';
import { ReadmitHospitalScreen } from '../screens/patient/ReadmitHospitalScreen';
import { DoctorPatientsScreen } from '../screens/doctor/DoctorPatientsScreen';
import { DoctorEmrScreen } from '../screens/doctor/DoctorEmrScreen';
import { DoctorScheduleScreen } from '../screens/doctor/DoctorScheduleScreen';
import { ExaminationFormScreen } from '../screens/doctor/ExaminationFormScreen';
import { TreatmentTermScreen } from '../screens/doctor/TreatmentTermScreen';
import { NursePatientsScreen } from '../screens/nurse/NursePatientsScreen';
import { NurseScheduleScreen } from '../screens/nurse/NurseScheduleScreen';
import { NurseSosScreen } from '../screens/nurse/NurseSosScreen';
import { NurseSosAlertOverlay } from '../screens/nurse/NurseSosAlertOverlay';
import { ChatsPlaceholderScreen } from '../screens/shared/ChatsPlaceholderScreen';
import { CreatePrescriptionScreen } from '../screens/shared/CreatePrescriptionScreen';
import { DocumentDetailScreen } from '../screens/shared/DocumentDetailScreen';
import { ExaminationDetailScreen } from '../screens/shared/ExaminationDetailScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function PatientTabs() {
  const { palette } = useTheme();
  const [sosOpen, setSosOpen] = useState(false);

  return (
    <>
      <Tab.Navigator
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
          },
          tabBarActiveTintColor: palette.primary,
          tabBarInactiveTintColor: palette.textMuted,
          tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        }}
      >
        <Tab.Screen
          name="PatientCardTab"
          options={{
            tabBarLabel: 'Медкарта',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="add-circle" size={size} color={color} />
            ),
          }}
        >
          {({ navigation }) => (
            <PatientCardScreen
              onOpenSos={() => setSosOpen(true)}
              onGoSchedule={() => navigation.navigate('PatientScheduleTab')}
            />
          )}
        </Tab.Screen>

        <Tab.Screen
          name="PatientScheduleTab"
          options={{
            tabBarLabel: 'Расписание',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="calendar-outline" size={size} color={color} />
            ),
          }}
        >
          {() => <PatientScheduleScreen onOpenSos={() => setSosOpen(true)} />}
        </Tab.Screen>

        <Tab.Screen
          name="PatientChatsTab"
          options={{
            tabBarLabel: 'Чаты',
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="chatbubble-outline" size={size} color={color} />
            ),
          }}
        >
          {() => <ChatsPlaceholderScreen onOpenSos={() => setSosOpen(true)} />}
        </Tab.Screen>
      </Tab.Navigator>

      <PatientSosModal visible={sosOpen} onClose={() => setSosOpen(false)} />
    </>
  );
}

function DoctorTabs() {
  const { palette } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="DoctorPatientsTab"
        component={DoctorPatientsScreen}
        options={{
          tabBarLabel: 'Пациенты',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="DoctorScheduleTab"
        component={DoctorScheduleScreen}
        options={{
          tabBarLabel: 'Расписание',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="calendar-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="DoctorChatsTab"
        component={ChatsPlaceholderScreen}
        options={{
          tabBarLabel: 'Чаты',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="chatbubble-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

function NurseTabs() {
  const { palette } = useTheme();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
        },
        tabBarActiveTintColor: palette.primary,
        tabBarInactiveTintColor: palette.textMuted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="NursePatientsTab"
        component={NursePatientsScreen}
        options={{
          tabBarLabel: 'Пациенты',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="people" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="NurseScheduleTab"
        component={NurseScheduleScreen}
        options={{
          tabBarLabel: 'Назначения',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="clipboard-outline" size={size} color={color} />
          ),
        }}
      />
      <Tab.Screen
        name="NurseSosTab"
        component={NurseSosScreen}
        options={{
          tabBarLabel: 'SOS & Чаты',
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="notifications-outline" size={size} color={color} />
          ),
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { user } = useApp();

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!user ? (
          <>
            <Stack.Screen name="Login" component={LoginScreen} />
            <Stack.Screen name="SystemInfo" component={SystemInfoScreen} />
          </>
        ) : (
          <>
            {user.role === 'PATIENT' && (
              <>
                <Stack.Screen name="PatientRoot" component={PatientTabs} />
                <Stack.Screen name="ReadmitHospital" component={ReadmitHospitalScreen} />
              </>
            )}
            {user.role === 'DOCTOR' && (
              <>
                <Stack.Screen name="DoctorRoot" component={DoctorTabs} />
                <Stack.Screen name="DoctorEmr" component={DoctorEmrScreen} />
                <Stack.Screen name="ExaminationForm" component={ExaminationFormScreen} />
                <Stack.Screen name="TreatmentTerm" component={TreatmentTermScreen} />
              </>
            )}
            {user.role === 'NURSE' && (
              <Stack.Screen name="NurseRoot" component={NurseTabs} />
            )}
            <Stack.Screen name="CreatePrescription" component={CreatePrescriptionScreen} />
            <Stack.Screen name="DocumentDetail" component={DocumentDetailScreen} />
            <Stack.Screen name="ExaminationDetail" component={ExaminationDetailScreen} />
            <Stack.Screen name="Settings" component={SettingsScreen} />
          </>
        )}
      </Stack.Navigator>
      {user && (user.role === 'NURSE' || user.role === 'DOCTOR') && (
        <NurseSosAlertOverlay />
      )}
    </NavigationContainer>
  );
}
