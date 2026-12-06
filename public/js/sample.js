// A short sample text with its analysis written in advance, so the app can be
// tried without uploading anything and without AI help switched on.
const soft = 'Stance · softens the claim';
export const SAMPLE = {
  title: 'Green roofs and urban heat',
  subject: 'Urban Planning · Climate and Cities',
  sections: [{
    name: 'Discussion (sample)',
    paras: [
      ['Urban heat islands are widely regarded as a growing risk to public health.', 'Recent studies suggest that green roofs may mitigate peak summer temperatures, although the magnitude of this effect appears to depend on local climate.'],
      ['The installation of vegetation across dense districts has been associated with cooler nights.', 'However, it could be argued that such interventions benefit wealthier neighbourhoods disproportionately.'],
      ['Cooling policy cannot be evaluated on temperature alone.', 'A more equitable approach would allocate funding according to exposure rather than property value.'],
    ],
  }],
  question: 'how sure are the writers that green roofs cool cities?',
  analysis: {
    dense: [
      { s: 2, reason: 'Long, with a limit added at the end' },
      { s: 3, reason: 'An action turned into a noun, and no doer' },
    ],
    items: [
      { s: 1, text: 'Urban heat islands', type: 'subject', kind: 'Subject term · key idea in your field' },
      { s: 1, text: 'widely regarded as', type: 'stance', kind: 'Stance · reports a common view' },
      { s: 2, text: 'suggest', type: 'stance', kind: soft },
      { s: 2, text: 'green roofs', type: 'subject', kind: 'Subject term · key idea in your field' },
      { s: 2, text: 'may', type: 'stance', kind: soft },
      { s: 2, text: 'mitigate', type: 'word', kind: 'Academic word · verb' },
      { s: 2, text: 'although', type: 'linking', kind: 'Linking · limits what came before' },
      { s: 2, text: 'magnitude', type: 'word', kind: 'Academic word · noun' },
      { s: 2, text: 'appears to', type: 'stance', kind: soft },
      { s: 3, text: 'The installation of', type: 'grammar', kind: 'Grammar · an action turned into a noun' },
      { s: 3, text: 'has been associated with', type: 'grammar', kind: 'Grammar · passive, no doer named' },
      { s: 4, text: 'However', type: 'linking', kind: 'Linking · turns to an opposing point' },
      { s: 4, text: 'it could be argued that', type: 'stance', kind: soft },
      { s: 4, text: 'interventions', type: 'word', kind: 'Academic word · noun' },
      { s: 4, text: 'disproportionately', type: 'word', kind: 'Academic word · adverb' },
      { s: 5, text: 'cannot be evaluated', type: 'grammar', kind: 'Grammar · passive, no doer named' },
      { s: 6, text: 'equitable', type: 'word', kind: 'Academic word · adjective' },
      { s: 6, text: 'allocate', type: 'word', kind: 'Academic word · verb' },
      { s: 6, text: 'rather than', type: 'linking', kind: 'Linking · sets one option against another' },
    ],
  },
  // Keyed by sentence index.
  unpack: {
    1: {
      parts: [
        { text: 'Recent studies suggest that', label: 'Who says so', hint: 'Not quite. That part tells you who makes the claim. Try another.' },
        { text: 'green roofs may mitigate peak summer temperatures,', label: 'Core claim', hint: '' },
        { text: 'although the magnitude of this effect appears to depend on local climate.', label: 'Limit on the claim', hint: 'Not quite. That part says where the claim stops being true. Try another.' },
      ],
      core: 1,
      summary: 'The middle part is the claim. The rest says who makes it and where it stops being true.',
      reference: '“this effect” points back to green roofs lowering peak summer temperatures.',
      plain: 'New research points to planted roofs possibly lowering the hottest summer temperatures. How much seems to depend on the local climate.',
      job: 'Gives the main finding, then limits it.',
      items: [
        { text: 'mitigate', type: 'word', kind: 'Academic word · verb' },
        { text: 'magnitude', type: 'word', kind: 'Academic word · noun' },
        { text: 'although', type: 'linking', kind: 'Linking · limits what came before' },
        { text: 'appears to', type: 'stance', kind: soft },
      ],
      task: {
        label: 'make it more cautious',
        instruction: 'This claim is too strong. Rewrite it so it is as cautious as the writers were.',
        stimulus: 'Green roofs mitigate peak summer temperatures.',
        helpers: ['may', 'appears to', 'studies suggest'],
      },
    },
    3: {
      parts: [
        { text: 'However,', label: 'Turn in the argument', hint: 'Not quite. That word only signals that an opposing point is coming. Try another.' },
        { text: 'it could be argued that', label: 'Who says so: nobody named', hint: 'Not quite. That part puts the view forward without saying who holds it. Try another.' },
        { text: 'such interventions benefit wealthier neighbourhoods disproportionately.', label: 'Core claim', hint: '' },
      ],
      core: 2,
      summary: 'The last part is the claim. The words before it turn the argument and keep the writers at a distance from the view.',
      reference: '“such interventions” points back to installing vegetation across dense districts.',
      plain: 'But some would say these projects help richer areas more than is fair.',
      job: 'Raises a counter-argument.',
      items: [
        { text: 'it could be argued that', type: 'stance', kind: soft },
        { text: 'interventions', type: 'word', kind: 'Academic word · noun' },
        { text: 'disproportionately', type: 'word', kind: 'Academic word · adverb' },
      ],
      task: {
        label: 'say who is arguing',
        instruction: 'The sentence does not say who holds this view. Rewrite it so that someone does: critics, residents, some researchers.',
        stimulus: 'It could be argued that such interventions benefit wealthier neighbourhoods disproportionately.',
        helpers: ['critics argue that', 'some researchers'],
      },
    },
  },
};
