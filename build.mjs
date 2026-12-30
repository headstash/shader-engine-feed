#!/usr/bin/env node
// Writes feed.json from posts/, scenes/ and `released` (README.md says how each is written).
//   node build.mjs --commit <sha>    the commit whose files the studio fetches
//   node build.mjs --check           only looks; says what is wrong and what is held back
//   node build.mjs --release <version>   that version is public now: it goes into `released`, and wherever "next" was needed
// Ends with 1, writing nothing, when something is wrong. Node, nothing installed.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = process.env.FEED_ROOT || dirname(fileURLToPath(import.meta.url));
const VERSION = /^\d{4}\.\d{2}\.\d{2}\.\d{4}$/;
if (process.argv.includes('--release')) {
	const version = process.argv[process.argv.indexOf('--release') + 1], swap = (file, from, to) => { const was = readFileSync(file, 'utf8'), now = was.replace(from, to); if (now !== was) { writeFileSync(file, now); console.log(`${file}: ${version}`); } };
	if (!VERSION.test(version ?? '') || version < readFileSync(join(root, 'released'), 'utf8').trim()) { console.error('usage: node build.mjs --release <year.month.day.time>, no earlier than the one in `released`'); process.exit(2); }
	writeFileSync(join(root, 'released'), `${version}\n`);
	for (const f of readdirSync(join(root, 'posts')).filter(f => f.endsWith('.md'))) swap(join(root, 'posts', f), /^(needs: |- \[[^\]]+\]\([^)]+\) \(needs )next\b/gm, `$1${version}`);
	for (const e of existsSync(join(root, 'scenes')) ? readdirSync(join(root, 'scenes')) : []) { const f = join(root, 'scenes', e, 'scene.json'); if (existsSync(f)) swap(f, /("needs"\s*:\s*")next"/, `$1${version}"`); }
	// (the newer built-in scenes given out until now come with it: a studio of that version is offered them no more)
	const list = join(root, 'examples.json');
	if (existsSync(list)) writeFileSync(list, JSON.stringify(Object.fromEntries(Object.entries(JSON.parse(readFileSync(list, 'utf8'))).map(([n, e]) => [n, { ...e, until: e.until || version }])), null, '\t') + '\n');
	process.exit(0);
}
const check = process.argv.includes('--check'), commit = process.argv[process.argv.indexOf('--commit') + 1];
if (!check && !/^[0-9a-f]{7,64}$/.test(commit ?? '')) { console.error('usage: node build.mjs --commit <sha> | --check'); process.exit(2); }

const wrong = [], held = [];
const released = readFileSync(join(root, 'released'), 'utf8').trim();
if (!VERSION.test(released)) wrong.push(`released: "${released}" is no version`);
// what a post may need: "next" (no version yet) or a version later than the public one is held back
const version = (v, where) => { if (v && v !== 'next' && !VERSION.test(v)) wrong.push(`${where}: "${v}" is no version`); return v ?? ''; };
const waits = v => v === 'next' || v > released;
const list = folder => existsSync(join(root, folder)) ? readdirSync(join(root, folder), { withFileTypes: true }).filter(e => !e.name.startsWith('.')) : [];
const picture = (path, where) => { if (path && !existsSync(join(root, path))) wrong.push(`${where}: no picture ${path}`); return path || undefined; };

function filesIn(folder, below = '') {
	return readdirSync(join(folder, below), { withFileTypes: true }).filter(e => !e.name.startsWith('.')).sort((a, b) => a.name < b.name ? -1 : 1)
		.flatMap(e => e.isDirectory() ? filesIn(folder, `${below}${e.name}/`) : [`${below}${e.name}`]);
}
const scenes = {}, heldScenes = new Set();
for (const entry of list('scenes').filter(e => e.isDirectory())) {
	const name = entry.name, folder = join(root, 'scenes', name), where = `scenes/${name}`;
	const files = filesIn(folder), json = f => files.includes(f) ? JSON.parse(readFileSync(join(folder, f), 'utf8')) : {};
	const about = json('scene.json'), code = files.filter(f => !f.includes('/') && /\.(js|mjs|ts|fs|html)$/.test(f));
	const main = [json('package.json').main?.replace(/^\.\//, ''), 'main.js', 'main.ts', 'main.fs', 'index.js', 'index.html', 'index.fs', ...(code.length === 1 ? code : [])].find(f => files.includes(f));
	if (!main) { wrong.push(`${where}: which file is the scene? Name it main.js, or say "main" in package.json`); continue; }
	const bad = files.find(f => /[\\:*?"<>|]/.test(f) || f.split('/').some(p => p.endsWith('.') || p.endsWith(' ')));
	if (bad) wrong.push(`${where}: Windows can't have a file named ${bad}`);
	if (waits(version(about.needs, where))) { held.push(`${where}: needs ${about.needs}`); heldScenes.add(name); continue; }
	const hash = createHash('sha256');
	for (const f of files) hash.update(f).update('\0').update(readFileSync(join(folder, f)));
	const sized = files.map(f => [f, statSync(join(folder, f)).size]);
	const shot = ['picture.jpg', 'picture.png'].find(f => files.includes(f));
	scenes[name] = { title: about.title || name, about: about.about || undefined, picture: shot && `${where}/${shot}`, needs: about.needs || undefined,
		version: hash.digest('hex').slice(0, 16), main, bytes: sized.reduce((n, [, b]) => n + b, 0), files: sized };
}

// newer built-in scenes (examples.json, written by the studio repository's scripts/feed-example.mjs), their files in examples/
const examples = {};
for (const [name, e] of Object.entries(existsSync(join(root, 'examples.json')) ? JSON.parse(readFileSync(join(root, 'examples.json'), 'utf8')) : {})) {
	const where = `examples.json: ${name}`;
	if (!e.files?.includes(name)) { wrong.push(`${where}: its files don't have the scene itself`); continue; }
	if (!e.needs) wrong.push(`${where}: which version is it for? ("needs")`);
	version(e.until, where);
	const gone = e.files.filter(f => !existsSync(join(root, 'examples', f)));
	if (gone.length) { wrong.push(`${where}: no examples/${gone[0]}`); continue; }
	if (waits(version(e.needs, where))) { held.push(`${where}: needs ${e.needs}`); continue; }
	const hash = createHash('sha256');
	for (const f of e.files) hash.update(f).update('\0').update(readFileSync(join(root, 'examples', f)));
	const sized = e.files.map(f => [f, statSync(join(root, 'examples', f)).size]);
	examples[name] = { needs: e.needs, until: e.until || undefined, version: hash.digest('hex').slice(0, 16), main: name, bytes: sized.reduce((n, [, b]) => n + b, 0), files: sized };
}

const posts = [];
for (const entry of list('posts').filter(e => e.name.endsWith('.md'))) {
	const id = entry.name.slice(0, -3), where = `posts/${entry.name}`, text = readFileSync(join(root, 'posts', entry.name), 'utf8').replace(/\r\n/g, '\n');
	const front = text.match(/^---\n([\s\S]*?)\n---\n/), day = id.match(/^\d{4}-\d{2}-\d{2}(?=-)/)?.[0];
	if (!front || !day) { wrong.push(`${where}: a post is <year-month-day>-<name>.md and starts with --- title: … ---`); continue; }
	const said = Object.fromEntries(front[1].split('\n').filter(Boolean).map(l => [l.slice(0, l.indexOf(':')).trim(), l.slice(l.indexOf(':') + 1).trim()]));
	if (!said.title) wrong.push(`${where}: no title`);
	if (waits(version(said.needs, where))) { held.push(`${where}: needs ${said.needs}`); continue; }
	const blocks = [];
	let heading = null;
	for (const part of text.slice(front[0].length).split(/\n\s*\n|\n(?=- |#|!\[)|(?<=(?:^|\n)#[^\n]*)\n/).map(p => p.trim()).filter(Boolean)) {
		let m;
		if (m = part.match(/^#+\s+(.*)$/)) blocks.push(heading = { kind: 'heading', text: m[1], count: 0 });
		else if (m = part.match(/^!\[[^\]]*\]\((?:\.\.\/)?([^)]+)\)$/)) blocks.push({ kind: 'picture', picture: picture(m[1], where) });
		else if (m = part.match(/^- \[([^\]]+)\]\((example|scene):([^)]+)\)\s*(?:\(needs ([\d.]+|next)\)\s*)?([\s\S]*)$/)) {
			const [, title, kind, name, needs, words] = m, shot = `pictures/${name.replace(/\.\w+$/, '').replace(/\/main$/, '').replaceAll('/', '-')}.jpg`;
			if (waits(version(needs, where))) { held.push(`${where}: ${title} needs ${needs}`); continue; }
			if (kind === 'scene' && heldScenes.has(name)) continue;
			if (kind === 'scene' && !scenes[name]) wrong.push(`${where}: no scene scenes/${name}`);
			blocks.push({ kind, [kind]: name, title, text: words.replace(/\s+/g, ' ') || undefined, needs: needs || undefined, picture: kind === 'example' && existsSync(join(root, shot)) ? shot : undefined });
			if (heading) ++heading.count;
		} else if (m = part.match(/^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/)) blocks.push({ kind: 'link', text: m[1], url: m[2] });
		else if (m = part.match(/^- ([\s\S]+)$/)) blocks.push({ kind: 'point', text: m[1].replace(/\s+/g, ' ') });
		else blocks.push({ kind: 'text', text: part.replace(/\s+/g, ' ') });
	}
	posts.push({ id, title: said.title, date: day, needs: said.needs || undefined, blocks });
}
posts.sort((a, b) => a.id < b.id ? 1 : -1);
for (const h of held) console.log(`held back  ${h}`);
for (const w of wrong) console.error(`wrong      ${w}`);
if (wrong.length) process.exit(1);
console.log(`${posts.length} posts, ${Object.keys(scenes).length} scenes, ${Object.keys(examples).length} newer built-in ones; the public version is ${released}`);
if (!check) writeFileSync(join(root, 'feed.json'), JSON.stringify({ commit, released, posts, scenes, examples }, null, '\t') + '\n');
