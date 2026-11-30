import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  statusSurface: 'rgba(213, 197, 178, 0.22)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function ProfileScreen({
  isGuest,
  onNavigateToCreateAccount,
  onNavigateToSignIn,
  onReturnToWelcome,
}) {
  return (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={styles.container}>
        <Text style={styles.eyebrow}>ACCOUNT & PREFERENCES</Text>
        <Text style={styles.title}>Profile</Text>

        <View style={styles.statusBlock}>
          <Text style={styles.statusLabel}>
            {isGuest ? 'GUEST MODE ACTIVE' : 'SESSION STATUS'}
          </Text>
          <Text style={styles.statusTitle}>
            {isGuest ? 'Browsing as a Guest' : 'StyleStudio Member'}
          </Text>
          <Text style={styles.statusBody}>
            {isGuest
              ? 'You are exploring StyleStudio in temporary guest mode. Create an account or sign in to save your wardrobe and outfits.'
              : 'Your personal profile settings will appear here.'}
          </Text>
        </View>

        <View style={styles.divider} />

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create Account"
            onPress={onNavigateToCreateAccount}
            style={({ pressed }) => [
              styles.buttonBase,
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>Create Account</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Sign In"
            onPress={onNavigateToSignIn}
            style={({ pressed }) => [
              styles.buttonBase,
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Sign In</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Exit Guest Mode and Return to Welcome Screen"
            onPress={onReturnToWelcome}
            style={({ pressed }) => [
              styles.exitButton,
              pressed && styles.exitButtonPressed,
            ]}
          >
            <Text style={styles.exitButtonText}>
              Exit Guest Mode & Return to Welcome
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 26,
    paddingTop: 18,
    paddingBottom: 28,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  eyebrow: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 2.2,
    color: COLORS.espresso,
    marginBottom: 8,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 32,
    lineHeight: 38,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  statusBlock: {
    marginTop: 20,
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.statusSurface,
  },
  statusLabel: {
    fontSize: 10.5,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  statusTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 6,
  },
  statusBody: {
    fontSize: 13.5,
    lineHeight: 21,
    color: COLORS.espresso,
  },
  divider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 26,
  },
  actions: {
    gap: 12,
  },
  buttonBase: {
    width: '100%',
    height: 52,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryButton: {
    backgroundColor: COLORS.burgundy,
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
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1.25,
    borderColor: COLORS.espresso,
  },
  secondaryButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  secondaryButtonText: {
    color: COLORS.espresso,
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.8,
  },
  exitButton: {
    width: '100%',
    height: 44,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  exitButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  exitButtonText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
    textDecorationLine: 'underline',
  },
});
