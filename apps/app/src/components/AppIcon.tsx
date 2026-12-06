import React from 'react';
import { View } from 'react-native';

export type AppIconName =
  | 'menu'
  | 'groups'
  | 'academic'
  | 'chat'
  | 'notifications'
  | 'profile'
  | 'logout'
  | 'close'
  | 'back'
  | 'refresh'
  | 'send'
  | 'reply'
  | 'pin'
  | 'sun'
  | 'moon';

export function AppIcon({
  name,
  color = '#222824',
  size = 18,
}: {
  name: AppIconName;
  color?: string;
  size?: number;
}) {
  const stroke = Math.max(1.5, Math.round(size * 0.095 * 10) / 10);

  if (name === 'menu') {
    return (
      <View
        style={{
          width: size,
          height: size,
          justifyContent: 'center',
          alignItems: 'center',
          gap: 3.5,
        }}
      >
        <View style={{ width: size * 0.78, height: stroke, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: size * 0.78, height: stroke, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: size * 0.78, height: stroke, backgroundColor: color, borderRadius: 1 }} />
      </View>
    );
  }

  if (name === 'close') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            position: 'absolute',
            width: size * 0.78,
            height: stroke,
            backgroundColor: color,
            borderRadius: 1,
            transform: [{ rotate: '45deg' }],
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: size * 0.78,
            height: stroke,
            backgroundColor: color,
            borderRadius: 1,
            transform: [{ rotate: '-45deg' }],
          }}
        />
      </View>
    );
  }

  if (name === 'groups') {
    return (
      <View
        style={{
          width: size,
          height: size,
          borderWidth: stroke,
          borderColor: color,
          borderRadius: 4,
          justifyContent: 'space-evenly',
          paddingHorizontal: 3,
          paddingVertical: 3,
        }}
      >
        <View style={{ width: '100%', height: stroke, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ width: '70%', height: stroke, backgroundColor: color, borderRadius: 1, alignSelf: 'flex-end' }} />
      </View>
    );
  }

  if (name === 'academic') {
    const box = size * 0.36;
    return (
      <View
        style={{
          width: size,
          height: size,
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignContent: 'space-between',
          padding: 1.5,
        }}
      >
        <View style={{ width: box, height: box, borderWidth: stroke, borderColor: color, borderRadius: 2 }} />
        <View style={{ width: box, height: box, borderWidth: stroke, borderColor: color, borderRadius: 2 }} />
        <View style={{ width: box, height: box, borderWidth: stroke, borderColor: color, borderRadius: 2 }} />
        <View style={{ width: box, height: box, borderWidth: stroke, borderColor: color, borderRadius: 2 }} />
      </View>
    );
  }

  if (name === 'chat') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.88,
            height: size * 0.78,
            borderWidth: stroke,
            borderColor: color,
            borderRadius: 5,
            borderBottomRightRadius: 1,
            justifyContent: 'center',
            alignItems: 'center',
            gap: 2,
          }}
        >
          <View style={{ width: size * 0.45, height: stroke, backgroundColor: color, borderRadius: 1 }} />
        </View>
      </View>
    );
  }

  if (name === 'notifications') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.62,
            height: size * 0.56,
            borderWidth: stroke,
            borderColor: color,
            borderTopLeftRadius: size * 0.35,
            borderTopRightRadius: size * 0.35,
            borderBottomWidth: 0,
          }}
        />
        <View style={{ width: size * 0.82, height: stroke, backgroundColor: color, borderRadius: 1 }} />
        <View
          style={{
            width: size * 0.22,
            height: stroke,
            backgroundColor: color,
            borderRadius: 2,
            marginTop: 1.5,
          }}
        />
      </View>
    );
  }

  if (name === 'profile') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', gap: 1.5 }}>
        <View
          style={{
            width: size * 0.38,
            height: size * 0.38,
            borderRadius: size * 0.2,
            borderWidth: stroke,
            borderColor: color,
          }}
        />
        <View
          style={{
            width: size * 0.72,
            height: size * 0.34,
            borderTopLeftRadius: size * 0.36,
            borderTopRightRadius: size * 0.36,
            borderWidth: stroke,
            borderBottomWidth: 0,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  if (name === 'back') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.42,
            height: size * 0.42,
            borderTopWidth: stroke,
            borderRightWidth: stroke,
            borderColor: color,
            transform: [{ rotate: '45deg' }],
            marginLeft: -size * 0.1,
          }}
        />
      </View>
    );
  }

  if (name === 'refresh') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.72,
            height: size * 0.72,
            borderRadius: size * 0.36,
            borderWidth: stroke,
            borderColor: color,
            borderTopColor: 'transparent',
          }}
        />
      </View>
    );
  }

  if (name === 'send') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.42,
            height: size * 0.42,
            borderTopWidth: stroke + 0.3,
            borderLeftWidth: stroke + 0.3,
            borderColor: color,
            transform: [{ rotate: '45deg' }],
            marginTop: size * 0.14,
          }}
        />
        <View
          style={{
            position: 'absolute',
            width: stroke + 0.3,
            height: size * 0.56,
            backgroundColor: color,
            borderRadius: 1,
            top: size * 0.24,
          }}
        />
      </View>
    );
  }

  if (name === 'reply') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.36,
            height: size * 0.36,
            borderTopWidth: stroke + 0.3,
            borderLeftWidth: stroke + 0.3,
            borderColor: color,
            transform: [{ rotate: '-45deg' }],
            position: 'absolute',
            left: size * 0.18,
            top: size * 0.2,
          }}
        />
        <View
          style={{
            width: size * 0.56,
            height: size * 0.38,
            borderTopWidth: stroke + 0.3,
            borderRightWidth: stroke + 0.3,
            borderColor: color,
            borderTopRightRadius: size * 0.2,
            position: 'absolute',
            right: size * 0.16,
            top: size * 0.36,
          }}
        />
      </View>
    );
  }

  if (name === 'pin') {
    return (
      <View
        style={{
          width: size,
          height: size,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [{ rotate: '45deg' }],
        }}
      >
        <View
          style={{
            width: size * 0.44,
            height: size * 0.16,
            backgroundColor: color,
            borderRadius: 1,
          }}
        />
        <View
          style={{
            width: size * 0.28,
            height: size * 0.34,
            backgroundColor: color,
          }}
        />
        <View
          style={{
            width: size * 0.56,
            height: size * 0.14,
            backgroundColor: color,
            borderRadius: 1,
          }}
        />
        <View
          style={{
            width: stroke,
            height: size * 0.32,
            backgroundColor: color,
            borderRadius: 1,
          }}
        />
      </View>
    );
  }

  if (name === 'sun') {
    const core = size * 0.44;
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: core,
            height: core,
            borderRadius: core / 2,
            borderWidth: stroke,
            borderColor: color,
          }}
        />
        <View style={{ position: 'absolute', top: 1, width: stroke, height: size * 0.14, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ position: 'absolute', bottom: 1, width: stroke, height: size * 0.14, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ position: 'absolute', left: 1, width: size * 0.14, height: stroke, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ position: 'absolute', right: 1, width: size * 0.14, height: stroke, backgroundColor: color, borderRadius: 1 }} />
      </View>
    );
  }

  if (name === 'moon') {
    return (
      <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
        <View
          style={{
            width: size * 0.66,
            height: size * 0.66,
            borderRadius: size * 0.33,
            borderWidth: stroke,
            borderColor: color,
            borderRightColor: 'transparent',
            transform: [{ rotate: '-35deg' }],
          }}
        />
      </View>
    );
  }

  // logout
  return (
    <View style={{ width: size, height: size, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: size * 0.45,
          height: size * 0.78,
          borderWidth: stroke,
          borderColor: color,
          borderRightWidth: 0,
          borderTopLeftRadius: 3,
          borderBottomLeftRadius: 3,
        }}
      />
      <View style={{ width: size * 0.38, height: stroke, backgroundColor: color, marginLeft: -2 }} />
    </View>
  );
}
