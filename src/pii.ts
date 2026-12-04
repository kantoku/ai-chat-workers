// 電話番号・メールアドレス・URL の見つけ方（伏せるときも、案内に無い番号を言っていないか見るときも、この1つを使う）

/** 全角の英数字と記号だけを半角に */
const halfWidth = (t: string): string =>
  t.replace(/[０-９Ａ-Ｚａ-ｚ＋－＠．＿／：（）]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));

const SEP = '[\\s\\-ー－−‐()（）.]*';
// 0 か +81 で始まり、区切りの字をはさんで数字が続くもの（0 のあと9〜10けた）
const PHONE = new RegExp(`(?:\\+81${SEP}\\(?0?|(?<![\\d])\\(?0)(?:${SEP}\\d){9,10}(?!\\d)`, 'g');
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
// ⚠️ 末尾を決め打ちにしない（.tk などをすり抜けた。security-reviewer 2026-12-04）。英字2字以上で終わる「○○.○○」は全部 URL とみる
const URL_RE = /https?:\/\/[^\s"'<>）)」]+|(?<![@\w.-])(?:[a-z0-9-]+\.)+[a-z]{2,}\b(?:\/[^\s"'<>）)」]*)?/gi;
// 年から書いた日付（生年月日など）と、8けた以上の数字（保険証の番号など）
const FULL_DATE = /(?:19|20)\d{2}\s*[年/.-]\s*\d{1,2}\s*[月/.-]\s*\d{1,2}日?|[昭平令SHR]\s?\d{1,2}\s*[年/.]\s*\d{1,2}\s*[月/.]\s*\d{1,2}日?/g;
const LONG_NUMBER = /\d{8,}/g;

function phoneDigits(m: string): string | null {
  let d = m.replace(/\D/g, '');
  if (m.trim().startsWith('+81')) d = '0' + d.slice(2);
  return d.length >= 10 && d.length <= 11 && d.startsWith('0') ? d : null;
}

/** お客さんが書いた電話番号・メールアドレス・年からの日付・長い番号を伏せる（Gemini に送る前と、記録に残す前） */
export function maskPersonal(text: string): string {
  return halfWidth(text)
    .replace(EMAIL, '［メール］')
    .replace(PHONE, (m) => (phoneDigits(m) ? '［電話］' : m))
    .replace(FULL_DATE, '［日付］')
    .replace(LONG_NUMBER, '［番号］');
}

/** 文の中の電話番号（数字だけの形）と URL（小文字）を拾う */
export function findContacts(text: string): string[] {
  const t = halfWidth(text.normalize('NFKC')).replace(EMAIL, ' ');
  const phones = [...t.matchAll(PHONE)].map((m) => phoneDigits(m[0])).filter((d): d is string => Boolean(d));
  const urls = [...t.matchAll(URL_RE)].map((m) => m[0].toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, ''));
  return [...phones, ...urls];
}

/** 案内（とよくある質問）に無い電話番号・URL が text に入っていれば、それを返す */
export function foreignContacts(text: string, allowedText: string): string[] {
  const allowed = new Set(findContacts(allowedText));
  return findContacts(text).filter((c) => !allowed.has(c));
}
