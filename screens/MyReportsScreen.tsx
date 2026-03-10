import { useEffect, useState, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

type MyReport = {
  id: string;
  category: string;
  subcategory: string;
  status: string;
  confirmation_count: number;
  created_at: string;
};

const STATUS_COLOURS: Record<string, string> = {
  open: '#FF9500',
  confirmed: '#007AFF',
  resolved: '#34C759',
};

export default function MyReportsScreen() {
  const navigation = useNavigation<any>();
  const [reports, setReports] = useState<MyReport[]>([]);
  const [loading, setLoading] = useState(true);

  useFocusEffect(
    useCallback(() => {
      fetchMyReports();
    }, [])
  );

  async function fetchMyReports() {
    const { data: { session } } = await supabase.auth.getSession();

    const { data, error } = await supabase
      .from('reports')
      .select('id, category, subcategory, status, confirmation_count, created_at')
      .eq('user_id', session?.user.id)
      .order('created_at', { ascending: false });

    if (error) console.error(error.message);
    else setReports(data ?? []);
    setLoading(false);
  }

  function timeAgo(dateString: string) {
    const diff = Date.now() - new Date(dateString).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  }

  if (loading) {
    return (
      <View style={styles.loading}>
        <Text allowFontScaling={false}>Loading...</Text>
      </View>
    );
  }

  if (reports.length === 0) {
    return (
      <View style={styles.empty}>
        <Text allowFontScaling={false} style={styles.emptyTitle}>No reports yet</Text>
        <Text allowFontScaling={false} style={styles.emptySubtitle}>Your submitted reports will appear here</Text>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.container}
      data={reports}
      keyExtractor={item => item.id}
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.row}
          onPress={() => navigation.navigate('ReportDetail', { reportId: item.id })}
        >
          <View style={styles.rowLeft}>
            <Text allowFontScaling={false} style={styles.category}>{item.category.toUpperCase()}</Text>
            <Text allowFontScaling={false} style={styles.subcategory}>{item.subcategory}</Text>
            <Text allowFontScaling={false} style={styles.meta}>{timeAgo(item.created_at)} · {item.confirmation_count} confirmations</Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOURS[item.status] }]}>
            <Text allowFontScaling={false} style={styles.statusText}>{item.status}</Text>
          </View>
        </TouchableOpacity>
      )}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
    />
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: '#333' },
  emptySubtitle: { fontSize: 14, color: '#888', marginTop: 8 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
  },
  rowLeft: { flex: 1 },
  category: { fontSize: 11, fontWeight: '700', color: '#007AFF', letterSpacing: 1 },
  subcategory: { fontSize: 16, fontWeight: '600', marginTop: 2 },
  meta: { fontSize: 13, color: '#888', marginTop: 4 },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginLeft: 12,
  },
  statusText: { color: 'white', fontSize: 12, fontWeight: '700' },
  separator: { height: 1, backgroundColor: '#F0F0F0', marginLeft: 16 },
});