import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, posix, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import MarkdownIt from 'markdown-it';
import { katex } from '@mdit/plugin-katex';

const require = createRequire(import.meta.url);
const project = fileURLToPath(new URL('../', import.meta.url));
const md = new MarkdownIt({ html: false }).use(katex, { trust: false, maxExpand: 200 });
const escape = md.utils.escapeHtml;
const imageTypes = /\.(avif|gif|jpe?g|png|webp)$/i;
const courseOrder = new Intl.Collator('zh-CN', { numeric: true });
const reflectionCourses = ['ADS', '计算机组成'];
const href = (path) => path.split('/').map(encodeURIComponent).join('/');

function relativeHref(from, to) {
  return href(posix.relative(posix.dirname(from), to));
}

function decoded(value) {
  try { return decodeURIComponent(value).normalize('NFC'); }
  catch { return value.normalize('NFC'); }
}

function anchorName(text) {
  return text.normalize('NFC').toLowerCase().trim()
    .replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'heading';
}

function plainInline(token) {
  return token.children.map(child =>
    ['text', 'code_inline', 'image', 'math_inline', 'obsidian'].includes(child.type)
      ? child.content
      : child.type === 'softbreak' ? ' ' : '').join('').trim();
}

function listFiles(directory, prefix = '') {
  return readdirSync(resolve(directory, prefix), { withFileTypes: true }).flatMap(entry => {
    if (entry.name.startsWith('.')) return [];
    const name = posix.join(prefix, entry.name);
    if (entry.isDirectory()) return listFiles(directory, name);
    return entry.isFile() ? [name] : [];
  });
}

function readNote(source, key) {
  const body = readFileSync(resolve(source, key), 'utf8')
    .replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
    .replace(/^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/, '');
  const course = key.includes('/') ? key.split('/')[0] : '其他课程';
  const filename = posix.basename(key).slice(0, -3);
  const datePrefix = /^(\d{4}-\d{2}-\d{2})[ _-]+(.+)$/.exec(filename);
  const parsedDate = datePrefix ? new Date(datePrefix[1] + 'T00:00:00Z') : null;
  const date = parsedDate && Number.isFinite(parsedDate.getTime())
    && parsedDate.toISOString().slice(0, 10) === datePrefix[1] ? datePrefix[1] : '';
  const publishedPath = 'read/' + key.replace(/\.md$/i, '.html');
  const tokens = md.parse(body, {});
  const title = tokens[0]?.tag === 'h1' ? plainInline(tokens.splice(0, 3)[1]) : '';
  const headings = new Map();
  const usedIds = new Set();
  const toc = [];

  for (const [index, token] of tokens.entries()) {
    if (token.type !== 'heading_open') continue;
    if (token.tag === 'h1') token.tag = tokens[index + 2].tag = 'h2';
    const label = plainInline(tokens[index + 1]);
    const slug = anchorName(label);
    const base = 'section-' + slug;
    let id = base;
    for (let suffix = 2; usedIds.has(id); suffix++) id = base + '-' + suffix;
    usedIds.add(id);
    if (!headings.has(slug)) headings.set(slug, id);
    token.attrSet('id', id);
    if (token.tag === 'h2') toc.push({ label, id });
  }

  const summary = tokens.find((token, i) => token.type === 'inline'
    && tokens[i - 1]?.type === 'paragraph_open' && tokens[i - 1].level === 0);
  const description = summary ? plainInline(summary) : '';
  return {
    key: key.normalize('NFC'), course, publishedPath, tokens, headings, toc,
    title: title || (date ? datePrefix[2] : filename), date,
    summary: description.length > 98 ? description.slice(0, 97) + '…' : description,
  };
}

function locate(entries, from, target, allowShortName) {
  if (!target.startsWith('/')) {
    const local = entries.get(posix.normalize(posix.join(posix.dirname(from.key), target)));
    if (local) return local;
  }
  const exact = entries.get(posix.normalize(target.replace(/^\/+/, '')));
  if (exact || !allowShortName || target.includes('/')) return exact;
  const matches = [...entries.values()].filter(entry => posix.basename(entry.key) === target);
  return matches.length === 1 ? matches[0] : undefined;
}

function noteHref(env, target, wiki = false) {
  const [path, ...hashParts] = target.split('#');
  const file = decoded(path);
  const fragment = decoded(hashParts.join('#'));
  const name = /\.md$/i.test(file) ? file : file + '.md';
  const note = file ? locate(env.notes, env.note, name, wiki) : env.note;
  if (!note) return null;
  const to = note === env.note && fragment ? '' : relativeHref(env.note.publishedPath, note.publishedPath);
  if (!fragment) return to;
  const id = note.headings.get(anchorName(fragment)) ?? fragment;
  return to + '#' + encodeURIComponent(id);
}

function imageHref(env, target, wiki) {
  if (/^https:\/\//i.test(target)) return target;
  const image = locate(env.images, env.note, decoded(target), wiki);
  if (!image) return null;
  env.usedImages.add(image);
  return relativeHref(env.note.publishedPath, image.publishedPath);
}

function imageMarkup(src, alt, width) {
  if (!src) return '<span class="unpublished">图片未发布 · ' + escape(alt) + '</span>';
  return '<img loading="lazy" decoding="async" src="' + escape(src) + '" alt="' + escape(alt) + '"' +
    (/^[1-9]\d{0,3}$/.test(width) ? ' width="' + width + '"' : '') + '>';
}

md.inline.ruler.before('link', 'obsidian', (state, silent) => {
  const start = state.pos;
  if (state.src[start] !== '[' && state.src[start] !== '!') return false;
  const match = /^(!?)\[\[([^\]\n]+)\]\]/.exec(state.src.slice(start, state.posMax));
  if (!match || state.linkLevel > 0) return false;
  if (!silent) {
    const [target, alias = ''] = match[2].split('|', 2);
    const token = state.push('obsidian', '', 0);
    token.content = alias || target;
    token.meta = { target: target.trim(), alias: alias.trim(), embedded: match[1] === '!' };
  }
  state.pos += match[0].length;
  return true;
});

md.renderer.rules.obsidian = (tokens, index, _options, env) => {
  const { target, alias, embedded } = tokens[index].meta;
  if (embedded && imageTypes.test(target)) {
    const dimensions = /^(\d+)(?:x\d+)?$/.exec(alias);
    return imageMarkup(imageHref(env, target, true), dimensions ? posix.basename(target) : alias || posix.basename(target), dimensions?.[1]);
  }
  const label = escape(alias || target.replace(/^.*\//, '').replace(/^#/, ''));
  const to = noteHref(env, target, true);
  return to ? '<a href="' + escape(to) + '">' + label + '</a>' : '<span class="unpublished">' + label + '</span>';
};

md.renderer.rules.link_open = (tokens, index, options, env, renderer) => {
  const token = tokens[index];
  const target = token.attrGet('href');
  if (target?.startsWith('#') || (!/^(?:[\w+.-]+:|\/\/)/.test(target ?? '') && /\.md(?:#|$)/i.test(target ?? ''))) {
    const to = noteHref(env, target);
    if (to) token.attrSet('href', to);
    else {
      token.attrs = token.attrs.filter(([attribute]) => attribute !== 'href');
      token.attrJoin('class', 'unpublished');
    }
  }
  return renderer.renderToken(tokens, index, options);
};

md.renderer.rules.image = (tokens, index, options, env, renderer) => {
  const item = tokens[index];
  const alt = renderer.renderInlineAsText(item.children, options, env);
  return imageMarkup(imageHref(env, item.attrGet('src'), false), alt);
};

function prepareCallouts(tokens) {
  const quotes = [];
  for (const [index, token] of tokens.entries()) {
    if (token.type === 'blockquote_close') token.meta = quotes.pop();
    if (token.type !== 'blockquote_open') continue;
    const inline = tokens[index + 2];
    const header = tokens[index + 1]?.type === 'paragraph_open' && inline?.type === 'inline'
      ? /^\[!([a-z][a-z0-9-]*)\]([+-]?)[ \t]*(.*)$/i.exec(inline.content.split('\n')[0])
      : null;
    if (header) {
      const [, kind, fold, title] = header;
      token.meta = { fold, title: title || (kind.toLowerCase() === 'answer' ? '参考答案' : kind) };
      const nextLine = inline.children.findIndex(child => ['softbreak', 'hardbreak'].includes(child.type));
      inline.children = nextLine < 0 ? [] : inline.children.slice(nextLine + 1);
      if (nextLine < 0) tokens[index + 1].hidden = tokens[index + 3].hidden = true;
    }
    quotes.push(token.meta);
  }
}

md.renderer.rules.blockquote_open = (tokens, index, options, _env, renderer) => {
  const { meta } = tokens[index];
  if (!meta) return renderer.renderToken(tokens, index, options);
  const title = escape(meta.title);
  if (!meta.fold) return '<aside class="callout"><p class="callout-title">' + title + '</p>\n';
  return '<details class="callout"' + (meta.fold === '+' ? ' open' : '') + '><summary>' + title + '</summary>\n';
};

md.renderer.rules.blockquote_close = (tokens, index, options, _env, renderer) => {
  const { meta } = tokens[index];
  return meta ? (meta.fold ? '</details>\n' : '</aside>\n') : renderer.renderToken(tokens, index, options);
};

function layout(path, title, main, isNote = false) {
  const siteHome = relativeHref(path, '../index.html');
  const notesHome = relativeHref(path, 'index.html');
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f7f5fa">
  <title>${escape(title)} · PRISM</title>
  <link rel="stylesheet" href="${relativeHref(path, '../notes.css')}">
  ${isNote ? '<link rel="stylesheet" href="' + relativeHref(path, '_assets/katex/katex.min.css') + '">' : ''}
</head>
<body>
  <a class="skip" href="#main">跳到正文</a>
  <header class="site-header">
    <nav class="site-nav" aria-label="主导航">
      <a class="site-mark" href="${siteHome}">PRISM</a>
      ${isNote ? `<a href="${notesHome}">全部课程感悟</a>` : '<a href="' + siteHome + '">返回主页</a>'}
    </nav>
  </header>
  ${main}
</body>
</html>
`;
}

function reflectionDate(date) {
  return date ? `<time datetime="${date}">${date}</time>` : '';
}

function indexPage(notes) {
  const entries = Map.groupBy(notes, note => note.course);
  const groups = new Map(reflectionCourses.map(course => [course, entries.get(course) ?? []]));
  for (const [course, items] of entries) {
    if (!groups.has(course)) groups.set(course, items);
  }
  const sections = [...groups].map(([course, items], index) => `
      <section class="course-group" aria-labelledby="course-${index}">
        <h2 id="course-${index}">${escape(course)}</h2>
        ${items.length ? `<ul class="note-list">
          ${items.map(note => `<li><a href="${href(note.publishedPath)}">
            <span class="note-list-heading">
              <span class="note-title">${escape(note.title)}</span>
              ${reflectionDate(note.date)}
            </span>
            ${note.summary ? '<span class="note-summary">' + escape(note.summary) + '</span>' : ''}
          </a></li>`).join('\n          ')}
        </ul>` : '<p class="course-empty">还没有写下感悟。</p>'}
      </section>`).join('');
  return layout('index.html', '课程感悟', `<main id="main" class="notes-index">
    <h1>课程感悟</h1>
    <p class="notes-lead">记下上课、做题和调实验时，那些终于想通的时刻。（等待我上完课就更新！）</p>
    ${sections}
  </main>`);
}

function notePage(note, env) {
  prepareCallouts(note.tokens);
  const outline = note.toc.length > 1 ? `<nav class="outline" aria-label="本页目录">
        <h2>本页目录</h2>
        <ul>${note.toc.map(({ label, id }) => `<li><a href="#${encodeURIComponent(id)}">${escape(label)}</a></li>`).join('')}</ul>
      </nav>` : '';

  return layout(note.publishedPath, note.title, `<main id="main" class="note-page">
    <header class="note-header">
      <p class="course-label">${escape(note.course)}</p>
      <h1>${escape(note.title)}</h1>
      ${reflectionDate(note.date)}
    </header>
    ${outline}
    <article class="reading" aria-label="感悟正文">
      ${md.renderer.render(note.tokens, md.options, env)}
    </article>
  </main>`, true);
}

function copy(destination, source) {
  mkdirSync(dirname(destination), { recursive: true });
  copyFileSync(source, destination);
}

export function buildNotes({ source = resolve(project, 'notes'), output = resolve(project, 'dist/notes') } = {}) {
  const files = existsSync(source) ? listFiles(source) : [];
  const notes = files.filter(key => /\.md$/i.test(key)).map(key => readNote(source, key))
    .sort((a, b) => courseOrder.compare(a.course, b.course)
      || b.date.localeCompare(a.date) || courseOrder.compare(a.title, b.title));
  const images = new Map(files.filter(key => imageTypes.test(key))
    .map(key => [key.normalize('NFC'), { key: key.normalize('NFC'), source: resolve(source, key), publishedPath: '_assets/images/' + key }]));
  const byKey = new Map(notes.map(note => [note.key, note]));
  const usedImages = new Set();
  const parent = dirname(output);
  mkdirSync(parent, { recursive: true });
  const staging = mkdtempSync(resolve(parent, '.notes-build-'));
  const current = resolve(staging, 'current');
  const previous = resolve(staging, 'previous');
  try {
    mkdirSync(current);
    writeFileSync(resolve(current, 'index.html'), indexPage(notes));
    for (const note of notes) {
      const destination = resolve(current, note.publishedPath);
      mkdirSync(dirname(destination), { recursive: true });
      writeFileSync(destination, notePage(note, { notes: byKey, note, images, usedImages }));
    }
    for (const asset of usedImages) copy(resolve(current, asset.publishedPath), asset.source);
    if (notes.length) {
      const library = dirname(require.resolve('katex/package.json'));
      const location = resolve(current, '_assets/katex');
      const styles = readFileSync(resolve(library, 'dist/katex.min.css'), 'utf8')
        .replace(/,url\(fonts\/[^)]+\) format\("(?:woff|truetype)"\)/g, '');
      mkdirSync(location, { recursive: true });
      writeFileSync(resolve(location, 'katex.min.css'), styles);
      copy(resolve(location, 'LICENSE'), resolve(library, 'LICENSE'));
      const fonts = resolve(library, 'dist/fonts');
      for (const font of readdirSync(fonts).filter(file => file.endsWith('.woff2'))) {
        copy(resolve(location, 'fonts', font), resolve(fonts, font));
      }
    }
    if (existsSync(output)) renameSync(output, previous);
    renameSync(current, output);
  } catch (error) {
    if (!existsSync(output) && existsSync(previous)) renameSync(previous, output);
    throw error;
  } finally {
    if (dirname(staging) === parent && staging.startsWith(parent + sep)) {
      rmSync(staging, { recursive: true, force: true });
    }
  }
  return notes.length;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  console.log(`已生成 ${buildNotes()} 篇课程感悟。`);
}
