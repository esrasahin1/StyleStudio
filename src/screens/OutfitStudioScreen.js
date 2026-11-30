import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  charcoal: '#252525',
  placeholderSurface: 'rgba(213, 197, 178, 0.18)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function OutfitStudioScreen({
  selectedStyle,
  onClearSelectedStyle,
}) {
  const [notice, setNotice] = useState('');

  const handleCreateOutfitPlaceholder = () => {
    setNotice(
      selectedStyle
        ? `Preview mode: Creating a ${selectedStyle.name} outfit is a placeholder and not enabled yet.`
        : 'Preview mode: Outfit creation is a placeholder and not enabled yet.'
    );
  };

  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Text style={styles.eyebrow}>STYLING CANVAS</Text>
        <Text style={styles.title}>Outfit Studio</Text>
        <Text style={styles.description}>
          Pair garments from your own wardrobe to compose intentional outfits
          and save signature looks for any occasion.
        </Text>

        {selectedStyle ? (
          <View style={styles.selectedStyleBanner}>
            <View style={styles.selectedStyleHeader}>
              <Text style={styles.selectedStyleTag}>SELECTED STYLE</Text>
              {onClearSelectedStyle ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear selected style"
                  onPress={onClearSelectedStyle}
                  hitSlop={8}
                >
                  <Text style={styles.clearStyleText}>Clear</Text>
                </Pressable>
              ) : null}
            </View>
            <Text style={styles.selectedStyleName}>{selectedStyle.name}</Text>
            <View style={styles.selectedPaletteRow}>
              {selectedStyle.palette.map((swatch) => (
                <View
                  key={swatch.name}
                  style={[
                    styles.selectedSwatchDot,
                    { backgroundColor: swatch.hex },
                  ]}
                />
              ))}
            </View>
          </View>
        ) : null}

        <View style={styles.divider} />

        <View style={styles.placeholderSection}>
          <Text style={styles.placeholderTag}>CREATE OUTFIT — PLACEHOLDER</Text>
          <Text style={styles.placeholderHeading}>
            Studio Workspace Coming Soon
          </Text>
          <Text style={styles.placeholderBody}>
            Combine tops, outerwear, trousers, and accessories from your digital
            wardrobe in this studio space.
          </Text>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create Outfit Placeholder"
            onPress={handleCreateOutfitPlaceholder}
            style={({ pressed }) => [
              styles.placeholderButton,
              pressed && styles.placeholderButtonPressed,
            ]}
          >
            <Text style={styles.placeholderButtonText}>
              Create Outfit (Coming Soon)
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
  selectedStyleBanner: {
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.placeholderSurface,
  },
  selectedStyleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  selectedStyleTag: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
  },
  clearStyleText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  selectedStyleName: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
  },
  selectedPaletteRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  selectedSwatchDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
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
