import React from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  ViewStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatLocalDateKey } from '@hospital/shared';
import { RADII, useTheme } from '../theme/tokens';

export function Card({
  children,
  style,
  tinted = false,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  tinted?: boolean;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: tinted ? palette.primaryTint : palette.surface,
          borderColor: tinted ? palette.borderAccent : palette.border,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Badge({
  label,
  variant = 'info',
}: {
  label: string;
  variant?: 'info' | 'success' | 'warning' | 'danger' | 'neutral';
}) {
  const { palette } = useTheme();
  const colors = {
    info: { bg: palette.primaryTint, fg: palette.primary },
    success: { bg: palette.successTint, fg: palette.success },
    warning: { bg: palette.warningTint, fg: palette.warning },
    danger: { bg: palette.dangerTint, fg: palette.danger },
    neutral: { bg: palette.surfaceAlt, fg: palette.textMuted },
  }[variant];

  return (
    <View style={[styles.badge, { backgroundColor: colors.bg }]}>
      <Text style={[styles.badgeText, { color: colors.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function SosPillButton({ onPress }: { onPress: () => void }) {
  const { palette } = useTheme();
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[styles.sosButton, { backgroundColor: palette.danger }]}
    >
      <Ionicons name="alert-circle" size={14} color="#FFFFFF" />
      <Text style={styles.sosButtonText}>SOS ВЫЗОВ</Text>
    </TouchableOpacity>
  );
}

export function SearchBar({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (text: string) => void;
  placeholder: string;
}) {
  const { palette } = useTheme();
  return (
    <View
      style={[
        styles.searchBox,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <Ionicons name="search" size={16} color={palette.textMuted} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={palette.textMuted}
        style={[styles.searchInput, { color: palette.textPrimary }]}
      />
      {value.length > 0 && (
        <TouchableOpacity onPress={() => onChangeText('')}>
          <Ionicons name="close-circle" size={16} color={palette.textMuted} />
        </TouchableOpacity>
      )}
    </View>
  );
}

export function FilterChips({
  options,
  selected,
  onSelect,
}: {
  options: { key: string; label: string }[];
  selected: string;
  onSelect: (key: string) => void;
}) {
  const { palette } = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsRow}
    >
      {options.map((opt) => {
        const active = opt.key === selected;
        return (
          <TouchableOpacity
            key={opt.key}
            onPress={() => onSelect(opt.key)}
            style={[
              styles.chip,
              {
                backgroundColor: active ? palette.primary : palette.surface,
                borderColor: active ? palette.primary : palette.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                {
                  color: active ? palette.textOnPrimary : palette.textMuted,
                  fontWeight: active ? '700' : '500',
                },
              ]}
            >
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function DateStrip({
  selectedDate,
  onSelectDate,
}: {
  selectedDate: string; // YYYY-MM-DD
  onSelectDate: (isoDate: string) => void;
}) {
  const { palette } = useTheme();
  const [weekOffset, setWeekOffset] = React.useState(0);
  const weekdays = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  const todayKey = formatLocalDateKey(new Date());

  const { days, monthLabel } = React.useMemo(() => {
    const base = new Date();
    base.setDate(base.getDate() + weekOffset * 7);
    const list: { iso: string; dow: string; num: string }[] = [];
    for (let offset = -3; offset <= 3; offset++) {
      const d = new Date(base);
      d.setDate(base.getDate() + offset);
      list.push({
        iso: formatLocalDateKey(d),
        dow: weekdays[d.getDay()],
        num: String(d.getDate()),
      });
    }
    const label = base.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
    return {
      days: list,
      monthLabel: label.charAt(0).toUpperCase() + label.slice(1),
    };
  }, [weekOffset]);

  return (
    <View
      style={[
        styles.dateStripWrap,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <View style={styles.dateHeaderRow}>
        <TouchableOpacity
          onPress={() => setWeekOffset((w) => w - 1)}
          style={[styles.weekNavBtn, { backgroundColor: palette.surfaceAlt }]}
        >
          <Ionicons name="chevron-back" size={16} color={palette.textPrimary} />
        </TouchableOpacity>
        <Text style={[styles.monthTitle, { color: palette.textPrimary }]}>{monthLabel}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {(weekOffset !== 0 || selectedDate !== todayKey) && (
            <TouchableOpacity
              onPress={() => {
                setWeekOffset(0);
                onSelectDate(todayKey);
              }}
              style={[styles.todayPill, { backgroundColor: palette.primaryTint }]}
            >
              <Text style={{ color: palette.primary, fontSize: 10, fontWeight: '700' }}>
                Сегодня
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => setWeekOffset((w) => w + 1)}
            style={[styles.weekNavBtn, { backgroundColor: palette.surfaceAlt }]}
          >
            <Ionicons name="chevron-forward" size={16} color={palette.textPrimary} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.dateStrip}>
        {days.map((d) => {
          const active = d.iso === selectedDate;
          const isToday = d.iso === todayKey;
          return (
            <TouchableOpacity
              key={d.iso}
              onPress={() => onSelectDate(d.iso)}
              style={[
                styles.dateItem,
                active && { backgroundColor: palette.primary },
                !active && isToday && { borderWidth: 1, borderColor: palette.primary },
              ]}
            >
              <Text
                style={[
                  styles.dateDow,
                  { color: active ? '#FFFFFF' : palette.textMuted },
                ]}
              >
                {d.dow}
              </Text>
              <Text
                style={[
                  styles.dateNum,
                  { color: active ? '#FFFFFF' : palette.textPrimary },
                ]}
              >
                {d.num}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export function PdfProtocolRow({
  title,
  subtitle,
  fileName,
  sizeBytes,
  actionLabel = 'Открыть ↗',
  actionVariant = 'solid',
  onPress,
}: {
  title: string;
  subtitle: string;
  fileName: string;
  sizeBytes: number;
  actionLabel?: string;
  actionVariant?: 'solid' | 'soft';
  onPress: () => void;
}) {
  const { palette } = useTheme();
  const formattedSize =
    sizeBytes >= 1024 * 1024
      ? `${(sizeBytes / (1024 * 1024)).toFixed(1)} МБ`
      : `${Math.max(1, Math.round(sizeBytes / 1024))} КБ`;

  return (
    <Card style={{ marginBottom: 10 }}>
      <View style={styles.pdfHeader}>
        <View style={[styles.pdfTag, { backgroundColor: palette.danger }]}>
          <Text style={styles.pdfTagText}>PDF</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.pdfTitle, { color: palette.textPrimary }]}>{title}</Text>
          <Text style={[styles.pdfSub, { color: palette.textMuted }]}>{subtitle}</Text>
        </View>
      </View>

      <View
        style={[
          styles.pdfFileBox,
          { backgroundColor: palette.surfaceAlt, borderColor: palette.border },
        ]}
      >
        <Ionicons name="document-text-outline" size={16} color={palette.textMuted} />
        <View style={{ flex: 1 }}>
          <Text style={[styles.pdfFileName, { color: palette.textPrimary }]} numberOfLines={1}>
            {fileName}
          </Text>
          <Text style={[styles.pdfSize, { color: palette.textMuted }]}>{formattedSize}</Text>
        </View>
        <TouchableOpacity
          onPress={onPress}
          style={[
            styles.pdfActionBtn,
            {
              backgroundColor:
                actionVariant === 'solid' ? palette.primary : palette.primaryTint,
            },
          ]}
        >
          <Text
            style={[
              styles.pdfActionText,
              {
                color: actionVariant === 'solid' ? '#FFFFFF' : palette.primary,
              },
            ]}
          >
            {actionLabel}
          </Text>
        </TouchableOpacity>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 14,
  },
  badge: {
    borderRadius: RADII.badge,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  sosButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  sosButtonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 0,
  },
  chipsRow: {
    gap: 8,
    paddingVertical: 2,
  },
  chip: {
    borderRadius: RADII.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipText: {
    fontSize: 12,
  },
  dateStripWrap: {
    borderRadius: RADII.card,
    borderWidth: 1,
    padding: 8,
  },
  dateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    paddingHorizontal: 2,
  },
  weekNavBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: 12,
    fontWeight: '700',
  },
  todayPill: {
    borderRadius: RADII.pill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dateStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  dateItem: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: RADII.nested,
  },
  dateDow: {
    fontSize: 10,
    fontWeight: '500',
    marginBottom: 2,
  },
  dateNum: {
    fontSize: 14,
    fontWeight: '700',
  },
  pdfHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  pdfTag: {
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  pdfTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  pdfTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  pdfSub: {
    fontSize: 11,
    marginTop: 2,
  },
  pdfFileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: RADII.nested,
    borderWidth: 1,
    padding: 10,
  },
  pdfFileName: {
    fontSize: 11,
    fontWeight: '600',
  },
  pdfSize: {
    fontSize: 10,
    marginTop: 1,
  },
  pdfActionBtn: {
    borderRadius: RADII.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pdfActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
