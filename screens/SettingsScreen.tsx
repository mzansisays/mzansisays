import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Linking } from 'react-native';
import { supabase } from '../lib/supabase';

const RADIUS_OPTIONS = [1, 3, 5, 10, 20];
const CATEGORIES = ['water', 'sewage', 'roads', 'power', 'other'];

export default function SettingsScreen() {
  const [radiusKm, setRadiusKm] = useState(3);
  const [preferences, setPreferences] = useState<Record<string, boolean>>({
    water: true,
    sewage: true,
    roads: true,
    power: true,
    other: true,
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    loadSettings();
  }, []);

  async function loadSettings() {
    const { data: { session } } = await supabase.auth.getSession();
    const { data } = await supabase
      .from('users')
      .select('notification_radius_km, notification_preferences')
      .eq('id', session?.user.id)
      .single();

    if (data) {
      setRadiusKm(data.notification_radius_km);
      setPreferences(data.notification_preferences);
    }
  }

  async function saveSettings() {
    setSaving(true);
    const { data: { session } } = await supabase.auth.getSession();

    await supabase
      .from('users')
      .update({
        notification_radius_km: radiusKm,
        notification_preferences: preferences,
      })
      .eq('id', session?.user.id);

    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  function toggleCategory(category: string) {
    setPreferences(prev => ({ ...prev, [category]: !prev[category] }));
  }

  function sendFeedback() {
    Linking.openURL('mailto:feedback@mzansisays.co.za?subject=MzansiSays Feedback');
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text allowFontScaling={false} style={styles.sectionLabel}>YOUR LOCAL AREA</Text>
      <Text allowFontScaling={false} style={styles.sectionDescription}>
        Controls your map view and all alerts — what pins are emphasised, what incidents notify you, and what new reports trigger a heads-up.
      </Text>

      <View style={styles.radiusRow}>
        {RADIUS_OPTIONS.map(km => (
          <TouchableOpacity
            key={km}
            style={[styles.radiusChip, radiusKm === km && styles.radiusChipSelected]}
            onPress={() => setRadiusKm(km)}
          >
            <Text allowFontScaling={false} style={[styles.radiusChipText, radiusKm === km && styles.radiusChipTextSelected]}>
              {km}km
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text allowFontScaling={false} style={styles.sectionLabel}>ALERT TYPES</Text>
      <Text allowFontScaling={false} style={styles.sectionDescription}>
        Only notify me about these failure types.
      </Text>

      {CATEGORIES.map(category => (
        <TouchableOpacity
          key={category}
          style={styles.toggleRow}
          onPress={() => toggleCategory(category)}
        >
          <Text allowFontScaling={false} style={styles.toggleLabel}>
            {category.charAt(0).toUpperCase() + category.slice(1)}
          </Text>
          <View style={[styles.toggle, preferences[category] && styles.toggleOn]}>
            <Text allowFontScaling={false} style={styles.toggleText}>
              {preferences[category] ? 'ON' : 'OFF'}
            </Text>
          </View>
        </TouchableOpacity>
      ))}

      <TouchableOpacity
        style={[styles.saveButton, saving && styles.saveButtonDisabled]}
        onPress={saveSettings}
        disabled={saving}
      >
        <Text allowFontScaling={false} style={styles.saveButtonText}>
          {saving ? 'Saving...' : saved ? '✓ Saved' : 'Save Settings'}
        </Text>
      </TouchableOpacity>

      <Text allowFontScaling={false} style={styles.sectionLabel}>FEEDBACK</Text>
      <Text allowFontScaling={false} style={styles.sectionDescription}>
        Found a bug or have a suggestion? We'd love to hear from you.
      </Text>

      <TouchableOpacity style={styles.feedbackButton} onPress={sendFeedback}>
        <Text allowFontScaling={false} style={styles.feedbackButtonText}>Send Feedback</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 24, paddingBottom: 48 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#888', letterSpacing: 1, marginTop: 24, marginBottom: 6 },
  sectionDescription: { fontSize: 14, color: '#555', marginBottom: 16, lineHeight: 20 },
  radiusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
  radiusChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#DDD',
  },
  radiusChipSelected: { borderColor: '#007AFF', backgroundColor: '#007AFF' },
  radiusChipText: { fontSize: 14, color: '#333' },
  radiusChipTextSelected: { color: 'white', fontWeight: '600' },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  toggleLabel: { fontSize: 16, color: '#333' },
  toggle: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: '#DDD',
    minWidth: 48,
    alignItems: 'center',
  },
  toggleOn: { backgroundColor: '#007AFF' },
  toggleText: { color: 'white', fontSize: 12, fontWeight: '700' },
  saveButton: {
    marginTop: 32,
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveButtonDisabled: { backgroundColor: '#AAD4FF' },
  saveButtonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  feedbackButton: {
    marginTop: 8,
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#007AFF',
  },
  feedbackButtonText: { color: '#007AFF', fontSize: 16, fontWeight: '700' },
});