import { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { PERSONAL_COLOR_QUESTIONS } from '../data/personalColorData';
import { evaluatePersonalColorProfile } from '../utils/personalColor';

const COLORS = {
  ivory: '#F5F0E8',
  sand: '#D5C5B2',
  sandBorder: '#B8A38E',
  espresso: '#604638',
  burgundy: '#792F3D',
  burgundyTint: 'rgba(121, 47, 61, 0.065)',
  burgundyPressed: '#632531',
  charcoal: '#252525',
  surface: '#EFE8DC',
  surfaceMuted: 'rgba(213, 197, 178, 0.22)',
  pressedTint: 'rgba(213, 197, 178, 0.35)',
};

const SERIF_FONT = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, serif',
});

const TOTAL_STEPS = PERSONAL_COLOR_QUESTIONS.length;

function LightbulbIcon({ color = COLORS.burgundy }) {
  return (
    <View style={bulbStyles.wrap}>
      <View style={[bulbStyles.glass, { borderColor: color }]} />
      <View style={[bulbStyles.base, { backgroundColor: color }]} />
    </View>
  );
}

const bulbStyles = StyleSheet.create({
  wrap: {
    width: 14,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  glass: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1.5,
  },
  base: {
    width: 5,
    height: 3,
    borderRadius: 1,
    marginTop: 1,
  },
});

export default function PersonalColorAnalysisScreen({
  onBack,
  savedProfile,
  onSaveProfile,
}) {
  const [mode, setMode] = useState(savedProfile ? 'result' : 'intro');
  const [stepIndex, setStepIndex] = useState(0);
  const [draftAnswers, setDraftAnswers] = useState(
    savedProfile && savedProfile.answers ? { ...savedProfile.answers } : {}
  );
  const [helpOpen, setHelpOpen] = useState(false);

  const computedProfile = useMemo(() => {
    const activeAnswers =
      mode === 'result' && savedProfile && savedProfile.answers
        ? savedProfile.answers
        : draftAnswers;
    return evaluatePersonalColorProfile(activeAnswers);
  }, [mode, savedProfile, draftAnswers]);

  const currentQuestion = PERSONAL_COLOR_QUESTIONS[stepIndex];

  const handleStartFresh = () => {
    setDraftAnswers({});
    setStepIndex(0);
    setMode('quiz');
  };

  const handleEditAnswers = () => {
    setDraftAnswers(
      savedProfile && savedProfile.answers ? { ...savedProfile.answers } : {}
    );
    setStepIndex(0);
    setMode('quiz');
  };

  const handleSelectOption = (question, optionValue) => {
    if (question.multiSelect) {
      const currentList = Array.isArray(draftAnswers[question.id])
        ? draftAnswers[question.id]
        : [];
      const exists = currentList.includes(optionValue);
      let nextList;
      if (exists) {
        nextList = currentList.filter((v) => v !== optionValue);
      } else {
        const limit = question.maxSelections || 3;
        nextList =
          currentList.length >= limit
            ? [...currentList.slice(1), optionValue]
            : [...currentList, optionValue];
      }
      setDraftAnswers((prev) => ({
        ...prev,
        [question.id]: nextList,
      }));
      return;
    }

    setDraftAnswers((prev) => ({
      ...prev,
      [question.id]: optionValue,
    }));
  };

  const isStepAnswered = (question) => {
    const val = draftAnswers[question.id];
    if (question.multiSelect) {
      return Array.isArray(val) && val.length > 0;
    }
    return typeof val === 'string' && val.length > 0;
  };

  const handleCompleteQuiz = (finalAnswers) => {
    const record = {
      schemaVersion: 1,
      source: 'self_assessment',
      answers: { ...finalAnswers },
      updatedAt: new Date().toISOString(),
      syncStatus: 'local_only',
    };
    if (onSaveProfile) {
      onSaveProfile(record);
    }
    setMode('result');
  };

  const handleNext = () => {
    if (stepIndex < TOTAL_STEPS - 1) {
      setStepIndex((prev) => prev + 1);
      return;
    }
    handleCompleteQuiz(draftAnswers);
  };

  const handleSkip = () => {
    const nextAnswers = { ...draftAnswers };
    delete nextAnswers[currentQuestion.id];
    setDraftAnswers(nextAnswers);
    if (stepIndex < TOTAL_STEPS - 1) {
      setStepIndex((prev) => prev + 1);
      return;
    }
    handleCompleteQuiz(nextAnswers);
  };

  const handlePrevStep = () => {
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1);
    } else if (savedProfile) {
      setMode('result');
    } else {
      setMode('intro');
    }
  };

  const renderIntro = () => (
    <View>
      <Text style={styles.eyebrow}>COLOR STUDIO · GUIDED SELF-ASSESSMENT</Text>
      <Text style={styles.title}>Personal Color Analysis</Text>
      <Text style={styles.description}>
        Build a personal color profile tailored to your physical color traits
        and fashion preferences—with practical outfit combinations you can wear
        every day.
      </Text>

      <View style={styles.editorialCard}>
        <Text style={styles.cardEyebrow}>TWO-PART ASSESSMENT · 9 QUESTIONS</Text>
        <Text style={styles.cardHeading}>How It Works</Text>
        <View style={styles.bulletStack}>
          <Text style={styles.bulletLine}>
            • Section A explores your undertone, skin depth, natural hair, eye
            color, and natural contrast.
          </Text>
          <Text style={styles.bulletLine}>
            • Section B captures your preferred color moods, outfit contrast,
            favorite neutrals, and harmony style.
          </Text>
          <Text style={styles.bulletLine}>
            • Every question includes a Help guide and "Not sure" or "Skip"
            options—no technical color knowledge needed.
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Start Personal Color Analysis"
          onPress={handleStartFresh}
          style={({ pressed }) => [
            styles.primaryButton,
            pressed && styles.primaryButtonPressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>Start Analysis</Text>
        </Pressable>
      </View>

      <View style={styles.honestNotice}>
        <Text style={styles.honestNoticeTag}>TRANSPARENT GUIDANCE</Text>
        <Text style={styles.honestNoticeBody}>
          This first version is a local, rule-based self-assessment—it does not
          use camera scanning or AI photo analysis. Results are an estimated
          styling guide that you can edit or retake anytime.
        </Text>
      </View>
    </View>
  );

  const renderQuiz = () => {
    const progressPercent = ((stepIndex + 1) / TOTAL_STEPS) * 100;
    const answered = isStepAnswered(currentQuestion);

    return (
      <View>
        {/* Section & Step Progress */}
        <View style={styles.progressHeader}>
          <Text style={styles.eyebrow}>{currentQuestion.sectionLabel}</Text>
          <Text style={styles.stepCounter}>
            Step {stepIndex + 1} of {TOTAL_STEPS}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[styles.progressFill, { width: `${progressPercent}%` }]}
          />
        </View>

        {/* Question Title + Lightbulb Help Button */}
        <View style={styles.questionHeaderRow}>
          <Text style={styles.questionTitle}>{currentQuestion.title}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Help for ${currentQuestion.title}`}
            onPress={() => setHelpOpen(true)}
            hitSlop={10}
            style={({ pressed }) => [
              styles.helpButton,
              pressed && styles.helpButtonPressed,
            ]}
          >
            <LightbulbIcon color={COLORS.burgundy} />
            <Text style={styles.helpButtonText}>Help</Text>
          </Pressable>
        </View>

        <Text style={styles.questionPrompt}>{currentQuestion.prompt}</Text>

        {/* Options List */}
        <View style={styles.optionsList}>
          {currentQuestion.options.map((opt) => {
            const currentVal = draftAnswers[currentQuestion.id];
            const isSelected = currentQuestion.multiSelect
              ? Array.isArray(currentVal) && currentVal.includes(opt.value)
              : currentVal === opt.value;

            return (
              <Pressable
                key={opt.value}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => handleSelectOption(currentQuestion, opt.value)}
                style={({ pressed }) => [
                  styles.optionCard,
                  isSelected && styles.optionCardSelected,
                  pressed && styles.optionCardPressed,
                ]}
              >
                <View style={styles.optionTopRow}>
                  <Text
                    style={[
                      styles.optionLabel,
                      isSelected && styles.optionLabelSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                  <View
                    style={[
                      styles.radioIndicator,
                      isSelected && styles.radioIndicatorSelected,
                    ]}
                  >
                    {isSelected ? <View style={styles.checkMark} /> : null}
                  </View>
                </View>

                {opt.description ? (
                  <Text style={styles.optionDescription}>
                    {opt.description}
                  </Text>
                ) : null}

                {Array.isArray(opt.swatches) && opt.swatches.length > 0 ? (
                  <View style={styles.optionSwatchRow}>
                    {opt.swatches.map((hex, idx) => (
                      <View
                        key={`${opt.value}-${idx}`}
                        style={[
                          styles.optionSwatch,
                          { backgroundColor: hex },
                        ]}
                      />
                    ))}
                  </View>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        {/* Step Navigation */}
        <View style={styles.quizNavRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Previous question"
            onPress={handlePrevStep}
            style={({ pressed }) => [
              styles.secondaryNavBtn,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Text style={styles.secondaryNavText}>
              {stepIndex === 0 ? 'Cancel' : 'Previous'}
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              stepIndex === TOTAL_STEPS - 1
                ? 'See My Color Profile'
                : 'Next question'
            }
            disabled={!answered && !currentQuestion.allowSkip}
            onPress={handleNext}
            style={({ pressed }) => [
              styles.primaryNavBtn,
              !answered &&
                !currentQuestion.allowSkip &&
                styles.primaryButtonDisabled,
              pressed &&
                (answered || currentQuestion.allowSkip) &&
                styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>
              {stepIndex === TOTAL_STEPS - 1
                ? 'See My Color Profile'
                : 'Next'}
            </Text>
          </Pressable>
        </View>

        {currentQuestion.allowSkip ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Skip this question"
            onPress={handleSkip}
            style={styles.skipButton}
          >
            <Text style={styles.skipButtonText}>Skip this question</Text>
          </Pressable>
        ) : null}
      </View>
    );
  };

  const renderResult = () => {
    const {
      physical,
      preferences,
      recommendedColors,
      bestNeutrals,
      experimentColors,
      personalizedCombinations,
      disclaimer,
      separationNote,
    } = computedProfile;

    return (
      <View>
        <View style={styles.resultTopMeta}>
          <Text style={styles.eyebrow}>PERSONAL COLOR PROFILE</Text>
          <Text style={styles.savedDeviceTag}>Saved locally on this device</Text>
        </View>
        <Text style={styles.title}>Your Color Profile</Text>
        <Text style={styles.description}>{disclaimer}</Text>

        {/* 1. YOUR COLOR PROFILE — Physical vs Preferences clearly separated */}
        <View style={styles.editorialCard}>
          <Text style={styles.cardEyebrow}>
            PERSONAL COLOR COMPATIBILITY · PHYSICAL FEATURES
          </Text>
          <View style={styles.traitGrid}>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>UNDERTONE</Text>
              <Text style={styles.traitValue}>{physical.undertoneLabel}</Text>
            </View>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>SKIN DEPTH</Text>
              <Text style={styles.traitValue}>{physical.skinDepthLabel}</Text>
            </View>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>NATURAL CONTRAST</Text>
              <Text style={styles.traitValue}>
                {physical.naturalContrastLabel}
              </Text>
            </View>
          </View>

          <View style={styles.cardDivider} />

          <Text style={styles.cardEyebrow}>FASHION & COLOR PREFERENCES</Text>
          <View style={styles.traitGrid}>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>COLOR PREFERENCE</Text>
              <Text style={styles.traitValue}>
                {preferences.colorCharacterLabel}
              </Text>
            </View>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>CONTRAST PREFERENCE</Text>
              <Text style={styles.traitValue}>
                {preferences.outfitContrastLabel}
              </Text>
            </View>
            <View style={styles.traitBox}>
              <Text style={styles.traitLabel}>PREFERRED HARMONY</Text>
              <Text style={styles.traitValue}>
                {preferences.preferredCombinationLabel}
              </Text>
            </View>
          </View>

          <View style={styles.cardDivider} />

          <Text style={styles.cardEyebrow}>BASED ON YOUR ANSWERS</Text>
          <View style={styles.basisList}>
            {physical.basisNotes.map((note, idx) => (
              <Text key={idx} style={styles.basisItem}>
                • {note}
              </Text>
            ))}
          </View>
        </View>

        {/* Separation Notice: Personal Compatibility vs Outfit Harmony */}
        <View style={styles.separationCard}>
          <Text style={styles.separationTag}>
            COMPATIBILITY VS. OUTFIT HARMONY
          </Text>
          <Text style={styles.separationText}>{separationNote}</Text>
        </View>

        {/* 2. RECOMMENDED COLORS */}
        <View style={styles.resultSection}>
          <Text style={styles.sectionHeading}>Recommended Colors</Text>
          <Text style={styles.sectionSub}>
            Balanced around your physical traits and personal color taste.
          </Text>
          <View style={styles.colorCardList}>
            {recommendedColors.map((color) => (
              <View key={color.id} style={styles.colorRowCard}>
                <View
                  style={[
                    styles.colorRowSwatch,
                    { backgroundColor: color.hex },
                  ]}
                />
                <View style={styles.colorRowInfo}>
                  <View style={styles.colorRowTitleLine}>
                    <Text style={styles.colorRowName}>{color.name}</Text>
                    <Text style={styles.colorRowHex}>{color.hex}</Text>
                  </View>
                  <Text style={styles.colorRowDesc}>{color.reason}</Text>
                  <Text style={styles.colorRowRole}>
                    Wear as: {color.garmentRole}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* 3. BEST NEUTRALS */}
        <View style={styles.resultSection}>
          <Text style={styles.sectionHeading}>Best Neutrals</Text>
          <Text style={styles.sectionSub}>
            Grounding wardrobe anchors for coats, trousers, knits, and leather
            goods.
          </Text>
          <View style={styles.colorCardList}>
            {bestNeutrals.map((neutral) => (
              <View key={neutral.id} style={styles.colorRowCard}>
                <View
                  style={[
                    styles.colorRowSwatch,
                    { backgroundColor: neutral.hex },
                  ]}
                />
                <View style={styles.colorRowInfo}>
                  <View style={styles.colorRowTitleLine}>
                    <Text style={styles.colorRowName}>{neutral.name}</Text>
                    <Text style={styles.colorRowHex}>{neutral.hex}</Text>
                  </View>
                  <Text style={styles.colorRowDesc}>{neutral.reason}</Text>
                  <Text style={styles.colorRowRole}>
                    Ideal for: {neutral.garmentRole}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* 4. COLORS TO EXPERIMENT WITH */}
        <View style={styles.resultSection}>
          <Text style={styles.sectionHeading}>Colors to Experiment With</Text>
          <Text style={styles.sectionSub}>
            Alternative tones to explore when you want fresh contrast or a new
            styling mood—no color is off-limits.
          </Text>
          <View style={styles.colorCardList}>
            {experimentColors.map((color) => (
              <View key={color.id} style={styles.colorRowCard}>
                <View
                  style={[
                    styles.colorRowSwatch,
                    { backgroundColor: color.hex },
                  ]}
                />
                <View style={styles.colorRowInfo}>
                  <View style={styles.colorRowTitleLine}>
                    <Text style={styles.colorRowName}>{color.name}</Text>
                    <Text style={styles.colorRowHex}>{color.hex}</Text>
                  </View>
                  <Text style={styles.colorRowDesc}>{color.experimentTip}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>

        {/* 5. PERSONALIZED COLOR COMBINATIONS */}
        <View style={styles.resultSection}>
          <Text style={styles.sectionHeading}>
            Personalized Color Combinations
          </Text>
          <Text style={styles.sectionSub}>
            Real outfit formulas showing Dominant (60%), Secondary (30%), and
            Accent (10%) balance.
          </Text>

          <View style={styles.comboList}>
            {personalizedCombinations.map((combo) => (
              <View key={combo.id} style={styles.comboCard}>
                <Text style={styles.cardEyebrow}>
                  {combo.harmonyType.toUpperCase()}
                </Text>
                <Text style={styles.comboTitle}>{combo.title}</Text>

                {/* Proportional 60 / 30 / 10 bar */}
                <View style={styles.comboBar}>
                  <View
                    style={[
                      styles.comboBarSegment,
                      { flex: 6, backgroundColor: combo.dominant.color.hex },
                    ]}
                  />
                  <View
                    style={[
                      styles.comboBarSegment,
                      { flex: 3, backgroundColor: combo.secondary.color.hex },
                    ]}
                  />
                  <View
                    style={[
                      styles.comboBarSegment,
                      { flex: 1.4, backgroundColor: combo.accent.color.hex },
                    ]}
                  />
                </View>

                <View style={styles.roleRows}>
                  {[
                    { tag: 'Dominant (60%)', slot: combo.dominant },
                    { tag: 'Secondary (30%)', slot: combo.secondary },
                    { tag: 'Accent (10%)', slot: combo.accent },
                  ].map(({ tag, slot }) => (
                    <View key={tag} style={styles.roleRow}>
                      <View
                        style={[
                          styles.roleDot,
                          { backgroundColor: slot.color.hex },
                        ]}
                      />
                      <View style={styles.roleTextWrap}>
                        <Text style={styles.roleTitle}>
                          {tag}: {slot.color.name} ({slot.color.hex})
                        </Text>
                        <Text style={styles.roleGarment}>{slot.garment}</Text>
                      </View>
                    </View>
                  ))}
                </View>

                <Text style={styles.comboExplanation}>{combo.explanation}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Profile Actions */}
        <View style={styles.resultActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Edit Answers"
            onPress={handleEditAnswers}
            style={({ pressed }) => [
              styles.primaryButton,
              pressed && styles.primaryButtonPressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>Edit Answers</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Retake Analysis"
            onPress={handleStartFresh}
            style={({ pressed }) => [
              styles.secondaryButton,
              pressed && styles.secondaryButtonPressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Retake Analysis</Text>
          </Pressable>
        </View>
      </View>
    );
  };

  return (
    <>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={styles.container}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back to Discover"
            onPress={onBack}
            hitSlop={10}
            style={({ pressed }) => [
              styles.backRow,
              pressed && styles.backRowPressed,
            ]}
          >
            <Text style={styles.backArrow}>←</Text>
            <Text style={styles.backText}>Discover</Text>
          </Pressable>

          {mode === 'intro'
            ? renderIntro()
            : mode === 'quiz'
              ? renderQuiz()
              : renderResult()}
        </View>
      </ScrollView>

      {/* Question Help Modal */}
      <Modal
        visible={helpOpen}
        animationType="fade"
        transparent
        onRequestClose={() => setHelpOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleRow}>
                <LightbulbIcon color={COLORS.burgundy} />
                <Text style={styles.modalEyebrow}>QUESTION GUIDE</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Close help"
                onPress={() => setHelpOpen(false)}
                hitSlop={10}
              >
                <Text style={styles.modalClose}>Close</Text>
              </Pressable>
            </View>

            <Text style={styles.modalTitle}>{currentQuestion.title}</Text>

            <Text style={styles.helpHeading}>WHAT IT MEANS</Text>
            <Text style={styles.helpBody}>
              {currentQuestion.help.whatItMeans}
            </Text>

            <Text style={styles.helpHeading}>WHY WE ASK</Text>
            <Text style={styles.helpBody}>{currentQuestion.help.whyWeAsk}</Text>

            <Text style={styles.helpHeading}>HOW TO ANSWER</Text>
            <Text style={styles.helpBody}>
              {currentQuestion.help.howToAnswer}
            </Text>

            {Array.isArray(currentQuestion.help.visualCues) &&
            currentQuestion.help.visualCues.length > 0 ? (
              <View style={styles.visualCueList}>
                {currentQuestion.help.visualCues.map((cue) => (
                  <View key={cue.label} style={styles.visualCueRow}>
                    <View style={styles.visualCueSwatches}>
                      {cue.swatches.map((hex, i) => (
                        <View
                          key={`${cue.label}-${i}`}
                          style={[
                            styles.visualCueDot,
                            { backgroundColor: hex },
                          ]}
                        />
                      ))}
                    </View>
                    <Text style={styles.visualCueLabel}>{cue.label}</Text>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 14,
    paddingBottom: 44,
  },
  container: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    paddingVertical: 6,
    paddingRight: 12,
    marginBottom: 14,
    borderRadius: 6,
  },
  backRowPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  backArrow: {
    fontSize: 18,
    color: COLORS.charcoal,
    marginRight: 7,
  },
  backText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
    letterSpacing: 0.3,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 2,
    color: COLORS.burgundy,
    marginBottom: 6,
  },
  title: {
    fontFamily: SERIF_FONT,
    fontSize: 31,
    lineHeight: 37,
    fontWeight: '400',
    color: COLORS.charcoal,
  },
  description: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
    marginBottom: 20,
  },
  editorialCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 18,
    marginBottom: 16,
  },
  cardEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
    marginBottom: 8,
  },
  cardHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 21,
    lineHeight: 27,
    color: COLORS.charcoal,
    marginBottom: 10,
  },
  bulletStack: {
    gap: 8,
    marginBottom: 20,
  },
  bulletLine: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.charcoal,
  },
  honestNotice: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.sand,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceMuted,
    padding: 16,
  },
  honestNoticeTag: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.espresso,
    marginBottom: 5,
  },
  honestNoticeBody: {
    fontSize: 13,
    lineHeight: 19.5,
    color: COLORS.espresso,
  },
  progressHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  stepCounter: {
    fontSize: 11.5,
    fontWeight: '600',
    color: COLORS.espresso,
    marginBottom: 6,
  },
  progressTrack: {
    width: '100%',
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.surface,
    overflow: 'hidden',
    marginBottom: 18,
  },
  progressFill: {
    height: '100%',
    backgroundColor: COLORS.burgundy,
  },
  questionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  questionTitle: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 26,
    lineHeight: 32,
    color: COLORS.charcoal,
  },
  helpButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
  },
  helpButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  helpButtonText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.burgundy,
  },
  questionPrompt: {
    fontSize: 14,
    lineHeight: 21,
    color: COLORS.espresso,
    marginTop: 8,
    marginBottom: 18,
  },
  optionsList: {
    gap: 10,
    marginBottom: 22,
  },
  optionCard: {
    borderRadius: 12,
    borderWidth: 1.25,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    padding: 15,
  },
  optionCardSelected: {
    borderWidth: 2,
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundyTint,
    padding: 14.25,
  },
  optionCardPressed: {
    opacity: 0.9,
  },
  optionTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  optionLabel: {
    flex: 1,
    fontFamily: SERIF_FONT,
    fontSize: 17,
    lineHeight: 22,
    color: COLORS.charcoal,
  },
  optionLabelSelected: {
    color: COLORS.burgundy,
  },
  radioIndicator: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.sandBorder,
    backgroundColor: COLORS.ivory,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioIndicatorSelected: {
    borderColor: COLORS.burgundy,
    backgroundColor: COLORS.burgundy,
  },
  checkMark: {
    width: 9,
    height: 5,
    borderLeftWidth: 2,
    borderBottomWidth: 2,
    borderColor: COLORS.ivory,
    transform: [{ rotate: '-45deg' }, { translateY: -1 }],
  },
  optionDescription: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.espresso,
    marginTop: 5,
  },
  optionSwatchRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  optionSwatch: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  quizNavRow: {
    flexDirection: 'row',
    gap: 12,
  },
  secondaryNavBtn: {
    flex: 1,
    height: 48,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryNavText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  primaryNavBtn: {
    flex: 1.6,
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  skipButton: {
    alignSelf: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    marginTop: 6,
  },
  skipButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.espresso,
    textDecorationLine: 'underline',
  },
  resultTopMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  savedDeviceTag: {
    fontSize: 11,
    color: COLORS.espresso,
    opacity: 0.78,
    marginBottom: 6,
  },
  traitGrid: {
    gap: 10,
  },
  traitBox: {
    backgroundColor: COLORS.ivory,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  traitLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.espresso,
    marginBottom: 2,
  },
  traitValue: {
    fontFamily: SERIF_FONT,
    fontSize: 16.5,
    color: COLORS.charcoal,
  },
  cardDivider: {
    width: '100%',
    height: StyleSheet.hairlineWidth,
    backgroundColor: COLORS.sand,
    marginVertical: 16,
  },
  basisList: {
    gap: 5,
  },
  basisItem: {
    fontSize: 12.5,
    lineHeight: 18.5,
    color: COLORS.espresso,
  },
  separationCard: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surfaceMuted,
    padding: 14,
    marginBottom: 24,
  },
  separationTag: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 1.7,
    color: COLORS.burgundy,
    marginBottom: 4,
  },
  separationText: {
    fontSize: 12.5,
    lineHeight: 19,
    color: COLORS.charcoal,
  },
  resultSection: {
    marginBottom: 26,
  },
  sectionHeading: {
    fontFamily: SERIF_FONT,
    fontSize: 23,
    lineHeight: 29,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.espresso,
    marginBottom: 14,
  },
  colorCardList: {
    gap: 10,
  },
  colorRowCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 12,
  },
  colorRowSwatch: {
    width: 48,
    height: 48,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  colorRowInfo: {
    flex: 1,
  },
  colorRowTitleLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 3,
  },
  colorRowName: {
    fontFamily: SERIF_FONT,
    fontSize: 16.5,
    color: COLORS.charcoal,
  },
  colorRowHex: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.6,
    color: COLORS.espresso,
  },
  colorRowDesc: {
    fontSize: 12.5,
    lineHeight: 18,
    color: COLORS.charcoal,
  },
  colorRowRole: {
    fontSize: 11.5,
    lineHeight: 17,
    color: COLORS.espresso,
    marginTop: 4,
  },
  comboList: {
    gap: 14,
  },
  comboCard: {
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.surface,
    padding: 16,
  },
  comboTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 20,
    lineHeight: 26,
    color: COLORS.charcoal,
    marginBottom: 12,
  },
  comboBar: {
    flexDirection: 'row',
    height: 28,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    marginBottom: 14,
  },
  comboBarSegment: {
    height: '100%',
  },
  roleRows: {
    gap: 8,
    marginBottom: 12,
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  roleDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  roleTextWrap: {
    flex: 1,
  },
  roleTitle: {
    fontSize: 12.5,
    fontWeight: '600',
    color: COLORS.charcoal,
  },
  roleGarment: {
    fontSize: 12,
    color: COLORS.espresso,
  },
  comboExplanation: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.charcoal,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
  },
  resultActions: {
    gap: 10,
    marginTop: 6,
  },
  primaryButton: {
    width: '100%',
    height: 48,
    borderRadius: 4,
    backgroundColor: COLORS.burgundy,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  primaryButtonDisabled: {
    opacity: 0.45,
  },
  primaryButtonPressed: {
    backgroundColor: COLORS.burgundyPressed,
  },
  primaryButtonText: {
    color: COLORS.ivory,
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  secondaryButton: {
    width: '100%',
    height: 46,
    borderRadius: 4,
    borderWidth: 1.2,
    borderColor: COLORS.espresso,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonPressed: {
    backgroundColor: COLORS.pressedTint,
  },
  secondaryButtonText: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.5,
    color: COLORS.espresso,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(37, 37, 37, 0.58)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  modalCard: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
    backgroundColor: COLORS.ivory,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  modalEyebrow: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.8,
    color: COLORS.burgundy,
  },
  modalClose: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.espresso,
  },
  modalTitle: {
    fontFamily: SERIF_FONT,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.charcoal,
    marginBottom: 14,
  },
  helpHeading: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 1.6,
    color: COLORS.espresso,
    marginTop: 8,
    marginBottom: 3,
  },
  helpBody: {
    fontSize: 13.5,
    lineHeight: 20,
    color: COLORS.charcoal,
    marginBottom: 4,
  },
  visualCueList: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.sand,
    gap: 8,
  },
  visualCueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  visualCueSwatches: {
    flexDirection: 'row',
    gap: 6,
  },
  visualCueDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.sand,
  },
  visualCueLabel: {
    fontSize: 12.5,
    color: COLORS.espresso,
    fontWeight: '500',
  },
});
