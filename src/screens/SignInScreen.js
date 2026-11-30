import { useRef, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  placeholder: 'rgba(96, 70, 56, 0.48)',
  inputFill: 'rgba(255, 255, 255, 0.35)',
  noticeFill: 'rgba(213, 197, 178, 0.25)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function SignInScreen({ onBack, onNavigateToCreateAccount }) {
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [focusedField, setFocusedField] = useState(null);
  const [errors, setErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState('');

  const passwordRef = useRef(null);

  const topInset =
    Platform.OS === 'android'
      ? (RNStatusBar.currentHeight || 24) + 16
      : isCompactScreen
        ? 46
        : 58;

  const bottomSafeInset = Platform.OS === 'ios' ? 36 : 24;

  const clearFieldError = (field) => {
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
    if (statusMessage) {
      setStatusMessage('');
    }
  };

  const handleSubmit = () => {
    const nextErrors = {};
    const trimmedIdentifier = identifier.trim();

    if (!trimmedIdentifier) {
      nextErrors.identifier = 'Please enter your username or email.';
    }

    if (!password) {
      nextErrors.password = 'Please enter your password.';
    }

    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      setStatusMessage('');
      return;
    }

    setStatusMessage(
      'Preview mode: Sign in is not connected to a backend yet.'
    );
  };

  const handleForgotPassword = () => {
    setErrors({});
    setStatusMessage(
      'Preview mode: Password reset is not connected to a backend yet.'
    );
  };

  return (
    <View style={styles.root}>
      <StatusBar style="dark" translucent backgroundColor="transparent" />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={[
            styles.scrollContent,
            { paddingTop: topInset, paddingBottom: bottomSafeInset },
          ]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.container}>
            {/* Top Bar: Back Arrow + Small Brand Wordmark */}
            <View style={styles.topBar}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Back to Welcome Screen"
                onPress={onBack}
                hitSlop={10}
                style={({ pressed }) => [
                  styles.backButton,
                  pressed && styles.backButtonPressed,
                ]}
              >
                <Text style={styles.backArrow}>←</Text>
              </Pressable>

              <Text style={styles.topBrand}>STYLE STUDIO</Text>

              <View style={styles.topBarSpacer} />
            </View>

            {/* Editorial Heading & Subtitle */}
            <View style={styles.headerBlock}>
              <Text
                style={[
                  styles.title,
                  isCompactScreen && styles.titleCompact,
                ]}
              >
                Welcome Back.
              </Text>
              <Text style={styles.subtitle}>
                Your style journey continues here.
              </Text>
            </View>

            {/* Form Fields */}
            <View style={styles.form}>
              {/* 1. Username or Email */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Username or Email</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    focusedField === 'identifier' && styles.inputWrapperFocused,
                    errors.identifier && styles.inputWrapperError,
                  ]}
                >
                  <TextInput
                    style={styles.input}
                    value={identifier}
                    onChangeText={(text) => {
                      setIdentifier(text);
                      clearFieldError('identifier');
                    }}
                    onFocus={() => setFocusedField('identifier')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your username or email"
                    placeholderTextColor={COLORS.placeholder}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="username"
                    returnKeyType="next"
                    onSubmitEditing={() => passwordRef.current?.focus()}
                  />
                </View>
                {errors.identifier ? (
                  <Text style={styles.errorText}>{errors.identifier}</Text>
                ) : null}
              </View>

              {/* 2. Password */}
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Password</Text>
                <View
                  style={[
                    styles.inputWrapper,
                    focusedField === 'password' && styles.inputWrapperFocused,
                    errors.password && styles.inputWrapperError,
                  ]}
                >
                  <TextInput
                    ref={passwordRef}
                    style={styles.input}
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      clearFieldError('password');
                    }}
                    onFocus={() => setFocusedField('password')}
                    onBlur={() => setFocusedField(null)}
                    placeholder="Enter your password"
                    placeholderTextColor={COLORS.placeholder}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    textContentType="password"
                    returnKeyType="done"
                    onSubmitEditing={handleSubmit}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      showPassword ? 'Hide password' : 'Show password'
                    }
                    onPress={() => setShowPassword((prev) => !prev)}
                    hitSlop={8}
                    style={styles.toggleButton}
                  >
                    <Text style={styles.toggleText}>
                      {showPassword ? 'Hide' : 'Show'}
                    </Text>
                  </Pressable>
                </View>
                {errors.password ? (
                  <Text style={styles.errorText}>{errors.password}</Text>
                ) : null}
              </View>

              <View style={styles.forgotRow}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Forgot Password"
                  onPress={handleForgotPassword}
                  hitSlop={8}
                >
                  <Text style={styles.forgotLink}>Forgot Password?</Text>
                </Pressable>
              </View>
            </View>

            {/* Temporary Preview Notice */}
            {statusMessage ? (
              <View style={styles.noticeBox}>
                <Text style={styles.noticeText}>{statusMessage}</Text>
              </View>
            ) : null}

            {/* Bottom Action Section */}
            <View style={styles.footer}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Sign In"
                onPress={handleSubmit}
                style={({ pressed }) => [
                  styles.primaryButton,
                  pressed && styles.primaryButtonPressed,
                ]}
              >
                <Text style={styles.primaryButtonText}>Sign In</Text>
              </Pressable>

              <View style={styles.createAccountRow}>
                <Text style={styles.createAccountPrompt}>
                  Don't have an account?{' '}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Create Account"
                  onPress={onNavigateToCreateAccount}
                  hitSlop={8}
                >
                  <Text style={styles.createAccountLink}>Create Account</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 26,
  },
  container: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  backButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backArrow: {
    fontSize: 22,
    lineHeight: 24,
    color: COLORS.charcoal,
  },
  topBrand: {
    fontFamily: SERIF_FONT,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 3.5,
    color: COLORS.espresso,
  },
  topBarSpacer: {
    width: 30,
  },
  headerBlock: {
    marginBottom: 28,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    letterSpacing: -0.3,
    color: COLORS.charcoal,
  },
  titleCompact: {
    fontSize: 28,
    lineHeight: 34,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
    letterSpacing: 0.15,
  },
  form: {
    gap: 18,
  },
  fieldGroup: {
    width: '100%',
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.4,
    color: COLORS.espresso,
    marginBottom: 7,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 50,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.inputFill,
    paddingHorizontal: 14,
  },
  inputWrapperFocused: {
    borderColor: COLORS.espresso,
  },
  inputWrapperError: {
    borderColor: COLORS.burgundy,
  },
  input: {
    flex: 1,
    fontSize: 15,
    color: COLORS.charcoal,
    paddingVertical: 0,
  },
  toggleButton: {
    paddingLeft: 12,
    paddingVertical: 6,
  },
  toggleText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  errorText: {
    fontSize: 12.5,
    lineHeight: 17,
    color: COLORS.burgundy,
    marginTop: 5,
  },
  forgotRow: {
    alignItems: 'flex-end',
    marginTop: -6,
  },
  forgotLink: {
    fontSize: 13.5,
    fontWeight: '500',
    color: COLORS.espresso,
    letterSpacing: 0.2,
  },
  noticeBox: {
    marginTop: 20,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.noticeFill,
  },
  noticeText: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
  },
  footer: {
    marginTop: 28,
  },
  primaryButton: {
    width: '100%',
    height: 52,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryButtonText: {
    color: COLORS.ivory,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  createAccountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  createAccountPrompt: {
    fontSize: 14,
    color: COLORS.espresso,
  },
  createAccountLink: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.burgundy,
    textDecorationLine: 'underline',
  },
});
