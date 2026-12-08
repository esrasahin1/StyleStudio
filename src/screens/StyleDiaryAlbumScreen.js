import { useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import StyleDiaryEntryModal from '../components/StyleDiaryEntryModal';
import { formatStyleDiaryDateLabel } from '../utils/styleDiaryModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.28)',
  cardSurface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.68)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  white: '#FFFFFF',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

/**
 * Dedicated Luxury Editorial album screen for My Style Diary.
 * Displays all saved diary entries in a 2-column portrait grid, with back
 * navigation to Profile, an empty state, and "+ Add Outfit Photo" reusing
 * StyleDiaryEntryModal in create mode.
 */
export default function StyleDiaryAlbumScreen({
  entries = [],
  onBack,
  onOpenDetail,
  onCreateEntry,
}) {
  const diaryEntries = useMemo(
    () => (Array.isArray(entries) ? entries : []),
    [entries]
  );

  const [entryModalVisible, setEntryModalVisible] = useState(false);
  const [failedImages, setFailedImages] = useState({});

  const photoCountLabel =
    diaryEntries.length === 1 ? '1 Photo' : `${diaryEntries.length} Photos`;

  const handleSaveNewEntry = (preparedEntry) => {
    if (typeof onCreateEntry !== 'function') {
      return { ok: false, error: 'Unable to save outfit right now.' };
    }
    return onCreateEntry(preparedEntry);
  };

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.container}>
          {/* Top Navigation Bar */}
          <View style={styles.navRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back to Profile"
              onPress={onBack}
              style={({ pressed }) => [
                styles.backButton,
                pressed && styles.backButtonPressed,
              ]}
            >
              <Text style={styles.backButtonText}>← Profile</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Add Outfit Photo"
              onPress={() => setEntryModalVisible(true)}
              style={({ pressed }) => [
                styles.addButton,
                pressed && styles.addButtonPressed,
              ]}
            >
              <Text style={styles.addButtonText}>+ Add Outfit Photo</Text>
            </Pressable>
          </View>

          {/* Editorial Header */}
          <Text style={styles.eyebrow}>PRIVATE OUTFIT ARCHIVE</Text>
          <View style={styles.titleRow}>
            <Text style={styles.title}>My Style Diary</Text>
            <Text style={styles.countText}>{photoCountLabel}</Text>
          </View>
          <Text style={styles.subtitle}>
            Save photos of outfits you actually wear in your private on-device
            album.
          </Text>

          {/* Empty State or 2-Column Editorial Photo Grid */}
          {diaryEntries.length === 0 ? (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyTitle}>Start Your Style Diary</Text>
              <Text style={styles.emptyBody}>
                Photograph outfits you love wearing or select favorites from
                your gallery to build your personal look archive on this device.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Add First Outfit Photo"
                onPress={() => setEntryModalVisible(true)}
                style={({ pressed }) => [
                  styles.emptyButton,
                  pressed && styles.addButtonPressed,
                ]}
              >
                <Text style={styles.emptyButtonText}>
                  Add First Outfit Photo
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.grid}>
              {diaryEntries.map((entry) => {
                const displayUri = entry.thumbnailUri || entry.imageUri;
                const failKey = `${entry.id}:${displayUri}`;
                const imageFailed = Boolean(failedImages[failKey]);
                const dateLabel = entry.wornDate
                  ? formatStyleDiaryDateLabel(entry.wornDate)
                  : '';
                const hasTitle = Boolean(entry.title && entry.title.trim());

                return (
                  <Pressable
                    key={entry.id}
                    accessibilityRole="button"
                    accessibilityLabel={
                      hasTitle
                        ? `Open outfit ${entry.title.trim()}`
                        : 'Open outfit photo'
                    }
                    onPress={() => {
                      if (typeof onOpenDetail === 'function') {
                        onOpenDetail(entry.id);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.card,
                      pressed && styles.cardPressed,
                    ]}
                  >
                    <View style={styles.photoFrame}>
                      {displayUri && !imageFailed ? (
                        <Image
                          source={{ uri: displayUri }}
                          style={styles.photo}
                          resizeMode="cover"
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [failKey]: true,
                            }))
                          }
                        />
                      ) : (
                        <View style={styles.missingPhoto}>
                          <Text style={styles.missingPhotoText}>
                            Photo Unavailable
                          </Text>
                        </View>
                      )}
                    </View>

                    {hasTitle || dateLabel ? (
                      <View style={styles.cardMeta}>
                        {hasTitle ? (
                          <Text style={styles.cardTitle} numberOfLines={1}>
                            {entry.title.trim()}
                          </Text>
                        ) : null}
                        {dateLabel ? (
                          <Text style={styles.cardDate} numberOfLines={1}>
                            {dateLabel}
                          </Text>
                        ) : null}
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      <StyleDiaryEntryModal
        visible={entryModalVisible}
        mode="create"
        initialEntry={null}
        allEntries={diaryEntries}
        onSave={handleSaveNewEntry}
        onClose={() => setEntryModalVisible(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 34,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 16,
  },
  backButton: {
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    justifyContent: 'center',
  },
  backButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  addButton: {
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  addButtonText: {
    fontSize: 12.5,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: COLORS.white,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 12,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    lineHeight: 36,
    color: COLORS.charcoal,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espressoMuted,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 18,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espressoMuted,
  },
  emptyCard: {
    paddingHorizontal: 22,
    paddingVertical: 28,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
    marginBottom: 8,
    textAlign: 'center',
  },
  emptyBody: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    marginBottom: 18,
  },
  emptyButton: {
    minHeight: 46,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.white,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    width: '48.3%',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    overflow: 'hidden',
  },
  cardPressed: {
    opacity: 0.86,
  },
  photoFrame: {
    width: '100%',
    aspectRatio: 0.78,
    backgroundColor: COLORS.sandSoft,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  missingPhoto: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  missingPhotoText: {
    fontSize: 11.5,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
  cardMeta: {
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  cardTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 13.5,
    color: COLORS.charcoal,
    marginBottom: 2,
  },
  cardDate: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    letterSpacing: 0.2,
  },
});
