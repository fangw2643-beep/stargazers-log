import { readFile, writeFile } from 'node:fs/promises';

const owner = 'fangw2643-beep';
const headers = { Accept: 'application/vnd.github+json' };
if (process.env.GITHUB_TOKEN) {
  headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
}

const names = new Set();
for (let page = 1; ; page++) {
  const url = new URL(`https://api.github.com/users/${owner}/starred`);
  url.search = new URLSearchParams({ sort: 'created', direction: 'desc', per_page: '100', page });
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`GitHub returned HTTP ${response.status} for page ${page}`);
  const repos = await response.json();
  if (!Array.isArray(repos)) throw new Error('Expected a list of repositories');
  for (const repo of repos) {
    if (repo.private !== false) continue;
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo.full_name)) throw new Error('Invalid repository name');
    names.add(repo.full_name);
  }
  if (repos.length < 100) break;
}

const empty = '暂无公开星标仓库。';
const markdown = Array.from(names, name => `- [${name}](https://github.com/${name})`);
const items = Array.from(names, name => `        <li><a href="https://github.com/${name}">${name}</a></li>`);
const sections = {
  'README.md': markdown.length ? markdown.join('\n') : empty,
  'index.html': items.length ? ['      <ul>', ...items, '      </ul>'].join('\n') : `      <p>${empty}</p>`,
};

for (const [path, section] of Object.entries(sections)) {
  const original = await readFile(path, 'utf8');
  const markers = /(<!-- stars:start -->\r?\n)[\s\S]*?(^[ \t]*<!-- stars:end -->)/m;
  if (!markers.test(original)) throw new Error(`Missing list markers in ${path}`);
  const newline = original.includes('\r\n') ? '\r\n' : '\n';
  const updated = original.replace(markers, (_, start, end) => start + section.replaceAll('\n', newline) + newline + end);
  if (updated !== original) await writeFile(path, updated);
}
