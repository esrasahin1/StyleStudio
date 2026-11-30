import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  placeholderSurface: 'rgba(213, 197, 178, 0.18)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function OutfitPlannerScreen() {
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Text style={styles.eyebrow}>WEEKLY SCHEDULE</Text>
        <Text style={styles.title}>Outfit Planner</Text>
        <Text style={styles.description}>
          Plan your outfits across the week so dressing each morning feels calm,
          organized, and effortless.
        </Text>

        <View style={styles.divider} />

        <View style={styles.placeholderSection}>
          <Text style={styles.placeholderTag}>CALENDAR — PLACEHOLDER</Text>
          <Text style={styles.placeholderHeading}>
            Weekly Calendar Coming Soon
          </Text>
          <Text style={styles.placeholderBody}>
            Assign saved outfits to each day of the week and preview upcoming
            looks here.
          </Text>

          <View style={styles.weekRow}>
            {WEEK_DAYS.map((day) => (
              <View key={day} style={styles.dayCell}>
                <Text style={styles.dayLabel}>{day}</Text>
                <View style={styles.dayDot} />
              </View>
            ))}
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 18,
    paddingBottom: 28,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  description: {
    fontSize: 14.5,
    lineHeight: 22,
    color: COLORS.espresso,
    marginTop: 10,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 26,
  },
  placeholderSection: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    borderRadius: 6,
    backgroundColor: COLORS.placeholderSurface,
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  placeholderTag: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 8,
  },
  placeholderHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  placeholderBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
    marginBottom: 20,
  },
  weekRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  dayCell: {
    alignItems: 'center',
    gap: 8,
  },
  dayLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.4,
  },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.sand,
  },
});
