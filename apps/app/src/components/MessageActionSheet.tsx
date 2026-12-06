import React, { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { BlurView, type BlurViewProps } from 'expo-blur';
import { ThemeColors, useAppTheme } from '../theme';

const SafeBlurView = BlurView as unknown as React.ComponentType<BlurViewProps>;

export interface SheetAction {
  label: string;
  danger?: boolean;
  onPress: () => void;
}

export interface AnchorRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ActionSheetConfig {
  anchorY?: number;
  anchorRect?: AnchorRect;
  align?: 'left' | 'right';
  author?: string;
  quote?: string | null;
  preview?: string;
  time?: string;
  actions: SheetAction[];
}

export function MessageActionSheet({
  visible,
  anchorY,
  anchorRect,
  align = 'right',
  author,
  quote,
  preview,
  time,
  actions,
  onClose,
}: {
  visible: boolean;
  anchorY?: number;
  anchorRect?: AnchorRect;
  align?: 'left' | 'right';
  author?: string;
  quote?: string | null;
  preview?: string;
  time?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const { isDark, colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.timing(anim, {
        toValue: 1,
        duration: 140,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: Platform.OS !== 'web',
      }).start();
    } else {
      anim.setValue(0);
    }
  }, [visible, anim]);

  if (!visible || actions.length === 0) return null;

  const isRight = align === 'right';
  const menuHeight = actions.length * 46 + 8;

  const rectTop = anchorRect?.y ?? Math.max(48, (anchorY ?? screenHeight * 0.45) - 24);
  const rectHeight = anchorRect?.height ?? 52;
  const openAbove = rectTop + rectHeight + menuHeight + 24 > screenHeight;
  const menuTop = openAbove
    ? Math.max(40, rectTop - menuHeight - 8)
    : rectTop + rectHeight + 8;

  const menuHorizontalStyle = anchorRect
    ? isRight
      ? { right: Math.max(12, screenWidth - (anchorRect.x + anchorRect.width)) }
      : { left: Math.max(12, anchorRect.x) }
    : isRight
      ? { right: 16 }
      : { left: 16 };

  const menuScale = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.9, 1],
  });

  return (
    <View style={styles.overlay}>
      <SafeBlurView
        intensity={95}
        tint={isDark ? 'dark' : 'light'}
        experimentalBlurMethod="dimezisBlurView"
        style={StyleSheet.absoluteFill}
      />
      <Animated.View style={[styles.backdropWrap, { opacity: anim }]}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />
      </Animated.View>

      {preview ? (
        <View
          pointerEvents="none"
          style={[
            styles.highlightedBubble,
            isRight ? styles.highlightedMine : styles.highlightedTheirs,
            anchorRect
              ? {
                  position: 'absolute',
                  top: anchorRect.y,
                  left: anchorRect.x,
                  width: anchorRect.width,
                  minHeight: anchorRect.height,
                }
              : {
                  position: 'absolute',
                  top: rectTop,
                  ...(isRight ? { right: 16 } : { left: 16 }),
                  maxWidth: '82%',
                },
          ]}
        >
          {author ? <Text style={styles.highlightedAuthor}>{author}</Text> : null}
          {quote ? (
            <View
              style={[
                styles.replyQuoteBox,
                isRight ? styles.replyQuoteMine : styles.replyQuoteTheirs,
              ]}
            >
              <Text
                style={[
                  styles.replyQuoteText,
                  isRight && styles.replyQuoteTextMine,
                ]}
                numberOfLines={2}
              >
                {quote}
              </Text>
            </View>
          ) : null}
          <Text
            style={[
              styles.highlightedText,
              isRight && styles.highlightedTextMine,
            ]}
          >
            {preview}
          </Text>
          {time ? (
            <Text
              style={[
                styles.highlightedTime,
                isRight && styles.highlightedTimeMine,
              ]}
            >
              {time}
            </Text>
          ) : null}
        </View>
      ) : null}

      <Animated.View
        style={[
          styles.menuCard,
          {
            top: menuTop,
            ...menuHorizontalStyle,
            opacity: anim,
            transform: [{ scale: menuScale }],
          },
        ]}
      >
        {actions.map((act, idx) => (
          <Pressable
            key={act.label}
            style={({ pressed }) => [
              styles.actionRow,
              idx < actions.length - 1 && styles.actionBorder,
              pressed && (act.danger ? styles.actionDangerPressed : styles.actionPressed),
            ]}
            onPress={() => {
              onClose();
              act.onPress();
            }}
          >
            <Text
              style={[
                styles.actionLabel,
                act.danger && styles.actionDanger,
              ]}
            >
              {act.label}
            </Text>
          </Pressable>
        ))}
      </Animated.View>
    </View>
  );
}

function createStyles(COLORS: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 200,
  },
  backdropWrap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: isDark ? 'rgba(0, 0, 0, 0.58)' : 'rgba(232, 238, 231, 0.58)',
  },
  backdrop: {
    flex: 1,
  },
  highlightedBubble: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    shadowColor: '#000',
    shadowOpacity: 0.24,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
  },
  highlightedMine: {
    backgroundColor: COLORS.primary,
  },
  highlightedTheirs: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  highlightedText: {
    fontSize: 13.5,
    color: COLORS.text,
    textAlign: 'right',
    lineHeight: 19,
  },
  highlightedTextMine: {
    color: '#FFFFFF',
  },
  highlightedAuthor: {
    fontSize: 11.5,
    fontWeight: '700',
    color: COLORS.primary,
    textAlign: 'right',
    marginBottom: 2,
  },
  highlightedTime: {
    fontSize: 10,
    color: COLORS.muted,
    textAlign: 'left',
    marginTop: 3,
  },
  highlightedTimeMine: {
    color: '#D5E3DC',
  },
  replyQuoteBox: {
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginBottom: 6,
    borderRightWidth: 3,
  },
  replyQuoteMine: {
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderRightColor: '#A7F3D0',
  },
  replyQuoteTheirs: {
    backgroundColor: COLORS.quoteBg,
    borderRightColor: COLORS.primary,
  },
  replyQuoteText: {
    fontSize: 12,
    color: COLORS.primary,
    textAlign: 'right',
    lineHeight: 17,
  },
  replyQuoteTextMine: {
    color: '#D1FAE5',
  },
  menuCard: {
    position: 'absolute',
    width: 215,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 10,
  },
  actionRow: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'flex-end',
  },
  actionPressed: {
    backgroundColor: COLORS.bg,
  },
  actionDangerPressed: {
    backgroundColor: COLORS.dangerBg,
  },
  actionBorder: {
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  actionLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  actionDanger: {
    color: COLORS.dangerText,
  },
});
}
