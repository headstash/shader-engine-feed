# What's new in Shader Engine Studio

The studio reads this repository: its posts are **What's New**, and the scenes in `scenes/` can be fetched from there and run.

What comes next is in [ROADMAP.md](ROADMAP.md).

## A post

A file in `posts/`, named `<year>-<month>-<day>-<name>.md`:

```markdown
---
title: Three new fluids
needs: 2026.12.30.1200
---
What it is about, in plain sentences.

![](../pictures/fluids-paint.jpg)

## Fluids
- [Paint](example:fluids/paint.js) A fluid to paint with.
- [Glass Reef](scene:glass-reef) A scene from this repository.

[Watch it](https://example.com/video)
```

- Scenes under a `##` heading are a shelf of that name; words under it are a part of the page. A line that begins with `- ` is a point.
- `example:` is a scene that comes with the studio, by its path in the examples. Its picture is `pictures/<the path, with - for />.jpg`, when there is one.
- `scene:` is a folder of `scenes/`.
- A new picture needs a new name: the studio keeps the ones it has.

## Versions

`needs:` is the version of the studio a post is about. One scene of a post can have its own: `- [Paint](example:fluids/paint.js) (needs 2026.12.30.1200) A fluid…`

The file `released` holds the newest version that is **public**.

- A post or scene that needs a later version than `released`, or `needs: next`, is held back: no studio shows it.
- Once it is public, someone with an older studio sees "In update 2026.12.30.1200".

So once a release is public, `node build.mjs --release <its version>` puts it in `released` and in everything that said `next`. Held back is not secret: anyone can read this repository. Keep what nobody may know yet out of it.

## A scene

A folder in `scenes/`: `main.js` (or `main.fs`, `index.html`, or what `package.json` names as `main`) and the files it needs. Also, if you like, `picture.jpg` and `scene.json`:

```json
{ "title": "Glass Reef", "about": "What it shows.", "needs": "2026.12.30.1200" }
```

Everything here is public for good, its code too. A scene somebody changed is never written over: the newer one is put beside it.

## A newer built-in scene

A scene that comes with the studio can be brought up to date from here, without a release. In the studio's repository, with the change committed:

```
node scripts/feed-example.mjs creatures/pearl/main.js
```

It puts what changed since the public version into `examples/` and `examples.json` here, and says which other scenes share those files. Push it, and a studio of that version offers **Get the newer one** on the scene's page in Discover. It takes the built-in one's place; a copy somebody changed is their own and stays. `--release` ends the offer for the new version, which has the scene already. On a Mac and an iPad it comes with the next version only.

## The index

GitHub writes `feed.json` after each push. `node build.mjs --check` says what is wrong, or held back, before one.
