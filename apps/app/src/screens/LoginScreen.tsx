import React, { useEffect, useMemo, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { appFetch, UserContextResponse } from '../api';
import { AppIcon } from '../components/AppIcon';
import { ThemeColors, useAppTheme } from '../theme';

type AuthMode = 'login' | 'activate';

export function LoginScreen({
  onAuthenticated,
  notice,
}: {
  onAuthenticated: (data: UserContextResponse, token?: string) => void;
  notice?: string;
}) {
  const { isDark, colors, sharedStyles, toggleTheme } = useAppTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [error, setError] = useState(notice || '');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (notice) {
      setError(notice);
    }
  }, [notice]);

  async function handleLogin() {
    setError('');
    setBusy(true);
    try {
      const data = await appFetch<UserContextResponse>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      onAuthenticated(data, data.accessToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فشل تسجيل الدخول');
    } finally {
      setBusy(false);
    }
  }

  async function handleActivateParent() {
    setError('');
    setBusy(true);
    try {
      const data = await appFetch<UserContextResponse>('/auth/activate-parent', {
        method: 'POST',
        body: JSON.stringify({ inviteCode, username, password, fullName }),
      });
      onAuthenticated(data, data.accessToken);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'فشل تفعيل الحساب');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.authContainer}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.topActions}>
          <TouchableOpacity
            style={styles.themeBtn}
            onPress={toggleTheme}
            accessibilityLabel="Toggle dark mode"
          >
            <AppIcon
              name={isDark ? 'sun' : 'moon'}
              color={isDark ? '#FBBF24' : colors.text}
              size={16}
            />
            <Text style={styles.themeBtnText}>
              {isDark ? 'الوضع الفاتح' : 'الوضع الداكن'}
            </Text>
          </TouchableOpacity>
        </View>
        <View style={styles.authCard}>
          <View style={styles.authHeader}>
            <View style={styles.brandMark} />
            <Text style={styles.title}>بوابة المدرسة والتواصل</Text>
            <Text style={styles.subtitle}>لولي الأمر والطالب والمعلم</Text>
          </View>

          <View style={styles.switchRow}>
            <TouchableOpacity
              style={[styles.switchBtn, authMode === 'login' && styles.switchBtnActive]}
              onPress={() => {
                setAuthMode('login');
                setError('');
              }}
            >
              <Text style={[styles.switchText, authMode === 'login' && styles.switchTextActive]}>
                تسجيل الدخول
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.switchBtn, authMode === 'activate' && styles.switchBtnActive]}
              onPress={() => {
                setAuthMode('activate');
                setError('');
              }}
            >
              <Text
                style={[styles.switchText, authMode === 'activate' && styles.switchTextActive]}
              >
                تفعيل ولي أمر بكود
              </Text>
            </TouchableOpacity>
          </View>

          {error ? <Text style={sharedStyles.errorBox}>{error}</Text> : null}

          {authMode === 'activate' && (
            <>
              <TextInput
                style={sharedStyles.input}
                placeholder="كود ربط الطالب (مثال: PAR-1010)"
                placeholderTextColor={colors.muted}
                value={inviteCode}
                onChangeText={setInviteCode}
              />
              <TextInput
                style={sharedStyles.input}
                placeholder="الاسم الكامل لولي الأمر"
                placeholderTextColor={colors.muted}
                value={fullName}
                onChangeText={setFullName}
              />
            </>
          )}

          <TextInput
            style={sharedStyles.input}
            placeholder="اسم المستخدم"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            value={username}
            onChangeText={setUsername}
          />
          <TextInput
            style={sharedStyles.input}
            placeholder="كلمة المرور"
            placeholderTextColor={colors.muted}
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />

          <TouchableOpacity
            style={sharedStyles.primaryBtn}
            disabled={busy}
            onPress={authMode === 'login' ? handleLogin : handleActivateParent}
          >
            <Text style={sharedStyles.primaryBtnText}>
              {busy
                ? 'جاري التحقق...'
                : authMode === 'login'
                  ? 'دخول'
                  : 'تفعيل الحساب والدخول'}
            </Text>
          </TouchableOpacity>

          {authMode === 'login' && (
            <View style={styles.demoBox}>
              <Text style={styles.demoLabel}>تعبئة سريعة لحسابات التجربة:</Text>
              <View style={styles.demoRow}>
                <TouchableOpacity
                  style={styles.demoBtn}
                  onPress={() => {
                    setUsername('noor_stu101');
                    setPassword('123456');
                  }}
                >
                  <Text style={styles.demoBtnTitle}>طالب</Text>
                  <Text style={styles.demoBtnSub}>noor_stu101</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.demoBtn}
                  onPress={() => {
                    setUsername('khaled_math');
                    setPassword('123456');
                  }}
                >
                  <Text style={styles.demoBtnTitle}>معلم</Text>
                  <Text style={styles.demoBtnSub}>khaled_math</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.demoBtn}
                  onPress={() => {
                    setUsername('abu_ahmed');
                    setPassword('123456');
                  }}
                >
                  <Text style={styles.demoBtnTitle}>ولي أمر</Text>
                  <Text style={styles.demoBtnSub}>abu_ahmed</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function createStyles(COLORS: ThemeColors) {
  return StyleSheet.create({
  authContainer: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 16,
  },
  topActions: {
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  themeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
  },
  themeBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  authCard: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 16,
    padding: 20,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 10,
    elevation: 2,
  },
  authHeader: {
    alignItems: 'center',
    marginBottom: 16,
  },
  brandMark: {
    width: 14,
    height: 14,
    borderRadius: 3,
    backgroundColor: COLORS.primary,
    marginBottom: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    fontSize: 12,
    color: COLORS.muted,
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row-reverse',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    marginBottom: 14,
    overflow: 'hidden',
  },
  switchBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: COLORS.bg,
  },
  switchBtnActive: {
    backgroundColor: COLORS.selected,
  },
  switchText: {
    fontSize: 12,
    color: COLORS.muted,
    fontWeight: '600',
  },
  switchTextActive: {
    color: COLORS.primary,
  },
  demoBox: {
    marginTop: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  demoLabel: {
    fontSize: 11,
    color: COLORS.muted,
    textAlign: 'right',
    marginBottom: 8,
  },
  demoRow: {
    flexDirection: 'row-reverse',
    gap: 8,
  },
  demoBtn: {
    flex: 1,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  demoBtnTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  demoBtnSub: {
    fontSize: 10,
    color: COLORS.muted,
    marginTop: 2,
  },
});
}
