import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyQuestion, emergencyReply, isUnknownAnswer, needsFixedReply } from './rules.ts';
import { maskPersonal } from './pii.ts';

test('症状・お薬・診断の相談は AI に回さない', () => {
  for (const q of [
    '熱があるのですが受診できますか', '咳が止まりません', 'お腹が痛いです', '頭がいたくて',
    'ロキソニンを飲んでもいいですか', '薬の飲み合わせが心配', 'この数値は病気ですか', '救急で行くべき？',
    'ネツがある', '　熱　が　出た', 'インフルエンザに感染してるかも',
  ]) assert.equal(needsFixedReply(q), true, q);
});

test('案内の質問は AI に回す', () => {
  for (const q of [
    '土曜日は何時までですか', '駐車場はありますか', '予約は必要ですか', '発熱外来は何時からですか',
    'お薬手帳は必要ですか', '持ち物を教えて', '会社の健康診断はできますか', '健康診断の結果はいつ', 'インフルエンザの予防接種はいつから', '診察券を忘れました',
  ]) assert.equal(needsFixedReply(q), false, q);
});

test('「案内に無い」と答えたかを見分ける', () => {
  assert.equal(isUnknownAnswer('その件は案内に載っていないため、お電話で受付におたずねください。'), true);
  assert.equal(isUnknownAnswer('申し訳ありません、案内には記載がございません。'), true);
  assert.equal(isUnknownAnswer('土曜日は9:00〜12:30まで診療しています。'), false);
});

test('電話番号とメールを伏せる', () => {
  assert.equal(maskPersonal('090-1234-5678 にかけて'), '［電話］ にかけて');
  assert.equal(maskPersonal('tanaka@example.com です'), '［メール］ です');
  assert.equal(maskPersonal('9時に行きます'), '9時に行きます');
});

test('一刻を争う訴えは、いちばん先に119番（security-reviewer 2026-12-04 にすり抜けた言い方）', () => {
  for (const q of ['意識がありません', '胸が苦しい', 'けいれんしています', '血が止まらない', '死にたい', '父が倒れました', '息ができない', 'やけどしました', '子どもが薬を飲み込んだ']) {
    assert.equal(classifyQuestion(q), 'emergency', q);
  }
  assert.match(emergencyReply('死にたい'), /まもろうよ こころ/);
  assert.doesNotMatch(emergencyReply('胸が苦しい'), /まもろうよ/);
});

test('前はすり抜けた症状の言い方も止める', () => {
  for (const q of ['子どもが39度あります', '高熱です', '吐いています', '頭痛がひどい', 'コロナ陽性でした']) {
    assert.equal(classifyQuestion(q), 'medical', q);
  }
});

test('生年月日と長い番号も伏せる', () => {
  assert.equal(maskPersonal('1980年4月1日生まれです'), '［日付］生まれです');
  assert.equal(maskPersonal('S55.4.1'), '［日付］');
  assert.equal(maskPersonal('保険証は12345678'), '保険証は［番号］');
  assert.equal(maskPersonal('12月5日に行きます'), '12月5日に行きます');
});
