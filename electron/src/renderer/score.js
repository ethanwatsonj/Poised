// The overall score is the weighted average of these factors, each scored 0-10.
// Factors that could not be measured are left out and their weight is shared by the rest.
// Keep in step with versed/ScoreBreakdown.swift.

const clamp = (value) => Math.min(Math.max(value, 0), 10);

/** Full marks from 130 to 160 WPM, losing one point for every 6 WPM outside that range. */
export const paceScore = (wpm) => clamp(10 - Math.max(130 - wpm, wpm - 160, 0) / 6);

export function scoreBreakdown({ transcript, speechMetrics, visualMetrics, analysis }) {
  const wpm = speechMetrics?.overallWPM ?? 0;
  const wordCount = transcript.split(/\s+/).filter(Boolean).length;
  const fillers = wpm > 0 && wordCount > 0 ? speechMetrics.fillerWordCount / (wordCount / wpm) : null;

  // Analysis stores these exact values when no face or body was found in any frame.
  const eyeContact = !visualMetrics || (visualMetrics.eyeContactPercentage === 0 && visualMetrics.avgHeadYaw === 0)
    ? null : visualMetrics.eyeContactPercentage;
  const posture = !visualMetrics || [0, 0.5].includes(visualMetrics.postureScore)
    ? null : visualMetrics.postureScore;

  const factors = [
    {
      name: 'Pace',
      measurement: wpm > 0 ? `${Math.round(wpm)} words/min` : 'Not measured',
      target: 'Best at 130–160 words per minute',
      weight: 0.2,
      score: wpm > 0 ? paceScore(wpm) : null,
    },
    {
      name: 'Filler words',
      measurement: fillers === null ? 'Not measured' : `${fillers.toFixed(1)} per min`,
      target: 'Best at 1 or fewer per minute',
      weight: 0.2,
      score: fillers === null ? null : clamp(10 - Math.max(fillers - 1, 0)),
    },
    {
      name: 'Eye contact',
      measurement: eyeContact === null ? 'No face detected' : `${Math.round(eyeContact)}% of the time`,
      target: 'Best at 80% or more, facing the camera',
      weight: 0.2,
      score: eyeContact === null ? null : clamp(eyeContact / 8),
    },
    {
      name: 'Posture',
      measurement: posture === null ? 'Not detected' : `${Math.round(posture * 100)}%`,
      target: 'Level shoulders with your head centered',
      weight: 0.1,
      score: posture === null ? null : clamp(posture * 10),
    },
    {
      name: 'AI impression',
      measurement: `${analysis.overallScore} out of 10`,
      target: "The AI's own rating of the whole presentation",
      weight: 0.3,
      score: clamp(analysis.overallScore),
    },
  ];

  const measured = factors.filter((factor) => factor.score !== null);
  const measuredWeight = measured.reduce((sum, factor) => sum + factor.weight, 0);
  const total = measured.reduce((sum, factor) => sum + factor.score * factor.weight, 0);
  return {
    overall: Math.round(total / measuredWeight),
    factors: factors.map((factor) => ({
      ...factor,
      share: factor.score === null ? 0 : factor.weight / measuredWeight,
    })),
  };
}
