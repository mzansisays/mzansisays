import { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Share } from 'react-native';
import { useRoute, useNavigation } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

const CATEGORY_EMOJI: Record<string, string> = {
  water: '💧',
  sewage: '💩',
  roads: '🚧',
  power: '⚡',
  refuse: '🗑️',
  other: '⚠️',
};

const RESOLUTION_THRESHOLD = 3;

type Incident = {
  id: string;
  category: string;
  subcategory: string;
  confirmation_count: number;
  resolution_votes: number;
  status: string;
  created_at: string;
  municipality_notified_at: string | null;
  ward: {
    ward_name: string;
    municipality: string;
  };
};

export default function IncidentScreen() {
  const route = useRoute<any>();
  const navigation = useNavigation();
  const { incidentId } = route.params;
  const [incident, setIncident] = useState<Incident | null>(null);
  const [hasVotedResolved, setHasVotedResolved] = useState(false);
  const [voting, setVoting] = useState(false);

  useEffect(() => {
    fetchIncident();
    checkExistingVote();

    const subscription = supabase
      .channel('incident-' + incidentId)
      .on('postgres_changes', {
        event: 'UPDATE',
        schema: 'public',
        table: 'incidents',
        filter: `id=eq.${incidentId}`,
      }, payload => {
        setIncident(prev => prev ? { ...prev, ...payload.new } : prev);
      })
      .subscribe();

    return () => { supabase.removeChannel(subscription); };
  }, []);

  async function fetchIncident() {
    const { data, error } = await supabase
      .from('incidents')
      .select('*, ward:wards(ward_name, municipality)')
      .eq('id', incidentId)
      .single();

    if (error) console.error(error.message);
    else setIncident(data);
  }

  async function checkExistingVote() {
    const { data: { session } } = await supabase.auth.getSession();
    const { data } = await supabase
      .from('incident_resolution_votes')
      .select('id')
      .eq('incident_id', incidentId)
      .eq('user_id', session?.user.id)
      .single();

    if (data) setHasVotedResolved(true);
  }

  async function handleVoteResolved() {
    Alert.alert(
      'Mark as Resolved',
      'Has this issue been fixed?',
      [
        { text: 'Not yet', style: 'cancel' },
        {
          text: 'Yes, it\'s fixed',
          onPress: async () => {
            setVoting(true);
            const { data: { session } } = await supabase.auth.getSession();

            const { error } = await supabase
              .from('incident_resolution_votes')
              .insert({
                incident_id: incidentId,
                user_id: session?.user.id,
              });

            if (error) {
              if (error.code === '23505') {
                Alert.alert('Already counted', 'You have already marked this as resolved.');
              } else {
                console.error(error.message);
              }
            } else {
              setHasVotedResolved(true);
              await fetchIncident();
            }

            setVoting(false);
          },
        },
      ]
    );
  }

  async function handleStillHappening() {
    const { error } = await supabase
      .from('incidents')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', incidentId);

    if (error) console.error(error.message);
    else Alert.alert('Got it', 'Thanks for confirming this is still ongoing.');
  }

  async function handleWhatsAppShare() {
    if (!incident) return;
    const emoji = CATEGORY_EMOJI[incident.category] ?? '⚠️';
    const subcategoryText = incident.subcategory ? ` — ${incident.subcategory}` : '';
    const message = `${emoji} *${incident.category.toUpperCase()}${subcategoryText} in ${incident.ward.ward_name}*\n\n${incident.confirmation_count} people reporting this in ${incident.ward.municipality}. Ongoing for ${timeAgo(incident.created_at)}.\n\nReported on MzansiSays — track municipal failures in your area. Download at MzansiSays.app`;
    await Share.share({ message });
  }

  function timeAgo(dateString: string) {
    const diff = Date.now() - new Date(dateString).getTime();
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes} minutes`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours} hours`;
    return `${Math.floor(hours / 24)} days`;
  }

  function formatTime(dateString: string) {
    return new Date(dateString).toLocaleTimeString('en-ZA', {
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  if (!incident) {
    return (
      <View style={styles.loading}>
        <Text allowFontScaling={false}>Loading...</Text>
      </View>
    );
  }

  const isResolved = incident.status === 'resolved';
  const votesNeeded = RESOLUTION_THRESHOLD - (incident.resolution_votes ?? 0);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={[styles.alertBanner, isResolved && styles.resolvedBannerGreen]}>
        <Text allowFontScaling={false} style={styles.alertText}>
          {isResolved ? '✓ RESOLVED' : 'ACTIVE INCIDENT'}
        </Text>
      </View>

      <Text allowFontScaling={false} style={styles.category}>{incident.category.toUpperCase()}</Text>
      {incident.subcategory && (
        <Text allowFontScaling={false} style={styles.subcategory}>{incident.subcategory}</Text>
      )}
      <Text allowFontScaling={false} style={styles.ward}>{incident.ward.ward_name}</Text>
      <Text allowFontScaling={false} style={styles.municipality}>{incident.ward.municipality}</Text>

      {incident.municipality_notified_at ? (
        <View style={styles.notifiedBox}>
          <Text allowFontScaling={false} style={styles.notifiedText}>
            🏛️ Municipality notified at {formatTime(incident.municipality_notified_at)}
          </Text>
        </View>
      ) : (
        <View style={styles.notifiedBox}>
          <Text allowFontScaling={false} style={styles.notNotifiedText}>
            ⏳ Awaiting municipality notification
          </Text>
        </View>
      )}

      <View style={styles.countBox}>
        <Text allowFontScaling={false} style={styles.count}>{incident.confirmation_count}</Text>
        <Text allowFontScaling={false} style={styles.countLabel}>people reporting this</Text>
      </View>

      <Text allowFontScaling={false} style={styles.duration}>
        {isResolved ? 'Resolved' : `Ongoing for ${timeAgo(incident.created_at)}`}
      </Text>

      {!isResolved && (
        <>
          <TouchableOpacity style={styles.whatsappButton} onPress={handleWhatsAppShare}>
            <Text allowFontScaling={false} style={styles.whatsappButtonText}>📲 Share on WhatsApp</Text>
          </TouchableOpacity>

          {!hasVotedResolved ? (
            <TouchableOpacity
              style={styles.resolveButton}
              onPress={handleVoteResolved}
              disabled={voting}
            >
              <Text allowFontScaling={false} style={styles.resolveButtonText}>
                {voting ? 'Submitting...' : '✓ This has been fixed'}
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.votedBox}>
              <Text allowFontScaling={false} style={styles.votedText}>✓ You marked this as resolved</Text>
              {votesNeeded > 0 && (
                <Text allowFontScaling={false} style={styles.votesNeededText}>
                  {votesNeeded} more {votesNeeded === 1 ? 'person' : 'people'} needed to close this incident
                </Text>
              )}
            </View>
          )}

          <TouchableOpacity
            style={styles.stillHappeningButton}
            onPress={handleStillHappening}
          >
            <Text allowFontScaling={false} style={styles.stillHappeningButtonText}>⚠️ Still happening</Text>
          </TouchableOpacity>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  content: { padding: 24 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  alertBanner: {
    backgroundColor: '#FF3B30',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
    marginBottom: 24,
  },
  resolvedBannerGreen: {
    backgroundColor: '#34C759',
  },
  alertText: { color: 'white', fontWeight: '800', fontSize: 13, letterSpacing: 1 },
  category: { fontSize: 13, fontWeight: '700', color: '#FF3B30', letterSpacing: 1 },
  subcategory: { fontSize: 20, fontWeight: '600', color: '#333', marginTop: 2, marginBottom: 2 },
  ward: { fontSize: 32, fontWeight: '800', marginTop: 4 },
  municipality: { fontSize: 16, color: '#666', marginTop: 4 },
  notifiedBox: {
    marginTop: 12,
    marginBottom: 4,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 8,
  },
  notifiedText: { fontSize: 13, color: '#34C759', fontWeight: '600' },
  notNotifiedText: { fontSize: 13, color: '#888' },
  countBox: { alignItems: 'center', paddingVertical: 40 },
  count: { fontSize: 80, fontWeight: '800', color: '#FF3B30' },
  countLabel: { fontSize: 16, color: '#666', marginTop: 4 },
  duration: { textAlign: 'center', fontSize: 16, color: '#888', marginBottom: 32 },
  whatsappButton: {
    backgroundColor: '#25D366',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  whatsappButtonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  resolveButton: {
    backgroundColor: '#34C759',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
  },
  resolveButtonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  votedBox: {
    backgroundColor: '#F0FFF4',
    borderRadius: 12,
    padding: 18,
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#34C759',
  },
  votedText: { color: '#34C759', fontSize: 15, fontWeight: '700' },
  votesNeededText: { color: '#888', fontSize: 13, marginTop: 6, textAlign: 'center' },
  stillHappeningButton: {
    backgroundColor: 'white',
    padding: 18,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#FF3B30',
  },
  stillHappeningButtonText: { color: '#FF3B30', fontSize: 16, fontWeight: '700' },
});