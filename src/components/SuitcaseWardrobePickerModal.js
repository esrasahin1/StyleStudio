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
import {
  filterWardrobeItems,
  getGarmentDisplayTitle,
  sortWardrobeItems,
} from '../utils/wardrobeModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  surface: '#EFE8DC',
  imageBg: '#E8DFD1',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.10)',
  charcoal: '#252525',
  white: '#FFFFFF',
  packedBadgeBg: 'rgba(96, 70, 56, 0.88)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

function SuitcaseGarmentTile({ item, inSuitcase, selected, onToggle }) {
  const displayUri = (item && (item.thumbnailUri || item.imageUri)) || null;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [displayUri]);

  const title = getGarmentDisplayTitle(item);
  const categoryLabel = getWardrobeCategoryLabel(item.category) || 'Wardrobe';
  const swatchHex =
    item?.mainColor && item.mainColor.hex ? item.mainColor.hex : COLORS.sand;

  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: inSuitcase || selected, disabled: inSuitcase }}
      accessibilityLabel={
        inSuitcase ? `${title} already in suitcase` : `Select ${title}`
      }
      disabled={inSuitcase}
      onPress={() => onToggle(item.id)}
      style={({ pressed }) => [
        styles.tile,
        selected && styles.tileSelected,
        inSuitcase && styles.tileInSuitcase,
        pressed && !inSuitcase && styles.tilePressed,
      ]}
    >
      <View style={styles.imageFrame}>
        {displayUri && !imageFailed ? (
          <Image
            source={{ uri: displayUri }}
            style={styles.tileImage}
            resizeMode="cover"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <View style={styles.imagePlaceholder}>
            <View style={[styles.swatchDot, { backgroundColor: swatchHex }]} />
            <Text style={styles.placeholderText}>{categoryLabel}</Text>
          </View>
        )}

        {inSuitcase ? (
          <View style={styles.inSuitcaseBadge}>
            <Text style={styles.inSuitcaseBadgeText}>In Suitcase ✓</Text>
          </View>
        ) : selected ? (
          <View style={styles.selectedBadge}>
            <Text style={styles.selectedBadgeText}>Selected ✓</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.tileBody}>
        <Text style={styles.tileTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={styles.tileSub} numberOfLines={1}>
          {categoryLabel}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * Dedicated additive Wardrobe Picker Modal for My Suitcase.
 * Reuses existing wardrobe filtering & display helpers, prevents duplicate
 * garmentIds with "In Suitcase ✓" badges, and supports multi-select add.
 */
export default function SuitcaseWardrobePickerModal({
  visible = false,
  wardrobeItems = [],
  existingGarmentIds = [],
  onAddGarments,
  onClose,
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedIds, setSelectedIds] = useState([]);

  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      setSelectedCategory('all');
      setSelectedIds([]);
    }
  }, [visible]);

  const existingSet = useMemo(
    () => new Set(Array.isArray(existingGarmentIds) ? existingGarmentIds : []),
    [existingGarmentIds]
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const displayedItems = useMemo(() => {
    const filtered = filterWardrobeItems(wardrobeItems, {
      category: selectedCategory,
      query: searchQuery,
    });
    return sortWardrobeItems(filtered, WARDROBE_SORT_OPTIONS.NEWEST);
  }, [wardrobeItems, selectedCategory, searchQuery]);

  const handleToggle = (garmentId) => {
    if (existingSet.has(garmentId)) {
      return;
    }
    setSelectedIds((prev) =>
      prev.includes(garmentId)
        ? prev.filter((id) => id !== garmentId)
        : [...prev, garmentId]
    );
  };

  const handleConfirmAdd = () => {
    if (selectedIds.length === 0) {
      return;
    }
    const chosenGarments = wardrobeItems.filter((item) =>
      selectedSet.has(item.id)
    );
    if (typeof onAddGarments === 'function') {
      onAddGarments(chosenGarments);
    }
  };

  return (
    <Modal
      visible={Boolean(visible)}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={onClose}
    >
      <View style={styles.root}>
        {/* Header */}
        <View style={styles.header}>
          <View>
            <Text style={styles.title}>Add from My Wardrobe</Text>
            <Text style={styles.subtitle}>
              Select items to add to this suitcase
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close wardrobe picker"
            onPress={onClose}
            style={styles.closeBtn}
          >
            <Text style={styles.closeBtnText}>Close</Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <View style={styles.searchWrap}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search garments by name, type, or color…"
            placeholderTextColor={COLORS.espressoMuted}
            style={styles.searchInput}
          />
        </View>

        {/* Category Filter Strip */}
        <View style={styles.filterStripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterStrip}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => setSelectedCategory('all')}
              style={[
                styles.chip,
                selectedCategory === 'all' && styles.chipActive,
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  selectedCategory === 'all' && styles.chipTextActive,
                ]}
              >
                All
              </Text>
            </Pressable>

            {WARDROBE_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  accessibilityRole="button"
                  onPress={() => setSelectedCategory(cat.id)}
                  style={[styles.chip, active && styles.chipActive]}
                >
                  <Text
                    style={[styles.chipText, active && styles.chipTextActive]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>

        {/* 2-Column Garment Grid (FlatList top-level, never nested in ScrollView) */}
        <FlatList
          data={displayedItems}
          keyExtractor={(item) => item.id}
          numColumns={2}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No Wardrobe Items Found</Text>
              <Text style={styles.emptySub}>
                {wardrobeItems.length === 0
                  ? 'Add garments in My Wardrobe first to pick them for your suitcase.'
                  : 'Try clearing your search or choosing another category.'}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <SuitcaseGarmentTile
              item={item}
              inSuitcase={existingSet.has(item.id)}
              selected={selectedSet.has(item.id)}
              onToggle={handleToggle}
            />
          )}
        />

        {/* Footer Confirm CTA */}
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            disabled={selectedIds.length === 0}
            onPress={handleConfirmAdd}
            style={({ pressed }) => [
              styles.addBtn,
              selectedIds.length === 0 && styles.addBtnDisabled,
              pressed && selectedIds.length > 0 && styles.addBtnPressed,
            ]}
          >
            <Text style={styles.addBtnText}>
              {selectedIds.length === 0
                ? 'Select Items to Add'
                : `Add Selected (${selectedIds.length})`}
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
    paddingTop: Platform.OS === 'ios' ? 18 : 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.sand,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    color: COLORS.charcoal,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  closeBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  searchWrap: {
    paddingHorizontal: 18,
    paddingTop: 12,
  },
  searchInput: {
    minHeight: 44,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.sand,
    borderRadius: 12,
    paddingHorizontal: 14,
    fontSize: 14,
    color: COLORS.charcoal,
  },
  filterStripWrap: {
    paddingVertical: 10,
  },
  filterStrip: {
    paddingHorizontal: 18,
    gap: 8,
  },
  chip: {
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.burgundy,
    borderColor: COLORS.burgundy,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.espresso,
  },
  chipTextActive: {
    color: COLORS.white,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 14,
    paddingBottom: 24,
  },
  row: {
    justifyContent: 'space-between',
  },
  tile: {
    width: '48.5%',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.sand,
    overflow: 'hidden',
    marginBottom: 12,
  },
  tileSelected: {
    borderColor: COLORS.burgundy,
    borderWidth: 2,
  },
  tileInSuitcase: {
    opacity: 0.72,
  },
  tilePressed: {
    opacity: 0.85,
  },
  imageFrame: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: COLORS.imageBg,
    position: 'relative',
  },
  tileImage: {
    width: '100%',
    height: '100%',
  },
  imagePlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  swatchDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.sand,
  },
  placeholderText: {
    fontSize: 12,
    color: COLORS.espressoMuted,
  },
  inSuitcaseBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.packedBadgeBg,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  inSuitcaseBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.white,
  },
  selectedBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: COLORS.burgundy,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
  },
  selectedBadgeText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.white,
  },
  tileBody: {
    padding: 10,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  tileSub: {
    fontSize: 11,
    color: COLORS.espressoMuted,
    marginTop: 2,
  },
  emptyBox: {
    paddingVertical: 48,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 17,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  emptySub: {
    fontSize: 13,
    color: COLORS.espressoMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  footer: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 30 : 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
  },
  addBtn: {
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: COLORS.burgundy,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addBtnDisabled: {
    backgroundColor: COLORS.sand,
  },
  addBtnPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  addBtnText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.white,
  },
});
