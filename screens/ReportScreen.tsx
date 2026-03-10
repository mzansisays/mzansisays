import { useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import * as Location from 'expo-location';

const CATEGORIES = {
  water: {
    label: '💧 Water',
    subcategories: [
      'No water',
      'Burst pipe',
      'Low pressure',
      'Discoloured water',
      'Water leak (street)',
      'Broken water meter',
      'Contaminated water',
    ],
  },
  sewage: {
    label: '💩 Sewage',
    subcategories: [
      'Manhole overflow',
      'Sewage in street',
      'Sewage smell',
      'Blocked drain',
      'Sewage in river/stream',
    ],
  },
  roads: {
    label: '🚧 Roads',
    subcategories: [
      'Pothole',
      'Sinkhole',
      'Flooding',
      'Missing manhole cover',
      'Traffic light out',
      'Traffic light damaged',
      'Missing road sign',
      'Damaged road sign',
      'Damaged pavement',
      'Illegal dumping on road',
    ],
  },
  power: {
    label: '⚡ Power',
    subcategories: [
      'Outage (not load shedding)',
      'Broken street light',
      'Downed power line',
      'Sparking cable',
      'Broken electricity meter box',
      'Vandalism of electrical infrastructure',
    ],
  },
  refuse: {
    label: '🗑️ Refuse',
    subcategories: [
      'Missed collection',
      'Overflowing bins',
      'Illegal dumping site',
      'No bins provided',
    ],
  },
  other: {
    label: '⚠️ Other',
    subcategories: [
      'Abandoned vehicle',
      'Overgrown vegetation (public land)',
      'Damaged park/public space',
      'Unsafe building (municipal property)',
      'Other',
    ],
  },
};

export default function ReportScreen() {
  const navigation = useNavigation<any>();
  const [category, setCategory] = useState<string | null>(null);
  const [subcategory, setSubcategory] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    if (!category || !subcategory) {
      Alert.alert('Missing info', 'Please select a category and subcategory.');
      return;
    }

    setSubmitting(true);

    try {
      let loc = await Location.getLastKnownPositionAsync({});
      if (!loc) {
        loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      }
      const { data: { session } } = await supabase.auth.getSession();

      const { data, error } = await supabase
        .from('reports')
        .insert({
          user_id: session?.user.id,
          category,
          subcategory,
          location: `SRID=4326;POINT(${loc.coords.longitude} ${loc.coords.latitude})`,
        })
        .select('id, incident_id')
        .single();

      if (error) {
        Alert.alert('Error', error.message);
        return;
      }

      // Small delay to allow trigger to complete
      await new Promise(resolve => setTimeout(resolve, 400));

      // Re-fetch the report to check if trigger assigned an incident_id
      const { data: updatedReport } = await supabase
        .from('reports')
        .select('incident_id')
        .eq('id', data.id)
        .single();

      if (updatedReport?.incident_id) {
        Alert.alert(
          '🚨 Active Incident',
          'Your report has been added to an active incident in your area. Others are reporting the same problem.',
          [{ text: 'View Incident', onPress: () => navigation.navigate('Incident', { incidentId: updatedReport.incident_id }) },
           { text: 'Back to Map', onPress: () => navigation.navigate('Map') }]
        );
      } else {
        Alert.alert(
          '✅ Report Submitted',
          'Your report has been logged. If others nearby report the same issue, an incident will be declared.',
          [{ text: 'OK', onPress: () => navigation.navigate('Map') }]
        );
      }
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text allowFontScaling={false} style={styles.heading}>What's the problem?</Text>

      <Text allowFontScaling={false} style={styles.label}>Category</Text>
      <View style={styles.row}>
        {Object.entries(CATEGORIES).map(([key, val]) => (
          <TouchableOpacity
            key={key}
            style={[styles.chip, category === key && styles.chipSelected]}
            onPress={() => { setCategory(key); setSubcategory(null); }}
          >
            <Text allowFontScaling={false} style={[styles.chipText, category === key && styles.chipTextSelected]}>
              {val.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {category && (
        <>
          <Text allowFontScaling={false} style={styles.label}>Subcategory</Text>
          <View style={styles.row}>
            {CATEGORIES[category as keyof typeof CATEGORIES].subcategories.map(sub => (
              <TouchableOpacity
                key={sub}
                style={[styles.chip, subcategory === sub && styles.chipSelected]}
                onPress={() => setSubcategory(sub)}
              >
                <Text allowFontScaling={false} style={[styles.chipText, subcategory === sub && styles.chipTextSelected]}>
                  {sub}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      <TouchableOpacity
        style={[styles.submitButton, submitting && styles.submitButtonDisabled]}
        onPress={handleSubmit}
        disabled={submitting}
      >
        <Text allowFontScaling={false} style={styles.submitButtonText}>
          {submitting ? 'Submitting...' : 'Submit Report'}
        </Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 24 },
  heading: { fontSize: 24, fontWeight: '700', marginBottom: 24 },
  label: { fontSize: 14, fontWeight: '600', color: '#666', marginBottom: 8, marginTop: 16 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#DDD',
    backgroundColor: 'white',
  },
  chipSelected: { borderColor: '#007AFF', backgroundColor: '#007AFF' },
  chipText: { fontSize: 14, color: '#333' },
  chipTextSelected: { color: 'white', fontWeight: '600' },
  submitButton: {
    marginTop: 40,
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
  },
  submitButtonDisabled: { backgroundColor: '#AAD4FF' },
  submitButtonText: { color: 'white', fontSize: 16, fontWeight: '700' },
});