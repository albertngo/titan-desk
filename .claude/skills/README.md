# Project skills (`.claude/skills/`)

Claude Code loads every `*/SKILL.md` here as a project skill. These are vendored copies of
two open-source design libraries, added so UI work in this repo starts from real design
rules instead of defaults. Both are MIT licensed; the licence texts sit beside them.

## From [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill)

Pinned at upstream commit `d237dd399d57524945c0c81327da5da19f7a468d` (2026-10-11).
Folder names are the upstream install names (the `name:` in each file's front matter).

| Skill | Use it when |
|---|---|
| `design-taste-frontend` | The default. New pages, sections, landing-style screens. Reads the brief, infers a direction, pre-flight checks the result. |
| `redesign-existing-projects` | Improving a screen that already exists: audit first, then fix layout, spacing, hierarchy. |
| `high-end-visual-design` | A calm, polished, "expensive" look: whitespace, soft contrast, spring motion. |
| `minimalist-ui` | Editorial product UI (Notion / Linear feel), restrained palette, crisp structure. |
| `industrial-brutalist-ui` | Swiss type, hard contrast, experimental layout. Rarely right for Titan; here for range. |
| `full-output-enforcement` | When the model ships half-finished code with placeholder comments. |

Not vendored on purpose: `taste-skill-v1` (legacy), `gpt-tasteskill` and
`image-to-code-skill` (written for GPT / Codex), `stitch-skill` (Google Stitch only), and
the three image-generation-only skills (`imagegen-frontend-web`, `imagegen-frontend-mobile`,
`brandkit`), which produce pictures, not code.

## From [VoltAgent/awesome-design-md](https://github.com/VoltAgent/awesome-design-md)

Pinned at upstream commit `13be5c05c63be24b57581162364167028020f043`.

`design-md-references/` wraps the 74 `DESIGN.md` files (one real website's design system
each) in a skill with an index and usage rules. Read that `SKILL.md` for how to pick and
apply a reference. Short version: borrow the spacing, type and component system; never the
other company's brand.

## Updating

Clone the upstream repo, copy the files over the matching folders here, and update the
pinned commit above. For taste-skill, copy `skills/<folder>/SKILL.md` to
`<install-name>/SKILL.md`. For awesome-design-md, copy `design-md/<site>/DESIGN.md` to
`design-md-references/references/<site>/DESIGN.md` and regenerate the index table in
`design-md-references/SKILL.md` from the upstream README's "Collection" section.

## From [heydamir/unslop](https://github.com/heydamir/unslop)

Pinned at upstream commit `a6f121eee5f29c2f74976b75456feae8b66afb3a` (2026-11-01). CC BY 4.0,
created by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)); licence in `LICENSE-unslop`.
Keep the credit in `unslop/SKILL.md` if you edit it.

| Skill | Use it when |
|---|---|
| `unslop` | A screen looks AI-generated. Audits the slop, proposes a direction from the product, then fixes spacing, color, icons, copy, type, layout, details, visuals and motion in passes. Invoke with `/unslop <screen>`. |

Its scripts need Playwright (`scripts/snapshot.mjs`, to snapshot a live URL) and ffmpeg
(`scripts/story.mjs`, the before/after story video). Cloud sessions have both preinstalled;
on the Mac, `npm install -D playwright && npx playwright install chromium` in the app folder.
Image generation for hero visuals is optional and asks before every paid call.

To update: clone upstream, replace `unslop/` with its `skills/unslop/`, update the commit above.

## From [mattpocock/skills](https://github.com/mattpocock/skills)

Pinned at upstream commit `abeeaf95660ba9e8b7c753eb38f441ca707a8823` (2026-11-23). MIT, licence in `LICENSE-mattpocock-skills`.

| Skill | Use it when |
|---|---|
| `grill-me` | You want a plan or design stress-tested. Type `/grill-me`; it only hands off to `grilling`. |
| `grilling` | The interview itself: rounds of numbered questions, each with a recommended answer, until every decision is settled. |

`grill-me` is a thin wrapper that calls `grilling`, so both are vendored. Left out on purpose: each folder's
`agents/openai.yaml`, which is for Codex, not Claude Code.

To update: clone upstream, copy `skills/productivity/grill-me/SKILL.md` and `skills/productivity/grilling/SKILL.md`
over the matching folders here, and update the commit above.

## From [ceorkm/mobile-app-ui-design](https://github.com/ceorkm/mobile-app-ui-design)

Pinned at upstream commit `0ad61f025fc647417d4b8fb0ca786cb493c5156a` (2026-10-28). The upstream
README says MIT, but the repo ships no LICENSE file, so none sits beside it here.

| Skill | Use it when |
|---|---|
| `mobile-app-ui-design` | Designing a phone-first screen, flow or component: thumb-zone actions, 8-point spacing, 60/30/10 colour, empty/loading/error/success states, and industry conventions (`references/industry-conventions.md`). |

Use it alongside `design-taste-frontend` or `redesign-existing-projects`, not instead of them.
Where it disagrees with those or with `unslop` (it suggests emojis on options, glows and
`backdrop-blur`), the stricter rule wins. Left out on purpose: upstream's `README.md` and
`INDEX.md`, which only describe the repo.

To update: clone upstream, copy `SKILL.md` and `references/industry-conventions.md` over
`mobile-app-ui-design/`, and update the commit above.
