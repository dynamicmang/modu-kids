const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
function section(source, from, to) {
  const start = source.indexOf(from);
  const end = source.indexOf(to, start + from.length);
  assert(start >= 0 && end > start);
  return source.slice(start, end);
}

const remoteKo = { name: 'Korean network', lang: 'ko-KR', localService: false, default: true };
const remoteEn = { name: 'English network', lang: 'en-US', localService: false };
const unknownKo = { name: 'Unknown', lang: 'ko-KR' };
const localKo = { name: '유나', lang: 'ko_KR', localService: true };
const localEn = { name: 'English device', lang: 'en-GB', localService: true };
let voices = [remoteKo, remoteEn, unknownKo];
let voiceAllowed = true;
const spoken = [];
const speechSynthesis = new EventTarget();
speechSynthesis.getVoices = () => voices;
speechSynthesis.cancel = () => {};
speechSynthesis.speak = utterance => {
  spoken.push(utterance);
  utterance.onstart?.();
  utterance.onend?.();
};
const window = new EventTarget();
window.speechSynthesis = speechSynthesis;
window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
const document = new EventTarget();
document.documentElement = { dataset: {} };
const voiceStatus = { addEventListener() {} };
const voiceGuide = {};
const languageGuide = {};
const hint = {}, picture = {}, question = {};
const prompt = {
  classList: { add() {}, remove() {}, toggle() {} },
  setAttribute(name, value) { this[name] = value; },
  querySelector: selector => selector === '.pic' ? picture : hint
};
const ui = {
  '#koVoiceStatus': voiceStatus, '#koVoiceTest': voiceStatus, '#koVoiceGuide': voiceGuide,
  '#prompt': prompt, '#quizQuestion': question, '#voiceGuideButton': languageGuide, '#mode-quiz': { lastChild: {} }, '#foot': {}
};
const item = { ch: 'A', word: 'apple', pic: '🍎' };
const context = vm.createContext({
  window, document, speechSynthesis, SpeechSynthesisUtterance: window.SpeechSynthesisUtterance,
  CustomEvent, localStorage: { getItem: () => JSON.stringify({ voice: voiceAllowed }) },
  setTimeout() {}, clearTimeout() {}, soundTrouble() {},
  $: selector => ui[selector], S: { sound: true },
  quiz: { n: 0, qs: [item] }, state: { set: 'word' }, isEn: () => true,
  isPicQuiz: () => true, isBWord: () => false, isWord: () => true,
  promptSeq: it => [[it.word, 'en-US']], SPK: '', QUIZ_HELP: {}
});
vm.runInContext(read('assets/data.js'), context);
const color = read('yogijogi/yogijogi.html');
vm.runInContext(section(color, 'const koVoiceStatus', 'const PRAISE') + '\nthis.color = { speak };', context);
const language = read('language-playground/language-playground.html');
vm.runInContext(section(language, '/* ---------- 기기에 설치된 목소리', 'const KO =') +
  section(language, 'function playPrompt(', 'function startQuiz(') +
  section(language, 'function syncQuizPrompt(', 'function renderQuiz(') +
  section(language, 'function syncVoiceUI(', 'function render(anim)') +
  '\nthis.language = { speakSeq, playPrompt };', context);

(async () => {
  assert.equal(window.ModuData.localVoice('ko-KR'), null);
  assert.match(voiceStatus.textContent, /기기에 설치된 한국어 음성을 찾지 못했어요/);
  assert.equal(voiceGuide.hidden, false);
  assert.equal(context.color.speak('색칠해 봐요.'), undefined);
  assert.equal(await context.language.speakSeq([['안녕', 'ko-KR'], ['Hello', 'en-US']]), false);
  await context.language.playPrompt(item, false);
  assert.equal(picture.textContent, 'apple');
  assert.equal(hint.innerHTML, '보고 골라요');
  assert.equal(spoken.length, 0, 'remote, unclassified and default voices are never submitted');

  voices = [remoteKo, remoteEn, localKo];
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(voiceGuide.hidden, true, 'returning from settings updates the voice advice');
  assert.match(voiceStatus.textContent, /유나/);
  assert.equal(languageGuide.hidden, false, 'the English quiz still needs a matching voice');
  assert.equal(context.color.speak('붓으로 칠해요.').voice, localKo);
  assert.equal(spoken[0].lang, 'ko-KR');
  assert.equal(spoken[0].rate, .9);
  assert.equal(await context.language.speakSeq([['안녕', 'ko-KR'], ['Hello', 'en-US']]), true);
  assert.deepEqual(spoken.map(u => u.voice), [localKo, localKo]);

  voices.push(localEn);
  document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(languageGuide.hidden, true);
  await context.language.playPrompt(item, false);
  assert.equal(spoken.at(-1).voice, localEn, 'the English game may use an installed English voice');
  voiceAllowed = false;
  assert.equal(await context.language.speakSeq([['안녕', 'ko-KR']]), false);
  assert.equal(context.color.speak('색칠해 봐요.'), undefined);
  assert.equal(spoken.length, 3);
  console.log('PASS voice: explicit on-device voices only, visual quiz without a matching voice, and parent mute.');
})().catch(error => { console.error(error); process.exitCode = 1; });
