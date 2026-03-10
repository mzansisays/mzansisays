import { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';

type Props = {
  onComplete: () => void;
};

export default function OnboardingScreen({ onComplete }: Props) {
  const [step, setStep] = useState<'welcome' | 'location' | 'notifications'>('welcome');
  const [locationGranted, setLocationGranted] = useState(false);

  async function handleLocationRequest() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    setLocationGranted(status === 'granted');
    setStep('notifications');
  }

  async function handleNotificationRequest() {
    await Notifications.requestPermissionsAsync();
    onComplete();
  }

  if (step === 'welcome') {
    return (
      <View style={styles.container}>
        <Text allowFontScaling={false} style={styles.emoji}>🇿🇦</Text>
        <Text allowFontScaling={false} style={styles.title}>MzansiSays</Text>
        <Text allowFontScaling={false} style={styles.subtitle}>
          Track municipal failures in your area. Report water outages, potholes, power issues and more — and see what your neighbours are reporting in real time.
        </Text>
        <Text allowFontScaling={false} style={styles.pitch}>
          When enough people report the same problem, it becomes an incident. That's when municipalities can't ignore it.
        </Text>
        <TouchableOpacity style={styles.button} onPress={() => setStep('location')}>
          <Text allowFontScaling={false} style={styles.buttonText}>Get Started</Text>
        </TouchableOpacity>
      </View>
    );
  }

  if (step === 'location') {
    return (
      <View style={styles.container}>
        <Text allowFontScaling={false} style={styles.emoji}>📍</Text>
        <Text allowFontScaling={false} style={styles.title}>Your location</Text>
        <Text allowFontScaling={false} style={styles.subtitle}>
          MzansiSays needs your location to show reports near you and place your reports correctly on the map.
        </Text>
        <Text allowFontScaling={false} style={styles.fine}>
          Your precise location is never stored or shared. It's only used to show you relevant reports.
        </Text>
        <TouchableOpacity style={styles.button} onPress={handleLocationRequest}>
          <Text allowFontScaling={false} style={styles.buttonText}>Allow Location Access</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.skipButton} onPress={() => setStep('notifications')}>
          <Text allowFontScaling={false} style={styles.skipText}>Not now</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Text allowFontScaling={false} style={styles.emoji}>🔔</Text>
      <Text allowFontScaling={false} style={styles.title}>Stay in the loop</Text>
      <Text allowFontScaling={false} style={styles.subtitle}>
        Get notified when a confirmed incident is declared near you — water outages, power failures, road issues and more.
      </Text>
      <Text allowFontScaling={false} style={styles.fine}>
        You control exactly what you're notified about in Settings. No spam.
      </Text>
      <TouchableOpacity style={styles.button} onPress={handleNotificationRequest}>
        <Text allowFontScaling={false} style={styles.buttonText}>Allow Notifications</Text>
      </TouchableOpacity>
      <TouchableOpacity style={styles.skipButton} onPress={onComplete}>
        <Text allowFontScaling={false} style={styles.skipText}>Not now</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'white',
    padding: 32,
    justifyContent: 'center',
  },
  emoji: { fontSize: 64, marginBottom: 24 },
  title: { fontSize: 32, fontWeight: '800', marginBottom: 16 },
  subtitle: { fontSize: 18, color: '#333', lineHeight: 26, marginBottom: 16 },
  pitch: { fontSize: 15, color: '#666', lineHeight: 22, marginBottom: 40 },
  fine: { fontSize: 13, color: '#999', lineHeight: 20, marginBottom: 40 },
  button: {
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  skipButton: { alignItems: 'center', padding: 12 },
  skipText: { color: '#999', fontSize: 15 },
});