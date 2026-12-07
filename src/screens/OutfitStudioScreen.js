import { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import AvatarCustomizerModal from '../components/AvatarCustomizerModal';
import OutfitCard from '../components/OutfitCard';
import OutfitComposerModal from '../components/OutfitComposerModal';
import OutfitDetailModal from '../components/OutfitDetailModal';
import OutfitPreviewModal from '../components/OutfitPreviewModal';
import {
  filterOutfits,
  OUTFIT_SORT_OPTIONS,
  sortOutfits,
} from '../utils/outfitModel';
import { organizeOutfitPreviewSlots } from '../utils/outfitPreviewHelper';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.30)',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const SORT_CHOICES = [
  { id: OUTFIT_SORT_OPTIONS.NEWEST, label: 'Newest' },
  { id: OUTFIT_SORT_OPTIONS.OLDEST, label: 'Oldest' },
  { id: OUTFIT_SORT_OPTIONS.NAME_ASC, label: 'A–Z' },
];

export default function OutfitStudioScreen({
  selectedStyle,
  onClearSelectedStyle,
  wardrobeItems = [],
  savedOutfits = [],
  avatarProfile = null,
  onSaveAvatarProfile,
  onCreateOutfit,
  onUpdateOutfit,
  onDeleteOutfit,
  onToggleOutfitFavorite,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState(OUTFIT_SORT_OPTIONS.NEWEST);
  const [selectedOutfitId, setSelectedOutfitId] = useState(null);
  const [previewVisible, setPreviewVisible] = useState(false);
  const [previewInitialMode, setPreviewInitialMode] = useState('editorial');
  const [avatarCustomizerVisible, setAvatarCustomizerVisible] = useState(false);
  const [composerVisible, setComposerVisible] = useState(false);
  const [editingOutfit, setEditingOutfit] = useState(null);

  const selectedOutfit = useMemo(
    () =>
      selectedOutfitId
        ? savedOutfits.find((item) => item && item.id === selectedOutfitId) ||
          null
        : null,
    [savedOutfits, selectedOutfitId]
  );

  const customizerOutfitSlots = useMemo(
    () =>
      avatarCustomizerVisible && previewVisible && selectedOutfit
        ? organizeOutfitPreviewSlots(selectedOutfit, wardrobeItems)
        : null,
    [avatarCustomizerVisible, previewVisible, selectedOutfit, wardrobeItems]
  );

  const totalCount = savedOutfits.length;
  const favoritesCount = useMemo(
    () => savedOutfits.filter((o) => o && o.isFavorite).length,
    [savedOutfits]
  );

  const displayedOutfits = useMemo(() => {
    const filtered = filterOutfits(
      savedOutfits,
      {
        favoritesOnly,
        query: searchQuery,
      },
      wardrobeItems
    );
    return sortOutfits(filtered, sortBy);
  }, [savedOutfits, favoritesOnly, searchQuery, sortBy, wardrobeItems]);

  const hasActiveFilters = Boolean(searchQuery.trim() || favoritesOnly);

  const handleClearFilters = () => {
    setSearchQuery('');
    setFavoritesOnly(false);
  };

  const handleOpenCreate = () => {
    setAvatarCustomizerVisible(false);
    setPreviewVisible(false);
    setSelectedOutfitId(null);
    setEditingOutfit(null);
    setComposerVisible(true);
  };

  const handleCloseComposer = () => {
    setComposerVisible(false);
    setEditingOutfit(null);
  };

  const handleSubmitComposer = (payload, initialOutfit) => {
    if (initialOutfit) {
      return onUpdateOutfit ? onUpdateOutfit(initialOutfit.id, payload) : false;
    }
    return onCreateOutfit ? onCreateOutfit(payload) : null;
  };

  const handleSelectOutfit = (outfit) => {
    if (outfit && outfit.id) {
      setAvatarCustomizerVisible(false);
      setPreviewVisible(false);
      setSelectedOutfitId(outfit.id);
    }
  };

  const handlePreviewFromDetail = (outfit) => {
    if (!outfit || !outfit.id) {
      return;
    }
    setAvatarCustomizerVisible(false);
    setPreviewInitialMode('editorial');
    setSelectedOutfitId(outfit.id);
    setPreviewVisible(true);
  };

  const handleClosePreview = () => {
    setPreviewVisible(false);
    setPreviewInitialMode('editorial');
  };

  const handleOpenAvatarFromStudio = () => {
    setPreviewVisible(false);
    setComposerVisible(false);
    setPreviewInitialMode('editorial');
    setAvatarCustomizerVisible(true);
  };

  const handleOpenAvatarFromPreview = () => {
    setPreviewInitialMode('avatar');
    setAvatarCustomizerVisible(true);
  };

  const handleCloseAvatarCustomizer = () => {
    setAvatarCustomizerVisible(false);
  };

  const handleEditFromDetail = (outfit) => {
    if (!outfit) {
      return;
    }
    setAvatarCustomizerVisible(false);
    setPreviewVisible(false);
    setEditingOutfit(outfit);
    setComposerVisible(true);
  };

  const handleDeleteFromDetail = (outfitId) => {
    if (!outfitId || !onDeleteOutfit) {
      return;
    }
    const result = onDeleteOutfit(outfitId);
    if (result !== false) {
      setAvatarCustomizerVisible(false);
      setPreviewVisible(false);
      setSelectedOutfitId(null);
    }
  };

  const outfitCountLabel =
    totalCount === 1 ? '1 saved look' : `${totalCount} saved looks`;

  const resultSummaryLabel = hasActiveFilters
    ? `Showing ${displayedOutfits.length} of ${totalCount} ${
        totalCount === 1 ? 'look' : 'looks'
      }`
    : `${displayedOutfits.length} ${
        displayedOutfits.length === 1 ? 'look' : 'looks'
      }`;

  const headerElement = (
    <View style={styles.headerBlock}>
      {/* Editorial Masthead */}
      <View style={styles.mastheadRow}>
        <View style={styles.mastheadCopy}>
          <Text style={styles.eyebrow}>STYLING CANVAS</Text>
          <Text style={styles.title}>Outfit Studio</Text>
          <Text style={styles.countText}>{outfitCountLabel}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create Outfit"
          onPress={handleOpenCreate}
          style={({ pressed }) => [
            styles.createButton,
            pressed && styles.createButtonPressed,
          ]}
        >
          <Text style={styles.createButtonText}>+ Create Look</Text>
        </Pressable>
      </View>

      {/* Preserved Discover Selected Style Banner */}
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

          {Array.isArray(selectedStyle.palette) &&
          selectedStyle.palette.length > 0 ? (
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
          ) : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Compose ${selectedStyle.name} outfit`}
            onPress={handleOpenCreate}
            style={({ pressed }) => [
              styles.composeStyleBtn,
              pressed && styles.chipPressed,
            ]}
          >
            <Text style={styles.composeStyleBtnText}>
              Compose {selectedStyle.name} Look →
            </Text>
          </Pressable>
        </View>
      ) : null}

      {/* My Avatar Editorial Entry Card (always discoverable) */}
      <View style={styles.avatarEntryCard}>
        <View style={styles.avatarEntryCopy}>
          <Text style={styles.avatarEntryEyebrow}>MY AVATAR · 2D EDITORIAL</Text>
          <Text style={styles.avatarEntryBody}>
            {avatarProfile
              ? 'Preview saved looks on your personalized 2D fashion avatar.'
              : 'Create a stylized 2D fashion avatar for your outfit previews.'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={
            avatarProfile ? 'Customize Avatar' : 'Create My Avatar'
          }
          onPress={handleOpenAvatarFromStudio}
          style={({ pressed }) => [
            styles.avatarEntryBtn,
            pressed && styles.chipPressed,
          ]}
        >
          <Text style={styles.avatarEntryBtnText}>
            {avatarProfile ? 'Customize Avatar' : 'Create My Avatar'}
          </Text>
        </Pressable>
      </View>

      <View style={styles.divider} />

      {/* Search, Favorites & Sort Controls (shown when saved outfits exist) */}
      {totalCount > 0 ? (
        <View style={styles.controlsBlock}>
          <View style={styles.searchRow}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search looks, styles, occasions, or pieces"
              placeholderTextColor={COLORS.espressoMuted}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search saved outfits"
              style={styles.searchInput}
            />
            {searchQuery.length > 0 ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear search"
                onPress={() => setSearchQuery('')}
                hitSlop={8}
                style={styles.searchClearBtn}
              >
                <Text style={styles.searchClearText}>×</Text>
              </Pressable>
            ) : null}
          </View>

          <View style={styles.filterRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: !favoritesOnly }}
              onPress={() => setFavoritesOnly(false)}
              style={[
                styles.filterChip,
                !favoritesOnly && styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  !favoritesOnly && styles.filterChipTextActive,
                ]}
              >
                All
              </Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: favoritesOnly }}
              onPress={() => setFavoritesOnly((prev) => !prev)}
              style={[
                styles.filterChip,
                favoritesOnly && styles.filterChipFavoriteActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  favoritesOnly && styles.filterChipTextActive,
                ]}
              >
                {favoritesCount > 0
                  ? `♥ Favorites (${favoritesCount})`
                  : '♥ Favorites'}
              </Text>
            </Pressable>
          </View>

          <View style={styles.metaBar}>
            <View style={styles.resultRow}>
              <Text style={styles.resultCountText}>{resultSummaryLabel}</Text>
              {hasActiveFilters ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear filters"
                  onPress={handleClearFilters}
                  hitSlop={8}
                >
                  <Text style={styles.clearFiltersText}>Clear filters</Text>
                </Pressable>
              ) : null}
            </View>

            <View style={styles.sortRow}>
              <Text style={styles.sortLabel}>SORT</Text>
              <View style={styles.sortPills}>
                {SORT_CHOICES.map((option) => {
                  const active = sortBy === option.id;
                  return (
                    <Pressable
                      key={option.id}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => setSortBy(option.id)}
                      style={[
                        styles.sortPill,
                        active && styles.sortPillActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.sortPillText,
                          active && styles.sortPillTextActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );

  const emptyElement =
    totalCount === 0 ? (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyEyebrow}>LOOKBOOK ARCHIVE</Text>
        <Text style={styles.emptyHeading}>Compose Your Signature Looks</Text>
        <Text style={styles.emptyBody}>
          {wardrobeItems.length === 0
            ? 'Add garments in My Wardrobe first, then pair tops, outerwear, trousers, and accessories here to save signature outfits.'
            : 'Pair garments from My Wardrobe to compose intentional outfits and save signature looks for any occasion.'}
        </Text>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Create Your First Outfit"
          onPress={handleOpenCreate}
          style={({ pressed }) => [
            styles.emptyPrimaryBtn,
            pressed && styles.createButtonPressed,
          ]}
        >
          <Text style={styles.emptyPrimaryBtnText}>
            {selectedStyle
              ? `Create ${selectedStyle.name} Outfit`
              : 'Create Your First Outfit'}
          </Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyEyebrow}>NO MATCHES</Text>
        <Text style={styles.emptyHeading}>No Outfits Match Your Filters</Text>
        <Text style={styles.emptyBody}>
          Try clearing your search or switching back to All looks to see your
          full collection.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear Filters"
          onPress={handleClearFilters}
          style={styles.emptySecondaryBtn}
        >
          <Text style={styles.emptySecondaryBtnText}>Clear Filters</Text>
        </Pressable>
      </View>
    );

  const renderGridItem = ({ item, index }) => {
    const isLoneLast =
      displayedOutfits.length % 2 === 1 && index === displayedOutfits.length - 1;
    const card = (
      <OutfitCard
        outfit={item}
        wardrobeItems={wardrobeItems}
        onPress={handleSelectOutfit}
        onToggleFavorite={onToggleOutfitFavorite}
      />
    );
    return isLoneLast ? <View style={styles.loneSlot}>{card}</View> : card;
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={displayedOutfits}
        keyExtractor={(item) => item.id}
        numColumns={2}
        renderItem={renderGridItem}
        ListHeaderComponent={headerElement}
        ListEmptyComponent={emptyElement}
        columnWrapperStyle={styles.gridRow}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      />

      <OutfitDetailModal
        visible={
          Boolean(selectedOutfit) &&
          !composerVisible &&
          !previewVisible &&
          !avatarCustomizerVisible
        }
        outfit={selectedOutfit}
        wardrobeItems={wardrobeItems}
        onClose={() => {
          setAvatarCustomizerVisible(false);
          setPreviewVisible(false);
          setSelectedOutfitId(null);
        }}
        onPreview={handlePreviewFromDetail}
        onEdit={handleEditFromDetail}
        onDelete={handleDeleteFromDetail}
        onToggleFavorite={onToggleOutfitFavorite}
      />

      <OutfitPreviewModal
        visible={
          Boolean(selectedOutfit) &&
          previewVisible &&
          !composerVisible &&
          !avatarCustomizerVisible
        }
        outfit={selectedOutfit}
        wardrobeItems={wardrobeItems}
        avatarProfile={avatarProfile}
        initialMode={previewInitialMode}
        onCustomizeAvatar={handleOpenAvatarFromPreview}
        onClose={handleClosePreview}
      />

      <OutfitComposerModal
        visible={composerVisible && !avatarCustomizerVisible}
        initialOutfit={editingOutfit}
        selectedStyle={editingOutfit ? null : selectedStyle}
        wardrobeItems={wardrobeItems}
        onClose={handleCloseComposer}
        onSubmit={handleSubmitComposer}
      />

      <AvatarCustomizerModal
        visible={avatarCustomizerVisible}
        avatarProfile={avatarProfile}
        outfitSlots={customizerOutfitSlots}
        onClose={handleCloseAvatarCustomizer}
        onSaveAvatarProfile={onSaveAvatarProfile}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  listContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 34,
  },
  headerBlock: {
    width: '100%',
  },
  mastheadRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
  },
  mastheadCopy: {
    flex: 1,
  },
  eyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  countText: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.espressoMuted,
    marginTop: 4,
  },
  createButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  createButtonText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  selectedStyleBanner: {
    marginTop: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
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
  composeStyleBtn: {
    marginTop: 12,
    alignSelf: 'flex-start',
  },
  composeStyleBtnText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.burgundy,
    letterSpacing: 0.2,
  },
  avatarEntryCard: {
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  avatarEntryCopy: {
    flex: 1,
    gap: 3,
  },
  avatarEntryEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
  },
  avatarEntryBody: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.espresso,
  },
  avatarEntryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarEntryBtnText: {
    fontSize: 11.5,
    fontWeight: '600',
    letterSpacing: 0.3,
    color: COLORS.espresso,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginTop: 18,
    marginBottom: 16,
  },
  controlsBlock: {
    marginBottom: 16,
    gap: 11,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    borderRadius: 6,
    backgroundColor: COLORS.cardSurface,
    paddingLeft: 13,
    paddingRight: 8,
    height: 42,
  },
  searchInput: {
    flex: 1,
    fontSize: 13.5,
    color: COLORS.charcoal,
    paddingVertical: 0,
  },
  searchClearBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchClearText: {
    fontSize: 18,
    lineHeight: 18,
    color: COLORS.espresso,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
  },
  filterChipActive: {
    backgroundColor: COLORS.espresso,
    borderColor: COLORS.espresso,
  },
  filterChipFavoriteActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  filterChipTextActive: {
    color: COLORS.ivory,
  },
  chipPressed: {
    opacity: 0.78,
  },
  metaBar: {
    gap: 8,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultCountText: {
    fontSize: 12,
    color: COLORS.espressoMuted,
  },
  clearFiltersText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sortLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.espressoMuted,
  },
  sortPills: {
    flexDirection: 'row',
    gap: 6,
  },
  sortPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  sortPillActive: {
    backgroundColor: COLORS.sandSoft,
    borderColor: COLORS.espresso,
  },
  sortPillText: {
    fontSize: 11.5,
    fontWeight: '500',
    color: COLORS.espressoMuted,
  },
  sortPillTextActive: {
    color: COLORS.charcoal,
    fontWeight: '600',
  },
  gridRow: {
    gap: 14,
    marginBottom: 14,
  },
  loneSlot: {
    width: '48.2%',
  },
  emptyCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.cardSurface,
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  emptyEyebrow: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.burgundy,
    marginBottom: 8,
  },
  emptyHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.charcoal,
    marginBottom: 10,
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
    marginBottom: 22,
  },
  emptyPrimaryBtn: {
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  emptyPrimaryBtnText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  emptySecondaryBtn: {
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  emptySecondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
});
