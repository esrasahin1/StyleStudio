import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { DISCOVER_VISUAL_ASSETS } from '../data/colorStudio';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  surface: '#EFE8DC',
  surfaceMuted: 'rgba(213, 197, 178, 0.22)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const PLANNED_CAPABILITIES = [
  {
    title: 'Occasion-Based Outfit Ideas',
    description:
      'Receive curated look directions tailored to weather, setting, and dress code.',
  },
  {
    title: 'Wardrobe-Aware Pairings',
    description:
      'Discover new ways to combine garments already saved in My Wardrobe.',
  },
  {
    title: 'Personal Style Direction',
    description:
      'Explore proportions, silhouettes, and color palettes aligned with your taste.',
  },
];

export default function AiStylistScreen({ onBack }) {
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Back to Discover"
          onPress={onBack}
          hitSlop={10}
          style={({ pressed }) => [
            styles.backRow,
            pressed && styles.backRowPressed,
          ]}
        >
          <Text style={styles.backArrow}>←</Text>
          <Text style={styles.backText}>Discover</Text>
        </Pressable>

        {/* Editorial Hero */}
        <View style={styles.heroFrame}>
          <Image
            source={DISCOVER_VISUAL_ASSETS.aiStylistCover}
            style={styles.heroImage}
            resizeMode="cover"
            accessibilityLabel="Personal AI Stylist editorial preview"
          />
          <View style={styles.heroScrim} />
          <View style={styles.heroContent}>
            <Text style={styles.heroEyebrow}>STYLE COMPANION</Text>
            <Text style={styles.heroTitle}>Your Personal AI Stylist</Text>
            <Text style={styles.heroSubtitle}>
              Get inspired, explore outfit ideas and find your own style with
              your personal AI fashion companion.
            </Text>
          </View>
        </View>

        {/* Transparent Status Notice */}
        <View style={styles.statusBox}>
          <Text style={styles.statusTag}>EARLY PREVIEW · AI NOT CONNECTED</Text>
          <Text style={styles.statusHeading}>
            AI Stylist Integration In Progress
          </Text>
          <Text style={styles.statusBody}>
            Live AI styling conversations and automated outfit recommendations
            are not connected yet. Once enabled, this space will connect with
            your wardrobe and saved style preferences.
          </Text>
        </View>

        {/* Planned Capabilities */}
        <Text style={styles.sectionLabel}>WHAT YOUR STYLIST WILL HELP WITH</Text>
        <View style={styles.capabilitiesList}>
          {PLANNED_CAPABILITIES.map((item) => (
            <View key={item.title} style={styles.capabilityCard}>
              <Text style={styles.capabilityTitle}>{item.title}</Text>
              <Text style={styles.capabilityBody}>{item.description}</Text>
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 42,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingRight: 12,
    marginBottom: 14,
    borderRadius: 6,
  },
  backRowPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backArrow: {
    fontSize: 18,
    color: COLORS.charcoal,
    marginRight: 7,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  heroFrame: {
    width: '100%',
    height: 270,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.charcoal,
    justifyContent: 'flex-end',
    marginBottom: 22,
  },
  heroImage: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  heroScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(37, 37, 37, 0.62)',
  },
  heroContent: {
    padding: 20,
  },
  heroEyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.sand,
    marginBottom: 6,
  },
  heroTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 28,
    lineHeight: 34,
    fontWeight: '400',
    color: COLORS.ivory,
  },
  heroSubtitle: {
    fontSize: 13.5,
    lineHeight: 20,
    color: 'rgba(245, 240, 232, 0.90)',
    marginTop: 8,
  },
  statusBox: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    padding: 18,
    marginBottom: 24,
  },
  statusTag: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  statusHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  statusBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.espresso,
    marginBottom: 12,
  },
  capabilitiesList: {
    gap: 12,
  },
  capabilityCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
  },
  capabilityTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    lineHeight: 23,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  capabilityBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
  },
});
