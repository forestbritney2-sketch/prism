import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { buildNotes } from './scripts/build-notes.mjs';

test('builds Obsidian notes, resolves published links and removes outdated output', (t) => {
  const temporary = mkdtempSync(resolve(tmpdir(), 'prism-notes-'));
  const source = resolve(temporary, 'source');
  const output = resolve(temporary, 'dist/notes');
  t.after(() => {
    if (dirname(temporary) === resolve(tmpdir())) rmSync(temporary, { recursive: true, force: true });
  });

  assert.equal(buildNotes({ source, output }), 0);
  const emptyIndex = readFileSync(resolve(output, 'index.html'), 'utf8');
  assert.match(emptyIndex, /<h1>课程感悟<\/h1>/);
  assert.match(emptyIndex, /<h2[^>]*>ADS<\/h2>/);
  assert.match(emptyIndex, /<h2[^>]*>计算机组成<\/h2>/);
  assert.doesNotMatch(emptyIndex, /read\//);

  const save = (path, data) => {
    const destination = resolve(source, path);
    mkdirSync(dirname(destination), { recursive: true });
    writeFileSync(destination, data);
  };

  save('课程 A/第一篇.md', `---
private-property: should-not-appear
---
# 第一篇

正文请 **多算一步** 再展开答案。函数 $x^2$。

## 题目

[[第二篇#小节|跳到小节]]、[普通链接](../B/第二篇.md#小节)、[[私有笔记]]。

![[附件/练习 图.png|256]]

> [!answer]- 展开参考答案
> 这里是答案。

> [!note]+ 展开中的提示
>
> 这里是提示。

\`\`\`txt
[[保留原样]]
\`\`\`

<script>应当是普通文本</script>
`);
  save('B/第二篇.md', '# 第二篇\n\n## 小节\n\n内容。');
  save('附件/练习 图.png', 'fixture');
  save('附件/未使用.png', 'unused');

  assert.equal(buildNotes({ source, output }), 2);
  const index = readFileSync(resolve(output, 'index.html'), 'utf8');
  const page = readFileSync(resolve(output, 'read/课程 A/第一篇.html'), 'utf8');
  assert.match(index, /课程 A/);
  assert.match(index, /read\/%E8%AF%BE%E7%A8%8B%20A\/%E7%AC%AC%E4%B8%80%E7%AF%87\.html/);
  assert.match(page, /<strong>多算一步<\/strong>/);
  assert.match(page, /class="katex"/);
  assert.match(page, /<details class="callout"><summary>展开参考答案<\/summary>\s*<p>这里是答案。/);
  assert.match(page, /<details class="callout" open><summary>展开中的提示<\/summary>\s*<p>这里是提示。/);
  assert.match(page, /href="\.\.\/B\/%E7%AC%AC%E4%BA%8C%E7%AF%87\.html#section-%E5%B0%8F%E8%8A%82">跳到小节/);
  assert.match(page, /href="\.\.\/B\/%E7%AC%AC%E4%BA%8C%E7%AF%87\.html#section-%E5%B0%8F%E8%8A%82">普通链接/);
  assert.match(page, /<span class="unpublished">私有笔记<\/span>/);
  assert.match(page, /<img[^>]*alt="练习 图\.png" width="256">/);
  assert.match(page, /\[\[保留原样\]\]/);
  assert.doesNotMatch(page, /private-property|<script>/);
  assert.equal(existsSync(resolve(output, '_assets/images/附件/练习 图.png')), true);
  assert.equal(existsSync(resolve(output, '_assets/images/附件/未使用.png')), false);
  rmSync(resolve(source, 'B/第二篇.md'));

  assert.equal(buildNotes({ source, output }), 1);
  assert.equal(existsSync(resolve(output, 'read/B/第二篇.html')), false);

  save('ADS/2026-11-30 较早的一篇.md', '只有正文。');
  save('ADS/2026-12-01 较新的一篇.md', '# 较新的一篇\n\n正文。');
  save('ADS/2026-02-30 写错日期的一篇.md', '# 写错日期的一篇\n\n正文。');
  assert.equal(buildNotes({ source, output }), 4);
  const datedIndex = readFileSync(resolve(output, 'index.html'), 'utf8');
  const olderPage = readFileSync(resolve(output, 'read/ADS/2026-11-30 较早的一篇.html'), 'utf8');
  assert.match(datedIndex, /较新的一篇[\s\S]*较早的一篇[\s\S]*写错日期的一篇/);
  assert.match(datedIndex, /<time datetime="2026-12-01">2026-12-01<\/time>/);
  assert.match(olderPage, /<h1>较早的一篇<\/h1>/);
  assert.match(olderPage, /<time datetime="2026-11-30">2026-11-30<\/time>/);
  assert.doesNotMatch(datedIndex, /datetime="2026-02-30"/);
});
