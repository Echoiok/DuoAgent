'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {render,webUrl}=require('../app/markdown');
test('Headings, ordered lists, tables and annotated code stay readable',()=>{
  const md=['## 清单','2. 狗','3. 猫','','- **完成**','- \x60ok\x60','> quote',
    '|来源|结果|','|---|:---:|','|a|b|','\x60\x60\x60js','const x = "<img>"; // hi','\x60\x60\x60'].join('\r\n');
  const html=render(md);
  for(const token of ['role="heading"','<ol start="2">','<ul>','<b>完成</b>','<code>ok</code>','<blockquote>','<table>','<td>b</td>','hl-key','hl-comment','hl-string','&lt;img&gt;'])assert.ok(html.includes(token),token);
});
test('Only HTTPS destinations are actionable. No untrusted resources or raw HTML are loaded',()=>{
  for(const s of [undefined,'file:///x','javascript:alert(1)','https://user:pass@example.com','http://example.com','https://invalid uri','https://example.com"','https://example.com/\\test','https://a/'+'x'.repeat(2050)])assert.equal(webUrl(s),'');
  const html=render('[网页](https://example.com/?x=1&y=2) [本机](file:///x) ![像素](https://example.org/a.png) <img src="x"> <script>bad</script>');
  assert.equal((html.match(/data-act=/g)||[]).length,1);
  assert.match(html,/data-key="https:\/\/example.com\/\?x=1&amp;y=2"/);
  assert.doesNotMatch(html,/<img|<script|<a |<iframe|file:|example\.org|src="x"/);
  assert.match(html,/本机/);
});
test('Partial streamed fences and code cannot create active markup',()=>{
  assert.doesNotMatch(render('\x60\x60\x60html\n<img><style>'),/<img|<style/);
  assert.doesNotMatch(render('\x60\x60\x60js\n// [x](https://example.com/)\n\x60\x60\x60'),/data-act/);
  assert.equal(render('['.repeat(30000)).length,30011);
});
