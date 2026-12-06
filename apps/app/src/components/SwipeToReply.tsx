import React, { useMemo, useRef } from 'react';
import {
  Animated,
  PanResponder,
  Platform,
  StyleSheet,
  View,
} from 'react-native';
import { ThemeColors, useAppTheme } from '../theme';
import { AppIcon } from './AppIcon';

const TRIGGER_THRESHOLD = 46;
const MAX_DRAG = 68;

export function SwipeToReply({
  enabled = true,
  onReply,
  children,
}: {
  enabled?: boolean;
  onReply: () => void;
  children: React.ReactNode;
}) {
  const { colors } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const translateX = useRef(new Animated.Value(0)).current;
  const triggered = useRef(false);
  const onReplyRef = useRef(onReply);
  onReplyRef.current = onReply;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_evt, g) =>
        enabledRef.current &&
        Math.abs(g.dx) > 8 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onMoveShouldSetPanResponderCapture: (_evt, g) =>
        enabledRef.current &&
        Math.abs(g.dx) > 8 &&
        Math.abs(g.dx) > Math.abs(g.dy) * 1.2,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        triggered.current = false;
      },
      onPanResponderMove: (_evt, g) => {
        if (!enabledRef.current) return;
        const clamped = Math.max(-MAX_DRAG, Math.min(MAX_DRAG, g.dx));
        translateX.setValue(clamped);
        if (!triggered.current && Math.abs(clamped) >= TRIGGER_THRESHOLD) {
          triggered.current = true;
        }
      },
      onPanResponderRelease: () => {
        if (triggered.current && enabledRef.current) {
          onReplyRef.current();
        }
        triggered.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
          bounciness: 6,
        }).start();
      },
      onPanResponderTerminate: () => {
        triggered.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: Platform.OS !== 'web',
        }).start();
      },
    }),
  ).current;

  const indicatorOpacity = translateX.interpolate({
    inputRange: [-TRIGGER_THRESHOLD, -14, 0, 14, TRIGGER_THRESHOLD],
    outputRange: [1, 0.25, 0, 0.25, 1],
    extrapolate: 'clamp',
  });

  if (!enabled) {
    return <>{children}</>;
  }

  return (
    <View style={styles.wrap}>
      <Animated.View
        pointerEvents="none"
        style={[styles.replyIconWrap, { opacity: indicatorOpacity }]}
      >
        <View style={styles.replyIconCircle}>
          <AppIcon name="reply" size={16} color="#FFFFFF" />
        </View>
      </Animated.View>
      <Animated.View
        {...panResponder.panHandlers}
        style={{ transform: [{ translateX }] }}
      >
        {children}
      </Animated.View>
    </View>
  );
}

function createStyles(COLORS: ThemeColors) {
  return StyleSheet.create({
  wrap: {
    position: 'relative',
    justifyContent: 'center',
  },
  replyIconWrap: {
    position: 'absolute',
    left: 6,
    right: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  replyIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
}
