// The "Resume Star" app as it would look with the proposed matrix file. Plain data, in the shape the real file would hold.
// Today this app has 50 hand-written entries: one for every role x improvement x format, each repeating the same sentence with a different verb.

/** @type {import('./model.js').Question[]} */
export const questions = [
  { id: 'role', type: 'single', label: 'Your role', options: ['Engineering', 'Operations', 'Leadership', 'Customer Support'].map((label) => ({ label })) },
  { id: 'improved', type: 'multi', label: 'What improved', options: ['Speed', 'Cost Savings', 'Reliability', 'Scale'].map((label) => ({ label })) },
  { id: 'problem', type: 'text', label: 'What problem existed?', placeholder: 'What did you solve for or address?' },
  { id: 'action', type: 'text', label: 'What did you build or do?', placeholder: 'What action did you take to address it?' },
  { id: 'impact', type: 'text', label: 'Size of the impact', placeholder: 'e.g., 40%, 3 hours/week, $15,000/year' },
  { id: 'timeframe', type: 'text', label: 'Over what timeframe?', placeholder: 'e.g., within 12 weeks' },
  { id: 'format', type: 'single', label: 'Format', options: ['Resume Bullet', 'Interview Script', 'Performance Review'].map((label) => ({ label })) },
];

const text = (heading, body) => ({ type: 'text', heading, text: body });

/** @type {import('./model.js').Matrix} */
export const matrix = {
  // Three responses, one per format. The verb is not written into them: it comes from the table of words below.
  entries: [
    // The text can be a list: these are two ways to say the same thing, and one is chosen each time.
    { match: { format: 'Resume Bullet' }, content: [text('Resume bullet', ['{{verb}} {{action}} to resolve {{problem}}, improving {{improved}} by {{impact}} {{timeframe}}.', 'Faced with {{problem}}: {{verb}} {{action}}, improving {{improved}} by {{impact}} {{timeframe}}.'])] },
    {
      match: { format: 'Interview Script' },
      content: [
        text('Situation', 'We were dealing with {{problem}}.'),
        text('Task', 'My goal was to improve {{improved}} by {{impact}}.'),
        text('Action', '{{verb}} {{action}}.'),
        text('Result', 'We saw {{impact}} {{timeframe}}.'),
      ],
    },
    { match: { format: 'Performance Review' }, content: [text('Delivery', '{{verb}} {{action}} to resolve {{problem}}.'), text('Measured outcome', 'Improved {{improved}} by {{impact}} {{timeframe}}.')] },
    // Something that applies to one role, whatever the format.
    { match: { role: 'Leadership' }, content: [{ type: 'warning', text: 'Say how many people were affected. Leadership claims without a team size read as vague.' }] },
  ],
  // A table of words. Each cell is a list and one is chosen each time. Which one is remembered with the link, so the same link reads the same.
  words: {
    verb: {
      by: ['role', 'improved'],
      fallback: ['Delivered'],
      table: {
        Engineering: { Speed: ['Accelerated', 'Automated', 'Optimized', 'Streamlined'], 'Cost Savings': ['Consolidated', 'Refactored', 'Right-sized', 'Migrated'], Reliability: ['Hardened', 'Stabilized', 'Re-architected', 'Instrumented'], Scale: ['Scaled', 'Distributed', 'Partitioned', 'Engineered'] },
        Operations: { Speed: ['Expedited', 'Standardized', 'Restructured', 'Simplified'], 'Cost Savings': ['Negotiated', 'Eliminated', 'Audited', 'Reallocated'], Reliability: ['Enforced', 'Documented', 'Systematized', 'Verified'], Scale: ['Expanded', 'Coordinated', 'Rolled out', 'Unified'] },
        Leadership: { Speed: ['Unblocked', 'Aligned', 'Prioritized', 'Directed'], 'Cost Savings': ['Rebalanced', 'Trimmed', 'Optimized', 'Governed'], Reliability: ['Established', 'Instituted', 'Mentored teams on', 'Formalized'], Scale: ['Spearheaded', 'Orchestrated', 'Launched', 'Grew'] },
        'Customer Support': { Speed: ['Triaged', 'Resolved', 'Shortened', 'Built self-serve flows for'], 'Cost Savings': ['Deflected', 'Reduced escalations for', 'Consolidated', 'Automated'], Reliability: ['Diagnosed', 'Tracked', 'Standardized responses for', 'Remediated'], Scale: ['Onboarded', 'Enabled', 'Trained teams on', 'Expanded coverage for'] },
      },
    },
  },
};

/** Answers a visitor might give, for the preview. */
export const sampleAnswers = { role: 'Engineering', improved: ['Speed'], problem: 'slow nightly report builds', action: 'the report pipeline', impact: '40%', timeframe: 'within 12 weeks', format: 'Resume Bullet' };
