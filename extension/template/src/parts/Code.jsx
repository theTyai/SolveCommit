/** A solution with line numbers and light highlighting: comments, strings, numbers and keywords. No library, so it stays small. */
const HASH = ['py', 'rb', 'sh', 'pl', 'r', 'jl', 'ex', 'nim'];
const DASH = ['sql', 'hs', 'lua'];
const WORDS = new Set(
  `abstract and as async auto await begin bool boolean break byte case catch char class const constexpr continue def default defer delete do double elif else elsif
  end enum except export extends extern false final finally float fn for foreach from func function global go group having if implements import impl in include
  inline instanceof int interface is join lambda left let limit long match mod mut namespace new nil None not null nullptr on operator or order override package pass
  private protected pub public raise range return select self short signed sizeof static string String struct super switch template then this throw throws trait True False
  true try type typedef typename union unless unsigned update use using val var vector virtual void when where while with yield`
    .split(/\s+/)
    .flatMap((w) => [w, w.toUpperCase()]),
);

/** [kind, text] pairs that add up to the whole text. */
export function tokens(text, lang) {
  const comment = HASH.includes(lang) ? '#[^\\n]*' : DASH.includes(lang) ? '--[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)' : '\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?(?:\\*\\/|$)|^[ \\t]*#[^\\n]*';
  const string = `${lang === 'py' ? '"""[\\s\\S]*?(?:"""|$)|\'\'\'[\\s\\S]*?(?:\'\'\'|$)|' : ''}"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*'|\`(?:\\\\.|[^\`\\\\])*\``;
  const parts = new RegExp(`(?<c>${comment})|(?<s>${string})|(?<n>\\b\\d[\\w.]*)|(?<w>[A-Za-z_]\\w*)`, 'gm');
  const out = [];
  let at = 0;
  for (const m of text.matchAll(parts)) {
    if (m.index > at) out.push(['', text.slice(at, m.index)]);
    const { c, s, n } = m.groups;
    out.push([c !== undefined ? 'c' : s !== undefined ? 's' : n !== undefined ? 'n' : WORDS.has(m[0]) ? 'k' : '', m[0]]);
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(['', text.slice(at)]);
  return out;
}

export function Code({ text, lang }) {
  const code = text.replace(/\n+$/, '');
  const lines = code.split('\n').length;
  return (
    <div className="code-body" tabIndex={0} role="region" aria-label="Code">
      <pre className="gutter" aria-hidden="true">{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
      <pre><code>{tokens(code, lang).map(([kind, part], i) => (kind ? <span key={i} className={`t-${kind}`}>{part}</span> : part))}</code></pre>
    </div>
  );
}
