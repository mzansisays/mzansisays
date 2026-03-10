import { useEffect, useState, useRef } from 'react';
import { Text, AppState } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';

SplashScreen.preventAutoHideAsync();
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { supabase } from './lib/supabase';
import HomeScreen from './screens/HomeScreen';
import ReportScreen from './screens/ReportScreen';
import MyReportsScreen from './screens/MyReportsScreen';
import SettingsScreen from './screens/SettingsScreen';
import ReportDetailScreen from './screens/ReportDetailScreen';
import IncidentScreen from './screens/IncidentScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import * as Notifications from 'expo-notifications';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const linking = {
  prefixes: ['mzansisays://'],
  config: {
    screens: {
      Tabs: 'home',
      Incident: 'incident/:incidentId',
      ReportDetail: 'report/:reportId',
    },
  },
};

function TabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        tabBarIcon: ({ size }) => {
          const icons: Record<string, string> = {
            Map: '🗺️',
            Report: '📣',
            'My Reports': '📋',
            Settings: '⚙️',
          };
          return <Text allowFontScaling={false} style={{ fontSize: size - 4 }}>{icons[route.name]}</Text>;
        },
      })}
    >
      <Tab.Screen name="Map" component={HomeScreen} />
      <Tab.Screen name="Report" component={ReportScreen} />
      <Tab.Screen name="My Reports" component={MyReportsScreen} />
      <Tab.Screen name="Settings" component={SettingsScreen} />
    </Tab.Navigator>
  );
}

export default function App() {
  const [userId, setUserId] = useState<string | null>(null);
  const [onboardingComplete, setOnboardingComplete] = useState<boolean | null>(null);
  const navigationRef = useRef<any>(null);
  const userIdRef = useRef<string | null>(null);
  const pendingNavRef = useRef<{ screen: string; params: any } | null>(null);

  useEffect(() => {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });

    const responseSub = Notifications.addNotificationResponseReceivedListener(response => {
      const data = response.notification.request.content.data as any;
      if (data?.incidentId) {
        if (navigationRef.current) {
          navigationRef.current.navigate('Incident', { incidentId: data.incidentId });
        } else {
          pendingNavRef.current = { screen: 'Incident', params: { incidentId: data.incidentId } };
        }
      }
    });

    return () => responseSub.remove();
  }, []);

  // Update location whenever app comes to foreground
  useEffect(() => {
    const sub = AppState.addEventListener('change', async (nextState) => {
      if (nextState === 'active' && userIdRef.current) {
        try {
          const loc = await Location.getLastKnownPositionAsync({});
          if (loc) {
            await supabase.from('users').update({
              last_location: `SRID=4326;POINT(${loc.coords.longitude} ${loc.coords.latitude})`,
            }).eq('id', userIdRef.current);
          }
        } catch (e) {
          // Silent fail — not critical
        }
      }
    });

    return () => sub.remove();
  }, []);

  useEffect(() => {
    async function registerPushToken() {
      try {
        const { status } = await Notifications.requestPermissionsAsync();
        console.log('Push permission status:', status);
        if (status !== 'granted') return null;
        const token = await Notifications.getExpoPushTokenAsync({
          projectId: 'a3187a21-9550-4072-9fb1-03a7a9b559c7',
        });
        console.log('Push token:', token.data);
        return token.data;
      } catch (e) {
        console.error('Push token error:', e);
        return null;
      }
    }

    async function checkOnboarding() {
      const complete = await AsyncStorage.getItem('onboarding_complete');
      setOnboardingComplete(complete === 'true');
    }

    async function initUser() {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        console.log('Session:', session?.user?.id ?? 'none');

        if (session?.user) {
          setUserId(session.user.id);
          userIdRef.current = session.user.id;
          const pushToken = await registerPushToken();
          console.log('Updating existing user with token:', pushToken);
          const { status } = await Location.requestForegroundPermissionsAsync();
          const loc = status === 'granted'
            ? await Location.getCurrentPositionAsync({}).catch(() => null)
            : null;
          const { error } = await supabase.from('users').update({
            ...(pushToken && { push_token: pushToken }),
            ...(loc && { last_location: `SRID=4326;POINT(${loc.coords.longitude} ${loc.coords.latitude})` }),
          }).eq('id', session.user.id);
          console.log('Update error:', error?.message ?? 'none');
        } else {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) {
            console.error('Auth error:', error.message);
          } else {
            console.log('New anonymous user:', data.user?.id);
            setUserId(data.user?.id ?? null);
            userIdRef.current = data.user?.id ?? null;
            const pushToken = await registerPushToken();
            console.log('New user push token:', pushToken);
            const { status } = await Location.requestForegroundPermissionsAsync();
            const loc = status === 'granted'
              ? await Location.getCurrentPositionAsync({}).catch(() => null)
              : null;
            const { error: upsertError } = await supabase.from('users').upsert({
              id: data.user?.id,
              ...(pushToken && { push_token: pushToken }),
              ...(loc && { last_location: `SRID=4326;POINT(${loc.coords.longitude} ${loc.coords.latitude})` }),
            });
            console.log('Upsert error:', upsertError?.message ?? 'none');
          }
        }
      } catch (e) {
        console.error('initUser error:', e);
      }
    }

    const start = Date.now();
    Promise.all([checkOnboarding(), initUser()]).finally(() => {
      const elapsed = Date.now() - start;
      const remaining = Math.max(0, 2000 - elapsed);
      setTimeout(() => SplashScreen.hideAsync(), remaining);
    });
  }, []);

  async function handleOnboardingComplete() {
    await AsyncStorage.setItem('onboarding_complete', 'true');
    setOnboardingComplete(true);
    const { status } = await Notifications.requestPermissionsAsync();
    if (status === 'granted') {
      try {
        const token = await Notifications.getExpoPushTokenAsync({
          projectId: 'a3187a21-9550-4072-9fb1-03a7a9b559c7',
        });
        if (token?.data && userId) {
          await supabase.from('users').update({
            push_token: token.data,
          }).eq('id', userId);
          console.log('Push token saved after onboarding:', token.data);
        }
      } catch (e) {
        console.error('Push token error after onboarding:', e);
      }
    }
  }

  if (onboardingComplete === null || !userId) return null;

  if (!onboardingComplete) {
    return <OnboardingScreen onComplete={handleOnboardingComplete} />;
  }

  return (
    <NavigationContainer
      ref={navigationRef}
      linking={linking}
      onReady={async () => {
        // Fast path: listener already stored a pending nav (listener fired before nav mounted)
        if (pendingNavRef.current) {
          navigationRef.current?.navigate(
            pendingNavRef.current.screen,
            pendingNavRef.current.params,
          );
          pendingNavRef.current = null;
          return;
        }
        // Cold-start fallback: nav is now ready, check if app was opened from a notification tap
        const response = await Notifications.getLastNotificationResponseAsync();
        if (response) {
          const data = response.notification.request.content.data as any;
          if (data?.incidentId) {
            navigationRef.current?.navigate('Incident', { incidentId: data.incidentId });
          }
        }
      }}
    >
      <Stack.Navigator>
        <Stack.Screen name="Tabs" component={TabNavigator} options={{ headerShown: false }} />
        <Stack.Screen name="ReportDetail" component={ReportDetailScreen} options={{ title: 'Report' }} />
        <Stack.Screen name="Incident" component={IncidentScreen} options={{ title: 'Active Incident' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}