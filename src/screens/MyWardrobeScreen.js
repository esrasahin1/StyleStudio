import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  placeholderSurface: 'rgba(213, 197, 178, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function MyWardrobeScreen() {
  const [notice, setNotice] = useState('');

  const handleAddItemPlaceholder = () => {
    setNotice(
      'Preview mode: Adding wardrobe items is a placeholder and not enabled yet.'
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Text style={styles.eyebrow}>DIGITAL ARCHIVE</Text>
        <Text style={styles.title}>My Wardrobe</Text>
        <Text style={styles.description}>
          Add your garments, organize pieces by category and season, and keep
          your personal wardrobe effortlessly structured.
        </Text>

        <View style={styles.divider} />

        <View style={styles.placeholderSection}>
          <Text style={styles.placeholderTag}>ADD ITEM — PLACEHOLDER</Text>
          <Text style={styles.placeholderHeading}>
            Your Wardrobe Is Empty
          </Text>
          <Text style={styles.placeholderBody}>
            Upload clothing photos and catalog your essentials here once item
            management is connected.
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Add Item Placeholder"
            onPress={handleAddItemPlaceholder}
            style={({ pressed }) => [
              styles.placeholderButton,
              pressed && styles.placeholderButtonPressed,
            ]}
          >
            <Text style={styles.placeholderButtonText}>
              + Add Item (Coming Soon)
            </Text>
          </Pressable>

          {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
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
  placeholderButton: {
    height: 46,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  placeholderButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  placeholderButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.espresso,
  },
  noticeText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.burgundy,
    marginTop: 14,
  },
});
