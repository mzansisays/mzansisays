import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ScrollView } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import * as Location from 'expo-location';

type Report = {
  id: string;
  category: string;
  subcategory: string;
  confirmation_count: number;
  status: string;
  created_at: string;
  ward_id: number;
};

export default function ReportDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { reportId } = route.params;

  const [report, setReport] = useState<Report | null>(null);
  const [alreadyConfirmed, setAlreadyConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetchReport();
    checkConfirmed();
  }, []);

  async function fetchReport() {
    const { data, error } = await supabase
      .from('reports')
      .select('*')
      .eq('id', reportId)
      .single();

    if (error) console.error(error.message);
    else setReport(data);
  }

  async function checkConfirmed() {
    const { data: { session } } = await supabase.auth.getSession();
    const { data } = await supabase
      .from('confirmations')
      .select('id')
      .eq('report_id', reportId)
      .eq('user_id', session?.user.id)
      .single();

    if (data) setAlreadyConfirmed(true);
  }

  async function handleMeToo() {
    setSubmitting(true);
    const { data: { session } } = await supabase.auth.getSession();

    let locationString = null;
    try {
      let loc = await Location.getLastKnownPositionAsync({});
      if (!loc) {
        loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      }
      if (loc) {
        locationString = `SRID=4326;POINT(${loc.coords.longitude} ${loc.coords.latitude})`;
      }
    } catch (e) {
      console.warn('Could not get location for confirmation');
    }

    const { error } = await supabase.from('confirmations').insert({
      report_id: reportId,
      user_id: session?.user.id,
      ...(locationString && { location: locationString }),
    });

    if (error) {
      if (error.code === '23505') {
        setAlreadyConfirmed(true);
      } else {
        Alert.alert('Error', error.message);
      }
    } else {
      setAlreadyConfirmed(true);
      fetchReport();
    }
    setSubmitting(false);
  }

  async function handleMarkResolved() {
    Alert.alert(
      'Mark as resolved',
      'Was this officially fixed by the municipality?',
      [
        {
          text: 'Yes — officially fixed',
          onPress: () => resolveReport('official'),
        },
        {
          text: 'No — just seems resolved',
          onPress: () => resolveReport('crowd'),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  }

  async function resolveReport(resolutionType: string) {
    const { error } = await supabase
      .from('reports')
      .update({ status: 'resolved', resolution_type: resolutionType, resolved_at: new Date().toISOString() })
      .eq('id', reportId);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      Alert.alert('Thanks', 'Report marked as resolved.', [
        { text: 'OK', onPress: () => navigation.goBack() }
      ]);
    }
  }

  function timeAgo(dateString: string) {
    const diff = Date.now() - new Date(dateString).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  if (!report) {
    return (
      <View style={styles.loading}>
        <Text allowFontScaling={false}>Loading...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text allowFontScaling={false} style={styles.category}>{report.category.toUpperCase()}</Text>
      <Text allowFontScaling={false} style={styles.subcategory}>{report.subcategory}</Text>
      <Text allowFontScaling={false} style={styles.meta}>{timeAgo(report.created_at)}</Text>

      <View style={styles.confirmBox}>
        <Text allowFontScaling={false} style={styles.confirmCount}>{report.confirmation_count}</Text>
        <Text allowFontScaling={false} style={styles.confirmLabel}>people have confirmed this</Text>
      </View>

      <TouchableOpacity
        style={[styles.metooButton, alreadyConfirmed && styles.metooButtonDone]}
        onPress={handleMeToo}
        disabled={alreadyConfirmed || submitting}
      >
        <Text allowFontScaling={false} style={styles.metooButtonText}>
          {alreadyConfirmed ? '✓ You confirmed this' : 'Me Too'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.resolvedButton} onPress={handleMarkResolved}>
        <Text allowFontScaling={false} style={styles.resolvedButtonText}>Mark as Resolved</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 24 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  category: { fontSize: 13, fontWeight: '700', color: '#007AFF', letterSpacing: 1 },
  subcategory: { fontSize: 28, fontWeight: '700', marginTop: 4 },
  meta: { fontSize: 14, color: '#888', marginTop: 8 },
  confirmBox: { alignItems: 'center', paddingVertical: 32 },
  confirmCount: { fontSize: 64, fontWeight: '800', color: '#007AFF' },
  confirmLabel: { fontSize: 16, color: '#666', marginTop: 4 },
  metooButton: {
    backgroundColor: '#007AFF',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  metooButtonDone: { backgroundColor: '#34C759' },
  metooButtonText: { color: 'white', fontSize: 18, fontWeight: '700' },
  resolvedButton: {
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#DDD',
  },
  resolvedButtonText: { color: '#333', fontSize: 16, fontWeight: '600' },
});