import { useEffect, useState, useCallback } from 'react';
import { View, TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import MapView, { Circle, Marker, PROVIDER_GOOGLE } from 'react-native-maps';
import * as Location from 'expo-location';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import WardScreen from './WardScreen';

const CATEGORY_EMOJI: Record<string, string> = {
  water: '💧',
  sewage: '💩',
  roads: '🚧',
  power: '⚡',
  refuse: '🗑️',
  other: '⚠️',
};

const CATEGORY_IMAGE: Record<string, any> = {
  water: require('../assets/markers/water.png'),
  sewage: require('../assets/markers/sewage.png'),
  roads: require('../assets/markers/roads.png'),
  power: require('../assets/markers/power.png'),
  refuse: require('../assets/markers/refuse.png'),
  other: require('../assets/markers/other.png'),
  water_incident: require('../assets/markers/water_incident.png'),
  sewage_incident: require('../assets/markers/sewage_incident.png'),
  roads_incident: require('../assets/markers/roads_incident.png'),
  power_incident: require('../assets/markers/power_incident.png'),
  refuse_incident: require('../assets/markers/refuse_incident.png'),
  other_incident: require('../assets/markers/other_incident.png'),
};

type Report = {
  id: string;
  category: string;
  subcategory: string;
  latitude: number;
  longitude: number;
  confirmation_count: number;
  status: string;
};

type Incident = {
  id: string;
  category: string;
  confirmation_count: number;
  created_at: string;
  latitude: number;
  longitude: number;
  radius_metres: number;
};

function ReportMarker({
  report,
  isInRadius,
  onPress,
}: {
  report: Report;
  isInRadius: boolean;
  onPress: () => void;
}) {
  const [ready, setReady] = useState(false);

  if (Platform.OS === 'android') {
    return (
      <Marker
        coordinate={{ latitude: report.latitude, longitude: report.longitude }}
        onPress={onPress}
        image={CATEGORY_IMAGE[report.category] ?? CATEGORY_IMAGE.other}
        opacity={isInRadius ? 1 : 0.4}
        anchor={{ x: 0.5, y: 0.5 }}
      />
    );
  }

  return (
    <Marker
      coordinate={{ latitude: report.latitude, longitude: report.longitude }}
      onPress={onPress}
      tracksViewChanges={!ready}
    >
      <View
        collapsable={false}
        style={[styles.emojiMarker, !isInRadius && styles.emojiMarkerFaded]}
        onLayout={() => setReady(true)}
      >
        <Text allowFontScaling={false} style={styles.emojiText}>
          {CATEGORY_EMOJI[report.category] ?? '⚠️'}
        </Text>
      </View>
    </Marker>
  );
}

function IncidentMarker({
  incident,
  onPress,
}: {
  incident: Incident;
  onPress: () => void;
}) {
  const [ready, setReady] = useState(false);

  if (Platform.OS === 'android') {
    return (
      <Marker
        coordinate={{ latitude: incident.latitude, longitude: incident.longitude }}
        onPress={onPress}
        image={CATEGORY_IMAGE[`${incident.category}_incident`] ?? CATEGORY_IMAGE.other_incident}
        anchor={{ x: 0.5, y: 0.5 }}
      />
    );
  }

  return (
    <Marker
      coordinate={{ latitude: incident.latitude, longitude: incident.longitude }}
      onPress={onPress}
      tracksViewChanges={!ready}
    >
      <View
        collapsable={false}
        style={styles.incidentMarker}
        onLayout={() => setReady(true)}
      >
        <Text allowFontScaling={false} style={styles.emojiText}>
          {CATEGORY_EMOJI[incident.category] ?? '⚠️'}
        </Text>
        <Text allowFontScaling={false} style={styles.incidentCount}>
          {incident.confirmation_count}
        </Text>
      </View>
    </Marker>
  );
}

export default function HomeScreen() {
  const navigation = useNavigation<any>();
  const [activeTab, setActiveTab] = useState<'map' | 'ward'>('map');
  const [location, setLocation] = useState<{ latitude: number; longitude: number } | null>(null);
  const [locationDenied, setLocationDenied] = useState(false);
  const [radiusKm, setRadiusKm] = useState(3);
  const [reports, setReports] = useState<Report[]>([]);
  const [incidents, setIncidents] = useState<Incident[]>([]);

  useEffect(() => {
    async function init() {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationDenied(true);
        return;
      }
      let loc = await Location.getLastKnownPositionAsync({});
      if (!loc) {
        loc = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Low,
          timeInterval: 5000,
        });
      }
      const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
      setLocation(coords);

      const { data: { session } } = await supabase.auth.getSession();
      const { data: userData } = await supabase
        .from('users')
        .select('notification_radius_km')
        .eq('id', session?.user.id)
        .single();
      const radius = userData?.notification_radius_km ?? radiusKm;
      if (userData) setRadiusKm(radius);

      // Fetch map data in parallel using resolved values (not stale state)
      await Promise.all([
        fetchMapData(coords, radius),
      ]);
    }
    init();
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (location) {
        fetchMapData(location, radiusKm);
      }
    }, [location, radiusKm])
  );

  async function fetchMapData(
    coords: { latitude: number; longitude: number },
    radius: number,
  ) {
    await Promise.all([
      supabase.rpc('get_reports_near', {
        lat: coords.latitude,
        lng: coords.longitude,
        radius_km: radius * 3,
      }).then(({ data, error }) => {
        if (error) console.error('Fetch reports error:', error.message);
        else setReports(data ?? []);
      }),
      supabase.rpc('get_incidents_near', {
        lat: coords.latitude,
        lng: coords.longitude,
        radius_km: radius * 3,
      }).then(({ data, error }) => {
        if (error) console.error('Fetch incidents error:', error.message);
        else setIncidents(data ?? []);
      }),
    ]);
  }

  const renderToggle = () => (
    <View style={styles.toggleContainer}>
      <TouchableOpacity
        style={[styles.toggleButton, activeTab === 'map' && styles.toggleButtonActive]}
        onPress={() => setActiveTab('map')}
      >
        <Text allowFontScaling={false} style={[styles.toggleText, activeTab === 'map' && styles.toggleTextActive]}>
          Map
        </Text>
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.toggleButton, activeTab === 'ward' && styles.toggleButtonActive]}
        onPress={() => setActiveTab('ward')}
      >
        <Text allowFontScaling={false} style={[styles.toggleText, activeTab === 'ward' && styles.toggleTextActive]}>
          My Ward
        </Text>
      </TouchableOpacity>
    </View>
  );

  if (locationDenied) {
    return (
      <View style={styles.loading}>
        <Text allowFontScaling={false} style={styles.deniedTitle}>Location access needed</Text>
        <Text allowFontScaling={false} style={styles.deniedText}>
          MzansiSays needs your location to show nearby reports and incidents. Please enable location access in your phone settings.
        </Text>
      </View>
    );
  }

  if (!location) {
    return (
      <View style={styles.loading}>
        <Text allowFontScaling={false}>Getting your location...</Text>
      </View>
    );
  }

  if (activeTab === 'ward') {
    return (
      <View style={styles.container}>
        {renderToggle()}
        <WardScreen />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {renderToggle()}
      <MapView
        style={styles.map}
        provider={PROVIDER_GOOGLE}
        initialRegion={{
          latitude: location.latitude,
          longitude: location.longitude,
          latitudeDelta: 0.05,
          longitudeDelta: 0.05,
        }}
        showsUserLocation
        showsMyLocationButton={false}
      >
        <Circle
          center={location}
          radius={radiusKm * 1000}
          strokeColor="rgba(0, 122, 255, 0.4)"
          fillColor="rgba(0, 122, 255, 0.05)"
        />

        {reports.map(report => {
          const isInRadius = getDistanceKm(location, {
            latitude: report.latitude,
            longitude: report.longitude,
          }) <= radiusKm;

          return (
            <ReportMarker
              key={report.id}
              report={report}
              isInRadius={isInRadius}
              onPress={() => navigation.navigate('ReportDetail', { reportId: report.id })}
            />
          );
        })}

        {incidents.map(incident => (
          <View key={'incident-' + incident.id}>
            <Circle
              center={{ latitude: incident.latitude, longitude: incident.longitude }}
              radius={incident.radius_metres}
              strokeColor="rgba(255, 59, 48, 0.5)"
              fillColor="rgba(255, 59, 48, 0.1)"
            />
            <IncidentMarker
              incident={incident}
              onPress={() => navigation.navigate('Incident', { incidentId: incident.id })}
            />
          </View>
        ))}
      </MapView>

      <TouchableOpacity
        style={styles.reportButton}
        onPress={() => navigation.navigate('Report')}
      >
        <Text allowFontScaling={false} style={styles.reportButtonText}>＋</Text>
      </TouchableOpacity>
    </View>
  );
}

function getDistanceKm(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number }
): number {
  const R = 6371;
  const dLat = ((b.latitude - a.latitude) * Math.PI) / 180;
  const dLon = ((b.longitude - a.longitude) * Math.PI) / 180;
  const lat1 = (a.latitude * Math.PI) / 180;
  const lat2 = (b.latitude * Math.PI) / 180;
  const x =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 32 },
  deniedTitle: { fontSize: 18, fontWeight: '700', marginBottom: 12, textAlign: 'center' },
  deniedText: { fontSize: 14, color: '#666', textAlign: 'center', lineHeight: 22 },
  toggleContainer: {
    flexDirection: 'row',
    backgroundColor: '#F0F0F0',
    margin: 12,
    borderRadius: 10,
    padding: 3,
  },
  toggleButton: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
  },
  toggleButtonActive: {
    backgroundColor: 'white',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#888' },
  toggleTextActive: { color: '#111' },
  map: { flex: 1 },
  emojiMarker: {
    backgroundColor: 'white',
    borderRadius: 24,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#ddd',
    elevation: 3,
  },
  emojiMarkerFaded: {
    opacity: 0.4,
  },
  emojiText: {
    fontSize: 20,
    textAlign: 'center',
    includeFontPadding: false,
  },
  incidentMarker: {
    backgroundColor: 'white',
    borderRadius: 24,
    width: 44,
    height: 44,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FF3B30',
    elevation: 3,
  },
  incidentCount: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FF3B30',
    includeFontPadding: false,
  },
  reportButton: {
    position: 'absolute',
    bottom: 32,
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#007AFF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 5,
  },
  reportButtonText: { color: 'white', fontSize: 32, lineHeight: 36 },
});