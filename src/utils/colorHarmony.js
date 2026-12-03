function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function rgbToHsl({ r, g, b }) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;

  if (d === 0) {
    return { h: 0, s: 0, l: l * 100 };
  }

  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  switch (max) {
    case r:
      h = (g - b) / d + (g < b ? 6 : 0);
      break;
    case g:
      h = (b - r) / d + 2;
      break;
    default:
      h = (r - g) / d + 4;
      break;
  }
  return {
    h: (h * 60) % 360,
    s: s * 100,
    l: l * 100,
  };
}

function hueDistance(h1, h2) {
  const diff = Math.abs(h1 - h2) % 360;
  return diff > 180 ? 360 - diff : diff;
}

/**
 * Rule-based, explainable styling harmony evaluator for 2-5 selected colors.
 * Returns a playful editorial score (0-100) and human-readable reasons.
 */
export function evaluateColorHarmony(colors) {
  if (!Array.isArray(colors) || colors.length < 2) {
    return null;
  }

  const analyzed = colors.map((color) => {
    const hsl = rgbToHsl(hexToRgb(color.hex));
    const treatedAsNeutral =
      Boolean(color.isNeutral) || hsl.s < 16 || hsl.l > 91 || hsl.l < 14;
    return {
      ...color,
      hsl,
      treatedAsNeutral,
    };
  });

  const neutrals = analyzed.filter((c) => c.treatedAsNeutral);
  const accents = analyzed.filter((c) => !c.treatedAsNeutral);

  let score = 58;
  const reasons = [];

  // 1. Hue relationship among chromatic (accent) colors
  if (accents.length === 0) {
    score += 24;
    reasons.push(
      'All-neutral palette: timeless tonal neutrals naturally harmonize with minimal visual friction.'
    );
  } else if (accents.length === 1) {
    score += 26;
    reasons.push(
      `Neutral + single accent (${accents[0].name}): a classic editorial formula that lets one focal color shine.`
    );
  } else {
    const pairwiseDists = [];
    for (let i = 0; i < accents.length; i += 1) {
      for (let j = i + 1; j < accents.length; j += 1) {
        pairwiseDists.push(hueDistance(accents[i].hsl.h, accents[j].hsl.h));
      }
    }
    const maxDist = Math.max(...pairwiseDists);
    const minDist = Math.min(...pairwiseDists);
    const avgDist =
      pairwiseDists.reduce((sum, val) => sum + val, 0) / pairwiseDists.length;

    if (maxDist <= 28) {
      score += 22;
      reasons.push(
        'Monochromatic / closely related hues create a calm, cohesive tonal flow.'
      );
    } else if (maxDist <= 72) {
      score += 20;
      reasons.push(
        'Analogous hue neighborhood: neighboring colors on the wheel transition smoothly together.'
      );
    } else if (
      accents.length === 2 &&
      avgDist >= 140 &&
      avgDist <= 180
    ) {
      score += 18;
      reasons.push(
        'Complementary contrast: opposite hues energize each other and create deliberate visual interest.'
      );
    } else if (
      accents.length === 3 &&
      minDist >= 85 &&
      maxDist <= 155
    ) {
      score += 15;
      reasons.push(
        'Triadic-style balance: three spaced hues create a vibrant, editorial statement.'
      );
    } else if (accents.length >= 4 && neutrals.length === 0) {
      score -= 10;
      reasons.push(
        'Many competing accent hues without a neutral anchor can feel visually busy.'
      );
    } else {
      score += 8;
      reasons.push(
        'Eclectic hue mix: wide hue spacing creates bold contrast that works best when one shade leads.'
      );
    }
  }

  // 2. Neutral anchoring
  if (accents.length >= 2 && neutrals.length >= 1) {
    score += 8;
    reasons.push(
      `Neutral grounding (${neutrals.map((n) => n.name).join(', ')}) softens stronger hues and makes the pairing easier to wear.`
    );
  } else if (accents.length >= 3 && neutrals.length === 0) {
    score -= 6;
    reasons.push(
      'Adding a neutral like Ivory, Sand, or Charcoal could give the eye a resting point.'
    );
  }

  // 3. Lightness / value contrast
  const lightnessValues = analyzed.map((c) => c.hsl.l);
  const lightnessSpread =
    Math.max(...lightnessValues) - Math.min(...lightnessValues);

  if (lightnessSpread >= 32 && lightnessSpread <= 78) {
    score += 9;
    reasons.push(
      'Balanced light-to-dark contrast adds clear depth and silhouette definition.'
    );
  } else if (lightnessSpread < 16) {
    score -= 5;
    reasons.push(
      'Very similar lightness levels across all shades can look flat unless paired with varied fabric textures.'
    );
  } else if (lightnessSpread > 78) {
    score += 5;
    reasons.push(
      'High light-to-dark contrast creates a crisp, graphic look.'
    );
  }

  // 4. Temperature cohesion
  const temps = new Set(
    analyzed.map((c) => c.temp).filter((t) => t === 'warm' || t === 'cool')
  );
  if (temps.size === 1) {
    const onlyTemp = Array.from(temps)[0];
    score += 5;
    reasons.push(
      `Consistent ${onlyTemp} undertone keeps the overall mood unified.`
    );
  } else if (temps.size === 2 && neutrals.length >= 1) {
    score += 3;
    reasons.push(
      'Warm and cool tones are bridged smoothly by your neutral shade.'
    );
  }

  // 5. Saturation harmony
  const highSatCount = analyzed.filter((c) => c.hsl.s >= 52).length;
  if (highSatCount >= 3) {
    score -= 9;
    reasons.push(
      'Multiple highly saturated shades compete for attention—try letting one lead as an accent.'
    );
  } else if (highSatCount === 1 && analyzed.length >= 3) {
    score += 4;
    reasons.push(
      'One richer focal tone surrounded by softer shades feels intentional and refined.'
    );
  }

  const finalScore = Math.max(18, Math.min(98, Math.round(score)));

  let label = 'Creative Tension';
  let styleTip =
    'Try using the quietest shade as 70% of your outfit and reserve the boldest color for a bag, scarf, or shoe.';

  if (finalScore >= 88) {
    label = 'Editorial Harmony';
    styleTip =
      'This palette feels runway-ready. Use your lightest or deepest tone for tailored layers and echo the accent subtly.';
  } else if (finalScore >= 76) {
    label = 'Refined Balance';
    styleTip =
      'Well-proportioned combination. Let two tones anchor your silhouette and keep the remaining shade as a deliberate detail.';
  } else if (finalScore >= 62) {
    label = 'Expressive Mix';
    styleTip =
      'Playful contrast with personality. Balancing proportions—such as pairing a solid base with smaller accent pieces—keeps it polished.';
  }

  return {
    score: finalScore,
    label,
    reasons: reasons.slice(0, 4),
    styleTip,
    disclaimer:
      'Playful rule-based styling score for inspiration—not a scientific or definitive color measurement.',
  };
}
