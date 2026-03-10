import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import * as Location from 'expo-location';
import { supabase } from '../lib/supabase';

const CATEGORY_EMOJI: Record<string, string> = {
  water: '💧',
  sewage: '💩',
  roads: '🚧',
  power: '⚡',
  refuse: '🗑️',
  other: '⚠️',
};

type Ward = {
  id: number;
  ward_name: string;
  municipality: string;
  province: string;
  ward_code: string;
};

type HistoryItem = {
  id: string;
  type: 'report' | 'incident';
  category: string;
  subcategory: string | null;
  status: string;
  confirmation_count: number;
  created_at: string;
  resolved_at: string | null;
};

type WardStats = {
  totalReports: number;
  totalIncidents: number;
  resolvedIncidents: number;
  avgResolutionHours: number | null;
};

function calculateGrade(stats: WardStats): { grade: string; color: string; description: string } {
  if (stats.totalIncidents === 0) {
    return { grade: 'A', color: '#34C759', description: 'No incidents reported' };
  }

  const resolutionRate = stats.totalIncidents > 0
    ? stats.resolvedIncidents / stats.totalIncidents
    : 0;

  const avgHours = stats.avgResolutionHours ?? 999;

  let score = 0;

  score += resolutionRate * 50;

  if (avgHours <= 4) score += 50;
  else if (avgHours <= 12) score += 40;
  else if (avgHours <= 24) score += 30;
  else if (avgHours <= 48) score += 20;
  else if (avgHours <= 72) score += 10;
  else score += 0;

  if (stats.totalIncidents > 20) score -= 10;
  if (stats.totalIncidents > 50) score -= 10;

  score = Math.max(0, Math.min(100, score));

  if (score >= 80) return { grade: 'A', color: '#34C759', description: 'Good service delivery' };
  if (score >= 60) return { grade: 'B', color: '#30D158', description: 'Mostly responsive' };
  if (score >= 40) return { grade: 'C', color: '#FF9500', description: 'Needs improvement' };
  if (score >= 20) return { grade: 'D', color: '#FF6B00', description: 'Poor service delivery' };
  return { grade: 'F', color: '#FF3B30', description: 'Failing residents' };
}

function timeAgo(dateString: string) {
  const diff = Date.now() - new Date(dateString).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

function resolutionTime(created: string, resolved: string) {
  const diff = new Date(resolved).getTime() - new Date(created).getTime();
  const hours = Math.floor(diff / 3600000);
  if (hours < 1) return '<1h';
  if (hours < 24) return `${hours}h`;
  return `${Math.floor(hours / 24)}d`;
}

export default function WardScreen() {
  const [ward, setWard] = useState<Ward | null>(null);
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [stats, setStats] = useState<WardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadWardData();
  }, []);

  async function loadWardData() {
    setLoading(true);
    setError(null);

    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError('Location access needed to show your ward.');
        setLoading(false);
        return;
      }

      let loc = await Location.getLastKnownPositionAsync({});
      if (!loc) {
        loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low });
      }

      const { data: wardData, error: wardError } = await supabase.rpc('get_ward_for_location', {
        lat: loc.coords.latitude,
        lng: loc.coords.longitude,
      });

      if (wardError || !wardData || wardData.length === 0) {
        setError('Could not determine your ward. Make sure you are in South Africa.');
        setLoading(false);
        return;
      }

      const w = wardData[0] as Ward;
      setWard(w);

      const { data: historyData, error: historyError } = await supabase.rpc('get_ward_history', {
        p_ward_id: w.id,
        days_back: 30,
      });

      if (historyError) {
        setError('Could not load ward history.');
        setLoading(false);
        return;
      }

      const items = (historyData ?? []) as HistoryItem[];
      setHistory(items);

      const incidents = items.filter(i => i.type === 'incident');
      const resolved = incidents.filter(i => i.status === 'resolved' && i.resolved_at);

      let avgResolutionHours: number | null = null;
      if (resolved.length > 0) {
        const totalHours = resolved.reduce((sum, i) => {
          const diff = new Date(i.resolved_at!).getTime() - new Date(i.created_at).getTime();
          return sum + diff / 3600000;
        }, 0);
        avgResolutionHours = totalHours / resolved.length;
      }

      setStats({
        totalReports: items.filter(i => i.type === 'report').length,
        totalIncidents: incidents.length,
        resolvedIncidents: resolved.length,
        avgResolutionHours,
      });

    } catch (e) {
      setError('Something went wrong loading your ward data.');
    }

    setLoading(false);
  }

  if (loading) {
    return (
      <View style={styles.centre}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text allowFontScaling={false} style={styles.loadingText}>Finding your ward...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.centre}>
        <Text allowFontScaling={false} style={styles.errorText}>{error}</Text>
      </View>
    );
  }

  if (!ward || !stats) return null;

  const { grade, color, description } = calculateGrade(stats);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

      <View style={styles.wardHeader}>
        <Text allowFontScaling={false} style={styles.wardName}>{ward.ward_name}</Text>
        <Text allowFontScaling={false} style={styles.municipality}>{ward.municipality}</Text>
        <Text allowFontScaling={false} style={styles.province}>{ward.province}</Text>
      </View>

      <View style={[styles.gradeBox, { borderColor: color }]}>
        <Text allowFontScaling={false} style={[styles.grade, { color }]}>{grade}</Text>
        <Text allowFontScaling={false} style={styles.gradeDescription}>{description}</Text>
        <Text allowFontScaling={false} style={styles.gradePeriod}>Based on last 30 days</Text>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text allowFontScaling={false} style={styles.statNumber}>{stats.totalReports}</Text>
          <Text allowFontScaling={false} style={styles.statLabel}>Reports</Text>
        </View>
        <View style={styles.statBox}>
          <Text allowFontScaling={false} style={styles.statNumber}>{stats.totalIncidents}</Text>
          <Text allowFontScaling={false} style={styles.statLabel}>Incidents</Text>
        </View>
        <View style={styles.statBox}>
          <Text allowFontScaling={false} style={styles.statNumber}>
            {stats.totalIncidents > 0
              ? `${Math.round((stats.resolvedIncidents / stats.totalIncidents) * 100)}%`
              : '—'}
          </Text>
          <Text allowFontScaling={false} style={styles.statLabel}>Resolved</Text>
        </View>
        <View style={styles.statBox}>
          <Text allowFontScaling={false} style={styles.statNumber}>
            {stats.avgResolutionHours != null
              ? stats.avgResolutionHours < 24
                ? `${Math.round(stats.avgResolutionHours)}h`
                : `${Math.round(stats.avgResolutionHours / 24)}d`
              : '—'}
          </Text>
          <Text allowFontScaling={false} style={styles.statLabel}>Avg Fix</Text>
        </View>
      </View>

      <Text allowFontScaling={false} style={styles.sectionLabel}>LAST 30 DAYS</Text>

      {history.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text allowFontScaling={false} style={styles.emptyText}>No reports or incidents in your ward this month.</Text>
        </View>
      ) : (
        history.map(item => (
          <View key={item.id} style={styles.historyItem}>
            <View style={styles.historyLeft}>
              <Text allowFontScaling={false} style={styles.historyEmoji}>
                {CATEGORY_EMOJI[item.category] ?? '⚠️'}
              </Text>
            </View>
            <View style={styles.historyMiddle}>
              <View style={styles.historyTitleRow}>
                <Text allowFontScaling={false} style={styles.historyCategory}>
                  {item.category.charAt(0).toUpperCase() + item.category.slice(1)}
                </Text>
                {item.type === 'incident' && (
                  <View style={styles.incidentBadge}>
                    <Text allowFontScaling={false} style={styles.incidentBadgeText}>INCIDENT</Text>
                  </View>
                )}
              </View>
              {item.subcategory && (
                <Text allowFontScaling={false} style={styles.historySubcategory}>{item.subcategory}</Text>
              )}
              <Text allowFontScaling={false} style={styles.historyMeta}>
                {item.confirmation_count} {item.confirmation_count === 1 ? 'person' : 'people'} · {timeAgo(item.created_at)}
              </Text>
            </View>
            <View style={styles.historyRight}>
              {item.status === 'resolved' ? (
                <View>
                  <Text allowFontScaling={false} style={styles.resolvedText}>✓ Fixed</Text>
                  {item.resolved_at && (
                    <Text allowFontScaling={false} style={styles.resolutionTime}>
                      in {resolutionTime(item.created_at, item.resolved_at)}
                    </Text>
                  )}
                </View>
              ) : (
                <Text allowFontScaling={false} style={styles.activeText}>Active</Text>
              )}
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 24, paddingBottom: 48 },
  centre: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  loadingText: { marginTop: 12, color: '#888', fontSize: 14 },
  errorText: { color: '#666', textAlign: 'center', fontSize: 15, lineHeight: 22 },
  wardHeader: { marginBottom: 24 },
  wardName: { fontSize: 28, fontWeight: '800', color: '#111' },
  municipality: { fontSize: 16, color: '#555', marginTop: 2 },
  province: { fontSize: 13, color: '#999', marginTop: 2 },
  gradeBox: {
    alignItems: 'center',
    borderWidth: 3,
    borderRadius: 16,
    paddingVertical: 24,
    paddingHorizontal: 16,
    marginBottom: 24,
  },
  grade: { fontSize: 72, fontWeight: '900', lineHeight: 80 },
  gradeDescription: { fontSize: 16, fontWeight: '600', color: '#333', marginTop: 4 },
  gradePeriod: { fontSize: 12, color: '#999', marginTop: 4 },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 32,
    gap: 8,
  },
  statBox: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    paddingVertical: 12,
  },
  statNumber: { fontSize: 20, fontWeight: '800', color: '#111' },
  statLabel: { fontSize: 11, color: '#888', marginTop: 2 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#888', letterSpacing: 1, marginBottom: 12 },
  emptyBox: {
    backgroundColor: '#F5F5F5',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: { color: '#888', fontSize: 14, textAlign: 'center' },
  historyItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
    gap: 12,
  },
  historyLeft: { paddingTop: 2 },
  historyEmoji: { fontSize: 24 },
  historyMiddle: { flex: 1 },
  historyTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyCategory: { fontSize: 15, fontWeight: '700', color: '#111' },
  incidentBadge: {
    backgroundColor: '#FF3B30',
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  incidentBadgeText: { color: 'white', fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  historySubcategory: { fontSize: 13, color: '#555', marginTop: 2 },
  historyMeta: { fontSize: 12, color: '#999', marginTop: 4 },
  historyRight: { alignItems: 'flex-end', paddingTop: 2 },
  resolvedText: { fontSize: 13, fontWeight: '700', color: '#34C759' },
  resolutionTime: { fontSize: 11, color: '#999', marginTop: 2 },
  activeText: { fontSize: 13, fontWeight: '700', color: '#FF3B30' },
});