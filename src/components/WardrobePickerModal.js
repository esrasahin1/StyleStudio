import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  getWardrobeCategoryLabel,
  WARDROBE_CATEGORIES,
  WARDROBE_SORT_OPTIONS,
} from '../data/wardrobeTaxonomy';
import { toggleGarmentSelection } from '../utils/outfitComposerHelper';
import { normalizeOutfitGarmentIds } from '../utils/outfitModel';
import {
  filterWardrobeItems,
  getGarmentDisplayTitle,
  getWardrobeImageCandidates,
  sortWardrobeItems,
} from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
  charcoal: '#252525',
  cardSurface: '#EFE8DC',
  imageFallbackBg: '#E8DFD1',
  badgeUnselectedBg: 'rgba(245, 240, 232, 0.90)',
  swatchBorder: 'rgba(37, 37, 37, 0.16)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

function SelectableGarmentTile({ item, selected, onToggle }) {
  const imageCandidates = getWardrobeImageCandidates(item, {
    preferThumbnail: true,
  });
  const candidateKey = imageCandidates.join('|');
  const [candidateIndex, setCandidateIndex] = useState(0);

  useEffect(() => {
    setCandidateIndex(0);
  }, [candidateKey]);

  const displayUri = imageCandidates[candidateIndex] || null;

  const title = getGarmentDisplayTitle(item);
  const categoryLabel = getWardrobeCategoryLabel(item.category);
  const brand =
    typeof item.brand === 'string' && item.brand.trim().length > 0
      ? item.brand.trim()
      : '';
  const subtitle = brand
    ? categoryLabel
      ? `${brand} · ${categoryLabel}`
      : brand
    : categoryLabel || 'Wardrobe Piece';
  const swatchHex =
    item.mainColor && item.mainColor.hex ? item.mainColor.hex : COLORS.sand;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${selected ? 'Deselect' : 'Select'} ${title}`}
      onPress={() => onToggle(item.id)}
      style={({ pressed }) => [
        styles.tile,
        selected && styles.tileSelected,
        pressed && styles.tilePressed,
      ]}
    >
      <View style={styles.imageFrame}>
        {displayUri ? (
          <Image
            source={{ uri: displayUri }}
            style={styles.tileImage}
            resizeMode="cover"
            onError={() => setCandidateIndex((idx) => idx + 1)}
            accessibilityLabel={`${title} thumbnail`}
          />
        ) : (
          <View style={styles.fallbackFrame}>
            <Text style={styles.fallbackEyebrow}>ARCHIVE</Text>
            <Text style={styles.fallbackLabel}>Photo Unavailable</Text>
          </View>
        )}

        <View
          style={[
            styles.selectBadge,
            selected && styles.selectBadgeSelected,
          ]}
        >
          <Text
            style={[
              styles.selectBadgeText,
              selected && styles.selectBadgeTextSelected,
            ]}
          >
            {selected ? '✓' : ''}
          </Text>
        </View>
      </View>

      <View style={styles.tileBody}>
        <Text style={styles.tileTitle} numberOfLines={1}>
          {title}
        </Text>
        <View style={styles.metaRow}>
          <View
            style={[styles.colorDot, { backgroundColor: swatchHex }]}
          />
          <Text style={styles.tileSubtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

export default function WardrobePickerModal({
  visible,
  wardrobeItems = [],
  initialSelectedIds = [],
  onClose,
  onConfirm,
}) {
  const [selectedIds, setSelectedIds] = useState(() =>
    normalizeOutfitGarmentIds(initialSelectedIds)
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  useEffect(() => {
    if (visible) {
      setSelectedIds(normalizeOutfitGarmentIds(initialSelectedIds));
      setSearchQuery('');
      setSelectedCategory('all');
      setFavoritesOnly(false);
    }
  }, [visible, initialSelectedIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const totalCount = wardrobeItems.length;
  const favoritesCount = useMemo(
    () => wardrobeItems.filter((item) => item && item.isFavorite).length,
    [wardrobeItems]
  );

  const displayedItems = useMemo(() => {
    const filtered = filterWardrobeItems(wardrobeItems, {
      category: selectedCategory,
      favoritesOnly,
      query: searchQuery,
    });
    return sortWardrobeItems(filtered, WARDROBE_SORT_OPTIONS.NEWEST);
  }, [wardrobeItems, selectedCategory, favoritesOnly, searchQuery]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'all' || favoritesOnly
  );

  const handleToggleItem = (garmentId) => {
    setSelectedIds((prev) => toggleGarmentSelection(prev, garmentId));
  };

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setFavoritesOnly(false);
  };

  const handleConfirm = () => {
    if (onConfirm) {
      onConfirm(selectedIds);
    }
  };

  const topPad = Platform.OS === 'ios' ? 54 : 18;
  const bottomPad = Platform.OS === 'ios' ? 30 : 16;

  const headerElement = (
    <View style={styles.controlsHeader}>
      {totalCount > 0 ? (
        <View style={styles.controlsBlock}>
          <View style={styles.searchRow}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by title, brand, or garment type"
              placeholderTextColor={COLORS.espressoMuted}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search wardrobe pieces"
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

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRail}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityState={{
                selected: selectedCategory === 'all' && !favoritesOnly,
              }}
              onPress={() => {
                setSelectedCategory('all');
                setFavoritesOnly(false);
              }}
              style={[
                styles.filterChip,
                selectedCategory === 'all' &&
                  !favoritesOnly &&
                  styles.filterChipActive,
              ]}
            >
              <Text
                style={[
                  styles.filterChipText,
                  selectedCategory === 'all' &&
                    !favoritesOnly &&
                    styles.filterChipTextActive,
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

            {WARDROBE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setSelectedCategory((prev) =>
                      prev === cat.id ? 'all' : cat.id
                    )
                  }
                  style={[
                    styles.filterChip,
                    active && styles.filterChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.filterChipText,
                      active && styles.filterChipTextActive,
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.summaryRow}>
            <Text style={styles.summaryText}>
              {selectedIds.length === 1
                ? '1 piece selected'
                : `${selectedIds.length} pieces selected`}
            </Text>
            {hasActiveFilters ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Clear filters"
                onPress={handleClearFilters}
                hitSlop={8}
              >
                <Text style={styles.clearLink}>Clear filters</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );

  const emptyElement =
    totalCount === 0 ? (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyEyebrow}>MY WARDROBE</Text>
        <Text style={styles.emptyHeading}>Your Wardrobe Is Empty</Text>
        <Text style={styles.emptyBody}>
          Add garments in the My Wardrobe tab first, then return here to pair
          your pieces into curated outfits.
        </Text>
      </View>
    ) : (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyEyebrow}>NO MATCHES</Text>
        <Text style={styles.emptyHeading}>No Matching Pieces</Text>
        <Text style={styles.emptyBody}>
          Try clearing your search or switching categories to see more of your
          wardrobe.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear Filters"
          onPress={handleClearFilters}
          style={styles.emptyClearBtn}
        >
          <Text style={styles.emptyClearBtnText}>Clear Filters</Text>
        </Pressable>
      </View>
    );

  const renderTile = ({ item, index }) => {
    const isLoneLast =
      displayedItems.length % 2 === 1 && index === displayedItems.length - 1;
    const tile = (
      <SelectableGarmentTile
        item={item}
        selected={selectedSet.has(item.id)}
        onToggle={handleToggleItem}
      />
    );
    return isLoneLast ? <View style={styles.loneSlot}>{tile}</View> : tile;
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Top Bar */}
        <View style={[styles.topBar, { paddingTop: topPad }]}>
          <View style={styles.topBarInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel selection"
              onPress={onClose}
              hitSlop={10}
              style={styles.headerSide}
            >
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>

            <View style={styles.headerCenter}>
              <Text style={styles.headerEyebrow}>MY WARDROBE</Text>
              <Text style={styles.headerTitle}>Select Pieces</Text>
            </View>

            <View style={[styles.headerSide, styles.headerRight]}>
              <Text style={styles.countBadge}>{selectedIds.length}</Text>
            </View>
          </View>
        </View>

        <FlatList
          data={displayedItems}
          keyExtractor={(item) => item.id}
          numColumns={2}
          renderItem={renderTile}
          ListHeaderComponent={headerElement}
          ListEmptyComponent={emptyElement}
          columnWrapperStyle={styles.gridRow}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        />

        {/* Sticky Footer */}
        <View style={[styles.footerBar, { paddingBottom: bottomPad }]}>
          <View style={styles.footerInner}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Confirm selected wardrobe pieces"
              onPress={handleConfirm}
              style={({ pressed }) => [
                styles.confirmBtn,
                pressed && styles.confirmBtnPressed,
              ]}
            >
              <Text style={styles.confirmBtnText}>
                {selectedIds.length > 0
                  ? `Confirm Selection (${selectedIds.length})`
                  : 'Done'}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  topBar: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
    paddingHorizontal: 20,
    paddingBottom: 12,
    backgroundColor: COLORS.ivory,
  },
  topBarInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerSide: {
    width: 64,
  },
  headerRight: {
    alignItems: 'flex-end',
  },
  cancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  headerCenter: {
    alignItems: 'center',
  },
  headerEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 2.0,
    color: COLORS.espressoMuted,
  },
  headerTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 25,
    color: COLORS.charcoal,
  },
  countBadge: {
    minWidth: 26,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    backgroundColor: COLORS.burgundyTint,
    color: COLORS.burgundy,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    overflow: 'hidden',
  },
  listContent: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 28,
  },
  controlsHeader: {
    width: '100%',
  },
  controlsBlock: {
    marginBottom: 14,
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
  chipRail: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    paddingHorizontal: 12,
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
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  summaryText: {
    fontSize: 12,
    color: COLORS.espressoMuted,
  },
  clearLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  gridRow: {
    gap: 14,
    marginBottom: 14,
  },
  loneSlot: {
    width: '48.2%',
  },
  tile: {
    flex: 1,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: COLORS.cardSurface,
    borderWidth: 1.5,
    borderColor: COLORS.sand,
  },
  tileSelected: {
    borderColor: COLORS.burgundy,
  },
  tilePressed: {
    opacity: 0.9,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 3 / 4,
    backgroundColor: COLORS.imageFallbackBg,
    position: 'relative',
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  fallbackFrame: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    gap: 4,
  },
  fallbackEyebrow: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
  },
  fallbackLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 12,
    color: COLORS.charcoal,
  },
  selectBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.badgeUnselectedBg,
    borderWidth: 1.5,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectBadgeSelected: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  selectBadgeText: {
    fontSize: 13,
    fontWeight: '700',
    color: 'transparent',
  },
  selectBadgeTextSelected: {
    color: COLORS.ivory,
  },
  tileBody: {
    paddingHorizontal: 10,
    paddingTop: 9,
    paddingBottom: 11,
    gap: 4,
  },
  tileTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 14,
    lineHeight: 18,
    color: COLORS.charcoal,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  colorDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.swatchBorder,
  },
  tileSubtitle: {
    flex: 1,
    fontSize: 11.5,
    color: COLORS.espresso,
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
    fontSize: 21,
    lineHeight: 27,
    color: COLORS.charcoal,
    marginBottom: 8,
  },
  emptyBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
  },
  emptyClearBtn: {
    marginTop: 18,
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyClearBtnText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  footerBar: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  footerInner: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  confirmBtn: {
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
});
