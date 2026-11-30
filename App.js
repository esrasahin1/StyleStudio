import { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import {
  ImageBackground,
  Platform,
  Pressable,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import MainTabShell from './src/navigation/MainTabShell';
import CreateAccountScreen from './src/screens/CreateAccountScreen';
import SignInScreen from './src/screens/SignInScreen';

const WELCOME_IMAGE = require('./assets/welcome-wardrobe-clean.jpg');

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  uniformIvoryOverlay: 'rgba(245, 240, 232, 0.65)',
  actionsPanelFill: 'rgba(245, 240, 232, 0.70)',
  actionsPanelBorder: 'rgba(213, 197, 178, 0.70)',
  secondaryFill: 'rgba(245, 240, 232, 0.22)',
  pressedTint: 'rgba(245, 240, 232, 0.45)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

export default function App() {
  const [currentScreen, setCurrentScreen] = useState('welcome');
  const [isGuest, setIsGuest] = useState(false);
  const [activeTab, setActiveTab] = useState('discover');
  const [authReturnScreen, setAuthReturnScreen] = useState('welcome');
  const { width, height } = useWindowDimensions();
  const isCompactScreen = width < 360 || height < 720;
  const needsScroll = height < 660;

  const topInset =
    Platform.OS === 'android'
      ? (RNStatusBar.currentHeight || 24) + 18
      : isCompactScreen
        ? 48
        : 62;

  const bottomSafeInset = Platform.OS === 'ios' ? 36 : 24;
  const wallBottomOffset = isCompactScreen
    ? 16
    : Math.max(20, Math.round(height * 0.025));

  // Compute the visible open wall span between the left wall corner (~15.5%)
  // and the wardrobe's left edge (~53.0%) under resizeMode="cover" (9:16 photo).
  const renderedImgWidth = Math.max(width, height * (9 / 16));
  const cropX = (renderedImgWidth - width) / 2;
  const wallCornerX = renderedImgWidth * 0.155 - cropX;
  const wardrobeEdgeX = renderedImgWidth * 0.53 - cropX;
  const containerPadX = 26;
  const wallLeftInset = Math.max(16, Math.round(wallCornerX + 14 - containerPadX));
  const wallAvailableWidth = Math.max(
    144,
    Math.min(184, Math.round(wardrobeEdgeX - 10 - (containerPadX + wallLeftInset)))
  );

  const handleEnterGuestMode = () => {
    setIsGuest(true);
    setActiveTab('discover');
    setCurrentScreen('main');
  };

  const handleExitGuestMode = () => {
    setIsGuest(false);
    setActiveTab('discover');
    setCurrentScreen('welcome');
  };

  const openCreateAccount = (returnTarget) => {
    setAuthReturnScreen(returnTarget);
    setCurrentScreen('createAccount');
  };

  const openSignIn = (returnTarget) => {
    setAuthReturnScreen(returnTarget);
    setCurrentScreen('signIn');
  };

  if (currentScreen === 'main') {
    return (
      <MainTabShell
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        isGuest={isGuest}
        onNavigateToCreateAccount={() => openCreateAccount('main')}
        onNavigateToSignIn={() => openSignIn('main')}
        onReturnToWelcome={handleExitGuestMode}
      />
    );
  }

  if (currentScreen === 'createAccount') {
    return (
      <CreateAccountScreen
        onBack={() => setCurrentScreen(authReturnScreen)}
        onNavigateToSignIn={() => setCurrentScreen('signIn')}
      />
    );
  }

  if (currentScreen === 'signIn') {
    return (
      <SignInScreen
        onBack={() => setCurrentScreen(authReturnScreen)}
        onNavigateToCreateAccount={() => setCurrentScreen('createAccount')}
      />
    );
  }

  const screenLayout = (
    <View
      style={[
        styles.overlayContainer,
        { paddingTop: topInset, paddingBottom: bottomSafeInset },
      ]}
    >
      {/* 1. Primary Visual Focus: Editorial Brand Masthead */}
      <View style={styles.header}>
        <Text
          style={[
            styles.brandMark,
            isCompactScreen && styles.brandMarkCompact,
          ]}
        >
          STYLE STUDIO
        </Text>
        <View style={styles.brandRule} />
      </View>

      {/* 2, 3 & 4. Staggered Heading, Short Slogan, and Description Centered in Open Wall Space */}
      <View
        style={[
          styles.wallTextZone,
          {
            paddingLeft: wallLeftInset,
            paddingBottom: wallBottomOffset,
          },
        ]}
      >
        <View style={[styles.copyBlock, { width: wallAvailableWidth }]}>
          <View style={styles.headingBlock}>
            <Text
              style={[
                styles.heading,
                styles.headingFirstLine,
                isCompactScreen && styles.headingCompact,
                isCompactScreen && styles.headingFirstLineCompact,
              ]}
            >
              Your Style.
            </Text>
            <Text
              style={[
                styles.heading,
                styles.headingSecondLine,
                isCompactScreen && styles.headingCompact,
                isCompactScreen && styles.headingSecondLineCompact,
              ]}
            >
              Your Story.
            </Text>
          </View>

          <Text
            style={[
              styles.subtitle,
              isCompactScreen && styles.subtitleCompact,
            ]}
          >
            A wardrobe that thinks with you.
          </Text>

          <Text
            style={[
              styles.description,
              isCompactScreen && styles.descriptionCompact,
            ]}
          >
            Bring your wardrobe together, discover new ways to style what you
            own, and find inspiration for every day.
          </Text>
        </View>
      </View>

      {/* Preserved Bottom Action Buttons Container */}
      <View style={styles.bottomSection}>
        <View style={styles.actionsBlock}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Create Account"
            onPress={() => openCreateAccount('welcome')}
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
            onPress={() => openSignIn('welcome')}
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
            accessibilityLabel="Try as Guest"
            onPress={handleEnterGuestMode}
            style={({ pressed }) => [
              styles.guestButton,
              pressed && styles.guestButtonPressed,
            ]}
          >
            <Text style={styles.guestButtonText}>Try as Guest</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.root}>
      <StatusBar style="dark" translucent backgroundColor="transparent" />

      <ImageBackground
        source={WELCOME_IMAGE}
        style={styles.background}
        imageStyle={styles.backgroundImage}
        resizeMode="cover"
        accessibilityLabel="StyleStudio luxury fashion editorial background"
      >
        {/* Single Uniform 65% Warm Ivory Overlay Across the Entire Image */}
        <View pointerEvents="none" style={styles.uniformOverlay} />

        {needsScroll ? (
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            bounces={false}
            showsVerticalScrollIndicator={false}
          >
            {screenLayout}
          </ScrollView>
        ) : (
          screenLayout
        )}
      </ImageBackground>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.ivory,
  },
  background: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  backgroundImage: {
    width: '100%',
    height: '100%',
  },
  uniformOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: COLORS.uniformIvoryOverlay,
  },
  scrollContent: {
    flexGrow: 1,
  },
  overlayContainer: {
    flex: 1,
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 26,
    justifyContent: 'space-between',
  },
  header: {
    alignItems: 'center',
    paddingTop: 11,
  },
  brandMark: {
    fontFamily: SERIF_FONT,
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '600',
    letterSpacing: 6.5,
    color: COLORS.charcoal,
  },
  brandMarkCompact: {
    fontSize: 25,
    lineHeight: 30,
    letterSpacing: 5,
  },
  brandRule: {
    width: 48,
    height: 1,
    backgroundColor: COLORS.espresso,
    opacity: 0.65,
    marginTop: 12,
  },
  wallTextZone: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  copyBlock: {
    alignItems: 'center',
  },
  headingBlock: {
    width: '100%',
    alignItems: 'center',
  },
  heading: {
    fontFamily: SERIF_FONT,
    fontSize: 25,
    lineHeight: 32,
    fontWeight: '400',
    letterSpacing: 0.2,
    color: COLORS.charcoal,
  },
  headingCompact: {
    fontSize: 21,
    lineHeight: 27,
  },
  headingFirstLine: {
    transform: [{ translateX: -12 }],
  },
  headingFirstLineCompact: {
    transform: [{ translateX: -9 }],
  },
  headingSecondLine: {
    transform: [{ translateX: 12 }],
    marginTop: 7,
  },
  headingSecondLineCompact: {
    transform: [{ translateX: 9 }],
    marginTop: 5,
  },
  subtitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontWeight: '600',
    letterSpacing: 0.2,
    color: COLORS.espresso,
    textAlign: 'center',
    marginTop: 14,
  },
  subtitleCompact: {
    fontSize: 13.5,
    lineHeight: 19,
    marginTop: 10,
  },
  description: {
    fontSize: 13.5,
    lineHeight: 21,
    fontWeight: '400',
    letterSpacing: 0.2,
    color: COLORS.charcoal,
    opacity: 0.88,
    textAlign: 'center',
    marginTop: 8,
  },
  descriptionCompact: {
    fontSize: 12.5,
    lineHeight: 19.5,
    marginTop: 7,
  },
  bottomSection: {
    width: '100%',
  },
  actionsBlock: {
    width: '100%',
    gap: 11,
    backgroundColor: COLORS.actionsPanelFill,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.actionsPanelBorder,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 12,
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
    backgroundColor: COLORS.secondaryFill,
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
  guestButton: {
    width: '100%',
    height: 44,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  guestButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  guestButtonText: {
    color: COLORS.espresso,
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: 0.6,
  },
});
