import { useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import WardrobeDetailModal from '../components/WardrobeDetailModal';
import WardrobeItemCard from '../components/WardrobeItemCard';
import WardrobeItemFormModal from '../components/WardrobeItemFormModal';
import {
  WARDROBE_CATEGORIES,
  WARDROBE_SORT_OPTIONS,
} from '../data/wardrobeTaxonomy';
import {
  filterWardrobeItems,
  sortWardrobeItems,
} from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandSoft: 'rgba(213, 197, 178, 0.30)',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.08)',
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
  { id: WARDROBE_SORT_OPTIONS.NEWEST, label: 'Newest' },
  { id: WARDROBE_SORT_OPTIONS.OLDEST, label: 'Oldest' },
  { id: WARDROBE_SORT_OPTIONS.CATEGORY, label: 'Category' },
  { id: WARDROBE_SORT_OPTIONS.TITLE_ASC, label: 'A–Z' },
];

export default function MyWardrobeScreen({
  wardrobeItems = [],
  onCreateWardrobeItem,
  onUpdateWardrobeItem,
  onDeleteWardrobeItem,
  onToggleWardrobeFavorite,
  onTryDifferentColors,
  isRecolorOpen = false,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [sortBy, setSortBy] = useState(WARDROBE_SORT_OPTIONS.NEWEST);
  const [selectedItemId, setSelectedItemId] = useState(null);
  const [formVisible, setFormVisible] = useState(false);
  const [editingItem, setEditingItem] = useState(null);

  const selectedItem = useMemo(
    () =>
      selectedItemId
        ? wardrobeItems.find((item) => item && item.id === selectedItemId) ||
          null
        : null,
    [wardrobeItems, selectedItemId]
  );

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
    return sortWardrobeItems(filtered, sortBy);
  }, [wardrobeItems, selectedCategory, favoritesOnly, searchQuery, sortBy]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || selectedCategory !== 'all' || favoritesOnly
  );

  const handleClearFilters = () => {
    setSearchQuery('');
    setSelectedCategory('all');
    setFavoritesOnly(false);
  };

  const handleAddPiecePress = () => {
    setSelectedItemId(null);
    setEditingItem(null);
    setFormVisible(true);
  };

  const handleCloseForm = () => {
    setFormVisible(false);
    setEditingItem(null);
  };

  const handleSubmitForm = (payload, initialItem) => {
    if (initialItem) {
      return onUpdateWardrobeItem
        ? onUpdateWardrobeItem(initialItem.id, payload)
        : false;
    }
    return onCreateWardrobeItem ? onCreateWardrobeItem(payload) : null;
  };

  const handleSelectItem = (item) => {
    if (item && item.id) {
      setSelectedItemId(item.id);
    }
  };

  const handleCloseDetail = () => {
    setSelectedItemId(null);
  };

  const handleEditFromDetail = (item) => {
    if (!item) {
      return;
    }
    setEditingItem(item);
    setFormVisible(true);
  };

  const handleDeleteFromDetail = (itemId) => {
    if (!itemId || !onDeleteWardrobeItem) {
      return;
    }
    const result = onDeleteWardrobeItem(itemId);
    if (result !== false) {
      setSelectedItemId(null);
    }
  };

  const pieceCountLabel =
    totalCount === 1 ? '1 piece archived' : `${totalCount} pieces archived`;

  const resultSummaryLabel = hasActiveFilters
    ? `Showing ${displayedItems.length} of ${totalCount} ${
        totalCount === 1 ? 'piece' : 'pieces'
      }`
    : `${displayedItems.length} ${
        displayedItems.length === 1 ? 'piece' : 'pieces'
      }`;

  const headerElement = (
    <View style={styles.headerBlock}>
      {/* Editorial Masthead */}
      <View style={styles.mastheadRow}>
        <View style={styles.mastheadCopy}>
          <Text style={styles.eyebrow}>DIGITAL ARCHIVE</Text>
          <Text style={styles.title}>My Wardrobe</Text>
          <Text style={styles.countText}>{pieceCountLabel}</Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add Piece"
          onPress={handleAddPiecePress}
          style={({ pressed }) => [
            styles.addButton,
            pressed && styles.addButtonPressed,
          ]}
        >
          <Text style={styles.addButtonText}>+ Add Piece</Text>
        </Pressable>
      </View>

      <View style={styles.divider} />

      {/* Catalog Controls (shown when wardrobe has items) */}
      {totalCount > 0 ? (
        <View style={styles.controlsBlock}>
          {/* Search Input */}
          <View style={styles.searchRow}>
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by piece, color, brand, or tag"
              placeholderTextColor={COLORS.espressoMuted}
              returnKeyType="search"
              autoCorrect={false}
              accessibilityLabel="Search wardrobe"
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

          {/* Horizontal Category & Favorites Rail */}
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
              style={({ pressed }) => [
                styles.filterChip,
                selectedCategory === 'all' &&
                  !favoritesOnly &&
                  styles.filterChipActive,
                pressed && styles.chipPressed,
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
              style={({ pressed }) => [
                styles.filterChip,
                favoritesOnly && styles.filterChipFavoriteActive,
                pressed && styles.chipPressed,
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
                  style={({ pressed }) => [
                    styles.filterChip,
                    active && styles.filterChipActive,
                    pressed && styles.chipPressed,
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

          {/* Sort & Active Result Count Row */}
          <View style={styles.metaBar}>
            <View style={styles.resultRow}>
              <Text style={styles.resultCountText}>{resultSummaryLabel}</Text>
              {hasActiveFilters ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear all filters"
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
                      style={({ pressed }) => [
                        styles.sortPill,
                        active && styles.sortPillActive,
                        pressed && styles.chipPressed,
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
        <Text style={styles.emptyEyebrow}>PERSONAL CATALOG</Text>
        <Text style={styles.emptyHeading}>Curate Your Digital Wardrobe</Text>
        <Text style={styles.emptyBody}>
          Photograph your favorite coats, knitwear, tailoring, and accessories
          to keep your personal wardrobe structured, searchable, and ready for
          styling.
        </Text>

        <View style={styles.emptyRule} />

        <View style={styles.emptyCategoryPreview}>
          {WARDROBE_CATEGORIES.map((cat) => (
            <View key={cat.id} style={styles.emptyCategoryTag}>
              <Text style={styles.emptyCategoryTagText}>{cat.label}</Text>
            </View>
          ))}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Add Your First Piece"
          onPress={handleAddPiecePress}
          style={({ pressed }) => [
            styles.emptyPrimaryButton,
            pressed && styles.addButtonPressed,
          ]}
        >
          <Text style={styles.emptyPrimaryButtonText}>
            Add Your First Piece
          </Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.emptyCard}>
        <Text style={styles.emptyEyebrow}>NO MATCHES</Text>
        <Text style={styles.emptyHeading}>No Pieces Match Your Filters</Text>
        <Text style={styles.emptyBody}>
          Try adjusting your search keywords, category selection, or favorites
          filter to see more of your archive.
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Clear Filters"
          onPress={handleClearFilters}
          style={({ pressed }) => [
            styles.emptySecondaryButton,
            pressed && styles.chipPressed,
          ]}
        >
          <Text style={styles.emptySecondaryButtonText}>Clear Filters</Text>
        </Pressable>
      </View>
    );

  const renderGridItem = ({ item, index }) => {
    const isLoneLastItem =
      displayedItems.length % 2 === 1 && index === displayedItems.length - 1;
    if (isLoneLastItem) {
      return (
        <View style={styles.loneCardSlot}>
          <WardrobeItemCard
            item={item}
            onPress={handleSelectItem}
            onToggleFavorite={onToggleWardrobeFavorite}
          />
        </View>
      );
    }
    return (
      <WardrobeItemCard
        item={item}
        onPress={handleSelectItem}
        onToggleFavorite={onToggleWardrobeFavorite}
      />
    );
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={displayedItems}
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

      <WardrobeDetailModal
        visible={Boolean(selectedItem) && !formVisible && !isRecolorOpen}
        item={selectedItem}
        onClose={handleCloseDetail}
        onEdit={handleEditFromDetail}
        onDelete={handleDeleteFromDetail}
        onToggleFavorite={onToggleWardrobeFavorite}
        onTryDifferentColors={onTryDifferentColors}
      />

      <WardrobeItemFormModal
        visible={formVisible}
        initialItem={editingItem}
        onClose={handleCloseForm}
        onSubmit={handleSubmitForm}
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
    letterSpacing: 0.2,
  },
  addButton: {
    height: 40,
    paddingHorizontal: 14,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  addButtonText: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.ivory,
  },
  noticeBanner: {
    marginTop: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.burgundy,
  },
  noticeDismiss: {
    paddingHorizontal: 4,
  },
  noticeDismissText: {
    fontSize: 18,
    lineHeight: 18,
    color: COLORS.burgundy,
    fontWeight: '500',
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
    gap: 12,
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
    letterSpacing: 0.2,
  },
  filterChipTextActive: {
    color: COLORS.ivory,
  },
  chipPressed: {
    opacity: 0.8,
  },
  metaBar: {
    gap: 8,
    paddingTop: 2,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  resultCountText: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    letterSpacing: 0.2,
  },
  clearFiltersText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
    letterSpacing: 0.2,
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
    flexWrap: 'wrap',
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
  loneCardSlot: {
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
  },
  emptyRule: {
    width: 40,
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 18,
  },
  emptyCategoryPreview: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
    marginBottom: 22,
  },
  emptyCategoryTag: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  emptyCategoryTagText: {
    fontSize: 11.5,
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  emptyPrimaryButton: {
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  emptyPrimaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.ivory,
  },
  emptySecondaryButton: {
    marginTop: 18,
    height: 44,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  emptySecondaryButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.espresso,
  },
});
