import { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { compareDateKeys, isValidDateKey } from '../utils/suitcaseModel';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  surface: '#EFE8DC',
  espresso: '#604638',
  espressoMuted: 'rgba(96, 70, 56, 0.62)',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  burgundyTint: 'rgba(121, 47, 61, 0.12)',
  charcoal: '#252525',
  white: '#FFFFFF',
  overlay: 'rgba(37, 37, 37, 0.45)',
  disabledText: 'rgba(96, 70, 56, 0.28)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function pad2(n) {
  return String(n).padStart(2, '0');
}

function getLocalTodayKey() {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}

function parseYearMonth(dateKey) {
  if (isValidDateKey(dateKey)) {
    const [y, m] = dateKey.trim().split('-').map(Number);
    return { year: y, monthIndex: m - 1 };
  }
  const now = new Date();
  return { year: now.getFullYear(), monthIndex: now.getMonth() };
}

function buildMonthGrid(year, monthIndex) {
  const firstDay = new Date(year, monthIndex, 1);
  // Convert JS Sunday=0..Saturday=6 to Monday=0..Sunday=6
  const leadingBlanks = (firstDay.getDay() + 6) % 7;
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const cells = [];
  for (let i = 0; i < leadingBlanks; i += 1) {
    cells.push({ key: `blank-start-${i}`, dateKey: null, dayNumber: null });
  }
  for (let day = 1; day <= daysInMonth; day += 1) {
    const dateKey = `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
    cells.push({ key: dateKey, dateKey, dayNumber: day });
  }
  while (cells.length % 7 !== 0) {
    cells.push({
      key: `blank-end-${cells.length}`,
      dateKey: null,
      dayNumber: null,
    });
  }
  return cells;
}

/**
 * Pure React Native local YYYY-MM-DD month calendar modal (Expo Go compatible,
 * zero external packages, zero timezone/UTC date shifts).
 */
export default function SuitcaseDatePickerModal({
  visible = false,
  title = 'Select Date',
  selectedDate = null,
  minDate = null,
  onSelectDate,
  onClose,
}) {
  const todayKey = useMemo(() => getLocalTodayKey(), []);
  const initialYM = useMemo(
    () => parseYearMonth(selectedDate || minDate || todayKey),
    [selectedDate, minDate, todayKey]
  );

  const [viewYear, setViewYear] = useState(initialYM.year);
  const [viewMonthIndex, setViewMonthIndex] = useState(initialYM.monthIndex);

  useEffect(() => {
    if (visible) {
      const target = parseYearMonth(selectedDate || minDate || todayKey);
      setViewYear(target.year);
      setViewMonthIndex(target.monthIndex);
    }
  }, [visible, selectedDate, minDate, todayKey]);

  const cells = useMemo(
    () => buildMonthGrid(viewYear, viewMonthIndex),
    [viewYear, viewMonthIndex]
  );

  const handlePrevMonth = () => {
    if (viewMonthIndex === 0) {
      setViewYear((y) => y - 1);
      setViewMonthIndex(11);
    } else {
      setViewMonthIndex((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonthIndex === 11) {
      setViewYear((y) => y + 1);
      setViewMonthIndex(0);
    } else {
      setViewMonthIndex((m) => m + 1);
    }
  };

  const validMinDate = isValidDateKey(minDate) ? minDate.trim() : null;

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close calendar"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <Text style={styles.closeBtnText}>Close</Text>
            </Pressable>
          </View>

          <View style={styles.monthBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Previous month"
              onPress={handlePrevMonth}
              style={({ pressed }) => [
                styles.monthNavBtn,
                pressed && styles.navBtnPressed,
              ]}
            >
              <Text style={styles.monthNavText}>‹</Text>
            </Pressable>

            <Text style={styles.monthLabel}>
              {MONTH_NAMES[viewMonthIndex]} {viewYear}
            </Text>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Next month"
              onPress={handleNextMonth}
              style={({ pressed }) => [
                styles.monthNavBtn,
                pressed && styles.navBtnPressed,
              ]}
            >
              <Text style={styles.monthNavText}>›</Text>
            </Pressable>
          </View>

          <View style={styles.weekdayRow}>
            {WEEKDAY_HEADERS.map((label) => (
              <Text key={label} style={styles.weekdayCell}>
                {label}
              </Text>
            ))}
          </View>

          <View style={styles.grid}>
            {cells.map((cell) => {
              if (!cell.dateKey) {
                return <View key={cell.key} style={styles.dayCellSlot} />;
              }

              const isDisabled =
                validMinDate !== null &&
                compareDateKeys(cell.dateKey, validMinDate) < 0;
              const isSelected = selectedDate === cell.dateKey;
              const isToday = todayKey === cell.dateKey;

              return (
                <View key={cell.key} style={styles.dayCellSlot}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={cell.dateKey}
                    accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                    disabled={isDisabled}
                    onPress={() => {
                      if (typeof onSelectDate === 'function') {
                        onSelectDate(cell.dateKey);
                      }
                    }}
                    style={({ pressed }) => [
                      styles.dayBtn,
                      isToday && !isSelected && styles.dayBtnToday,
                      isSelected && styles.dayBtnSelected,
                      pressed && !isDisabled && !isSelected && styles.dayBtnPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        isDisabled && styles.dayTextDisabled,
                        isSelected && styles.dayTextSelected,
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>
                  </Pressable>
                </View>
              );
            })}
          </View>

          {validMinDate ? (
            <Text style={styles.hintText}>
              Earliest selectable date: {validMinDate} (same-day transit supported)
            </Text>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.ivory,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    padding: 18,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 18,
    color: COLORS.charcoal,
  },
  closeBtn: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: 6,
  },
  closeBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  monthBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthNavBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  navBtnPressed: {
    backgroundColor: COLORS.sand,
  },
  monthNavText: {
    fontSize: 22,
    lineHeight: 24,
    color: COLORS.espresso,
    fontWeight: '500',
  },
  monthLabel: {
    fontFamily: SERIF_FONT,
    fontSize: 16,
    color: COLORS.charcoal,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayCell: {
    flex: 1,
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.espressoMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellSlot: {
    width: '14.285%',
    aspectRatio: 1,
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayBtn: {
    width: '100%',
    height: '100%',
    minHeight: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  dayBtnToday: {
    borderWidth: 1,
    borderColor: COLORS.burgundy,
  },
  dayBtnSelected: {
    backgroundColor: COLORS.burgundy,
  },
  dayBtnPressed: {
    backgroundColor: COLORS.burgundyTint,
  },
  dayText: {
    fontSize: 14,
    color: COLORS.charcoal,
    fontWeight: '500',
  },
  dayTextDisabled: {
    color: COLORS.disabledText,
  },
  dayTextSelected: {
    color: COLORS.white,
    fontWeight: '700',
  },
  hintText: {
    marginTop: 10,
    fontSize: 12,
    color: COLORS.espressoMuted,
    textAlign: 'center',
  },
});
