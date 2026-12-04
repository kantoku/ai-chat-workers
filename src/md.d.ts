// wrangler.jsonc の rules で、.md は文字列として読み込まれる
declare module '*.md' {
  const text: string;
  export default text;
}
