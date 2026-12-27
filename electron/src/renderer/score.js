// Scored like a gymnastics routine: everyone starts from the top score, and each fault
// takes off a fixed amount depending on its size. Nothing adds points back.
//
// Pace, filler words, eye contact and posture are judged once, over the whole video.
// Structure, clarity and wording faults come from the AI's notes, and each one counts.
// Anything that could not be measured costs nothing.
//
// While a video is being processed, `preview` holds unfinished results. Factors that are
// not settled yet are pending, and there is no final score until none are.

export const topScore = 10;

const faults = {
  small: { label: 'Wobble', tenths: 1 },
  medium: { label: 'Step', tenths: 3 },
  large: { label: 'Stumble', tenths: 5 },
  fall: { label: 'Fall', tenths: 10 },
};
const none = { label: 'No fault', tenths: 0 };

/** Sizes a fault by how far a measurement is past its target. Beyond the last limit is a fall. */
function judge(excess, [small, medium, large]) {
  if (excess <= 0) return none;
  if (excess <= small) return faults.small;
  if (excess <= medium) return faults.medium;
  return excess <= large ? faults.large : faults.fall;
}

/** Delivery and presence notes describe what is already measured, so they cost nothing extra. */
const judgedNotes = ['structure', 'clarity', 'language'];

/** What a note takes off, or null if it takes nothing. Notes saved before faults had sizes count as medium. */
export const noteFault = ({ type, category, severity }) =>
  type === 'improvement' && judgedNotes.includes(category) ? faults[severity] ?? faults.medium : null;

export const formatDeduction = (tenths) => tenths === 0 ? '0.0' : `−${(tenths / 10).toFixed(1)}`;

export function scoreBreakdown({ transcript, speechMetrics, visualMetrics, analysis, preview }) {
  // The AI goes last, so once it has started nothing else is still being measured.
  const watching = !analysis && (!visualMetrics || Boolean(preview?.visualMetrics));
  const wpm = speechMetrics?.overallWPM ?? 0;
  const wordCount = transcript.split(/\s+/).filter(Boolean).length;
  const fillers = wpm > 0 && wordCount > 0 ? speechMetrics.fillerWordCount / (wordCount / wpm) : null;

  // Analysis stores these exact values when no face or body was found in any frame.
  const eyeContact = !visualMetrics || (visualMetrics.eyeContactPercentage === 0 && visualMetrics.avgHeadYaw === 0)
    ? null : visualMetrics.eyeContactPercentage;
  const posture = !visualMetrics || [0, 0.5].includes(visualMetrics.postureScore)
    ? null : visualMetrics.postureScore * 100;

  const notes = (analysis?.feedbackNotes ?? [])
    .map((note) => ({ note, fault: noteFault(note) }))
    .filter(({ fault }) => fault);

  const factors = [
    {
      name: 'Pace',
      measurement: wpm > 0 ? `${Math.round(wpm)} words/min` : 'Not measured',
      target: 'No deduction at 130–160 words per minute',
      fault: wpm > 0 ? judge(Math.max(130 - wpm, wpm - 160), [10, 25, 45]) : null,
      pending: !speechMetrics,
    },
    {
      name: 'Filler words',
      measurement: fillers === null ? 'Not measured' : `${fillers.toFixed(1)} per min`,
      target: 'No deduction at 1 or fewer per minute',
      fault: fillers === null ? null : judge(fillers - 1, [2, 4, 7]),
      pending: !speechMetrics,
    },
    {
      name: 'Eye contact',
      measurement: eyeContact === null ? 'No face detected' : `${Math.round(eyeContact)}% of the time`,
      target: 'No deduction at 80% or more, facing the camera',
      fault: eyeContact === null ? null : judge(80 - eyeContact, [15, 30, 50]),
      pending: eyeContact === null && watching,
    },
    {
      name: 'Posture',
      measurement: posture === null ? 'Not detected' : `${Math.round(posture)}%`,
      target: 'No deduction at 90% or more: level shoulders, head centered',
      fault: posture === null ? null : judge(90 - posture, [10, 25, 40]),
      pending: posture === null && watching,
    },
    {
      name: 'Content',
      measurement: `${notes.length || 'No'} ${notes.length === 1 ? 'fault' : 'faults'}`,
      target: 'Structure, clarity and wording, judged by the AI',
      fault: analysis ? { label: '', tenths: notes.reduce((sum, { fault }) => sum + fault.tenths, 0) } : null,
      notes,
      pending: !analysis || Boolean(preview?.analysis),
    },
  ].map(({ fault, ...factor }) => ({ ...factor, size: fault?.label ?? 'No deduction', deduction: fault?.tenths ?? null }));

  // Added up in tenths, so the total is exact.
  const deductions = factors.reduce((sum, { deduction }) => sum + (deduction ?? 0), 0);
  return {
    overall: factors.some(({ pending }) => pending) ? null : Math.max(topScore * 10 - deductions, 0) / 10,
    factors,
  };
}
