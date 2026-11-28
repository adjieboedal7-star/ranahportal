import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildResultsCsv,
  calculateExamScore,
  formatPointsPerQuestion,
  getGradesBySubject,
  parseDocumentQuestions,
} from './questionParser';

test('parseDocumentQuestions parses standard numbered questions and answers', () => {
  const sample = `
1. Secara etimologis, kata sejarah berasal dari bahasa Arab yaitu syajaratun yang berarti ....
A. Pohon
B. Batu prasasti
C. Cerita rakyat
D. Masa lampau
Jawaban: A

2) Kerajaan Hindu tertua di Indonesia adalah ....
A) Tarumanegara
B) Majapahit
C) Kutai
D) Sriwijaya
Kunci Jawaban: C
`;

  const parsed = parseDocumentQuestions(sample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].number, 1);
  assert.equal(parsed[0].options.A, 'Pohon');
  assert.equal(parsed[0].answer, 'A');
  assert.equal(parsed[1].number, 2);
  assert.equal(parsed[1].options.C, 'Kutai');
  assert.equal(parsed[1].answer, 'C');
});

test('parseDocumentQuestions supports multi-line stems and ignores incomplete blocks', () => {
  const sample = `
1. Tokoh yang mencetuskan istilah sosiologi
dan dijuluki Bapak Sosiologi adalah ....
A. Karl Marx
B. Auguste Comte
C. Max Weber
Kunci: B

2. Soal tanpa pilihan yang cukup
A. Hanya satu pilihan
`;

  const parsed = parseDocumentQuestions(sample);
  assert.equal(parsed.length, 1);
  assert.match(parsed[0].text, /istilah sosiologi dan dijuluki/);
  assert.equal(parsed[0].answer, 'B');
});

test('calculateExamScore computes exact 100 for 15 Sejarah questions and 20 Sosiologi questions', () => {
  const sejarahQuestions = Array.from({ length: 15 }, (_, i) => ({
    number: i + 1,
    text: `Soal Sejarah ${i + 1}`,
    options: { A: '1', B: '2', C: '3', D: '4' },
    answer: 'A',
  }));
  const allSejarahCorrect = Object.fromEntries(sejarahQuestions.map((_, i) => [String(i), 'A']));
  const resSejarah = calculateExamScore(sejarahQuestions, allSejarahCorrect);
  assert.equal(resSejarah.total, 15);
  assert.equal(resSejarah.correct, 15);
  assert.equal(resSejarah.score, 100);
  assert.equal(formatPointsPerQuestion(15), '6,67');

  const sosiologiQuestions = Array.from({ length: 20 }, (_, i) => ({
    number: i + 1,
    text: `Soal Sosiologi ${i + 1}`,
    options: { A: '1', B: '2', C: '3', D: '4' },
    answer: 'B',
  }));
  const allSosiologiCorrect = Object.fromEntries(sosiologiQuestions.map((_, i) => [String(i), 'B']));
  const resSosiologi = calculateExamScore(sosiologiQuestions, allSosiologiCorrect);
  assert.equal(resSosiologi.total, 20);
  assert.equal(resSosiologi.correct, 20);
  assert.equal(resSosiologi.score, 100);
  assert.equal(resSosiologi.pointsPerQuestion, 5);
  assert.equal(formatPointsPerQuestion(20), '5');
});

test('calculateExamScore computes correct counts and rounded percentage for partial answers', () => {
  const questions = [
    { number: 1, text: 'Q1', options: { A: '1', B: '2' }, answer: 'A' },
    { number: 2, text: 'Q2', options: { A: '1', B: '2' }, answer: 'B' },
    { number: 3, text: 'Q3', options: { A: '1', B: '2' }, answer: 'A' },
  ];

  const res = calculateExamScore(questions, { '0': 'a', '1': 'A' });
  assert.equal(res.total, 3);
  assert.equal(res.answered, 2);
  assert.equal(res.correct, 1);
  assert.equal(res.score, 33);
});

test('getGradesBySubject returns expected class lists', () => {
  assert.deepEqual(getGradesBySubject('Sejarah'), ['X 1', 'X 2', 'X 3', 'X 4', 'X 5']);
  assert.deepEqual(getGradesBySubject('Sosiologi'), ['X 6', 'X 7', 'X 8', 'X 9', 'X 10']);
});

test('buildResultsCsv escapes quotes and formats rows cleanly', () => {
  const csv = buildResultsCsv([
    {
      id: 'r1',
      studentName: 'Budi "Santoso"',
      grade: 'X 1',
      subject: 'Sejarah',
      examTitle: 'UTS Sejarah',
      finishedAt: '28 Nov 2026',
      score: 100,
      answeredCount: 2,
      totalQuestions: 2,
      status: 'Selesai Normal',
    },
  ]);

  const lines = csv.split('\n');
  assert.equal(lines.length, 2);
  assert.match(lines[1], /"Budi ""Santoso"""/);
  assert.match(lines[1], /"2\/2",100,"Selesai Normal"/);
});
