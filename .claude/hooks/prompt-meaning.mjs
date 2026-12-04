// UserPromptSubmit: give the prompt meaning. Match its words to ontology terms and add their definitions.
import { readStdin, emit, loadOntology, matchTerms, describe } from './lib.mjs';

const { prompt = '' } = readStdin();
const hits = matchTerms(prompt, loadOntology(), Infinity);
// At most 6 terms and 3,000 characters per prompt, so a long prompt cannot flood the context.
const MAX_TERMS = 6, MAX_CHARS = 3000;
if (hits.length) {
  const shown = hits.slice(0, MAX_TERMS);
  let text = [
    'MEANING (from 2-customer-value-model/ontology.md). Use these definitions. If a term is TO CONFIRM, say so and ask before you rely on it.',
    ...shown.map(describe),
  ].join('\n');
  if (text.length > MAX_CHARS) text = text.slice(0, MAX_CHARS) + '…';
  if (hits.length > shown.length) text += `\n${hits.length - shown.length} more term(s) matched and were left out. Read them in 2-customer-value-model/ontology.md if you need them.`;
  emit('UserPromptSubmit', text);
}
