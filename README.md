# supragents

Installer CLI for [Supragents](https://supragents.dev) kits — copies
agent/skill/command bundles into a project's `.claude/` directory, wires up
`.mcp.json`, and helps set up `CLAUDE.md`. Supragents kits are agent teams
for Claude Code.

Plain Node.js (ESM), **zero runtime dependencies**. Requires Node 18+.

## Install

```sh
npx supragents init
```

or, from inside the `supragents` monorepo during development:

```sh
node cli/bin/supragents.js init
```

## Commands

### `supragents init`

Interactive wizard:

1. Detects the kit source directory (see [Kit discovery](#kit-discovery)).
2. Asks which kits to install (`coding-team`, `marketing-team`, or both).
3. Copies each kit's `.claude/{agents,skills,commands}` into the target
   project's `.claude/`. **Existing files are never overwritten** — they are
   skipped and reported as `skipped (exists)`. Pass `--force` to overwrite.
4. If `marketing-team` is selected and ships an MCP template, offers to
   write `.mcp.json`, prompting for each required env var (blank is fine —
   it's filled with a `<PLACEHOLDER>` you can find later). If `.mcp.json`
   already exists, new servers are merged in without touching servers you
   already configured.
5. Offers to create `CLAUDE.md` from the kit's template (short interactive
   fill-in: project name, stack, brand voice) if none exists, or to append
   the kit's section if one does.
6. Prints a summary table of installed/skipped files and next steps.

```sh
supragents init
supragents init --kits coding-team --yes      # scriptable, no prompts
supragents init --kits coding-team,marketing-team --yes --force
```

### `supragents update`

Re-copies kit files from the source kit directory:

- Files whose on-disk content still matches the hash recorded at install
  time are refreshed to match the latest kit content ("updated" or left
  "unchanged" if nothing changed upstream).
- Files you've edited since install are **skipped with a warning**
  (`skipped (modified by user)`) — your changes are never clobbered.
- New files added to a kit since your last install/update are copied in
  (`added`).
- Files that exist on disk but were never tracked by a previous
  install/update are left alone (`skipped (untracked)`).

```sh
supragents update
supragents update --kits coding-team
```

Installed-file hashes are tracked in
`.claude/.supragents-manifest.json`, written at install time.

### `supragents list`

Shows every kit found in the kit source directory along with its
agent/skill/command counts.

```sh
supragents list
```

### `--help` / `--version`

```sh
supragents --help
supragents --version
```

## Kit discovery

Kits live in a sibling directory shaped like:

```
kits/
├── coding-team/
│   └── .claude/{agents,skills,commands}/...
│   └── CLAUDE.template.md          (optional)
└── marketing-team/
    ├── .claude/{agents,skills,commands}/...
    ├── mcp/mcp.template.json        (optional)
    └── CLAUDE.template.md           (optional)
```

The CLI resolves the kit source directory in this order:

1. `--kits-dir <path>` flag
2. `SUPRAGENTS_KITS_DIR` environment variable
3. `../kits` relative to the installed package (the monorepo layout)

If none of these resolve to an existing directory, the CLI exits with a
clear error listing what it tried.

## Flags

| Flag | Applies to | Description |
| --- | --- | --- |
| `--kits-dir <path>` | all | Override kit source directory |
| `--kits <a,b>` | `init`, `update` | Comma-separated kit names; skips the interactive picker |
| `--yes`, `-y` | `init` | Non-interactive: accept defaults, skip all prompts |
| `--force` | `init` | Overwrite existing files instead of skipping them |
| `--help`, `-h` | — | Show help |
| `--version`, `-v` | — | Show installed version |

## `.mcp.json` template format

A kit's `mcp/mcp.template.json` looks like:

```json
{
  "mcpServers": {
    "twitter": {
      "command": "npx",
      "args": ["-y", "@enescinar/twitter-mcp"],
      "env": {
        "API_KEY": "",
        "API_SECRET_KEY": "",
        "ACCESS_TOKEN": "",
        "ACCESS_TOKEN_SECRET": ""
      }
    }
  }
}
```

At install time, the wizard prompts for each `env` key across all servers
in the template. Blank answers are filled with a `<KEY_NAME>` placeholder
so it's easy to grep for what's left to configure. Merging into an existing
`.mcp.json` only **adds** servers that aren't already present by name —
existing server configs (and any keys you've already filled in) are left
untouched.

## `CLAUDE.md` template format

A kit's `CLAUDE.template.md` may use these tokens, filled in interactively:

- `{{PROJECT_NAME}}`
- `{{STACK}}`
- `{{BRAND_VOICE}}`

## Development

```sh
cd cli
npm test               # node --test test/*.test.js
node bin/supragents.js list --kits-dir test/fixtures/kits
```

Tests use fixture kits under `test/fixtures/kits/` and real temp directories
(`fs.mkdtemp`) — no mocking of the filesystem. They cover:

- `copier`: skip-vs-force behavior on file collisions
- `manifest`/`update`: added / updated / unchanged / skipped-modified /
  skipped-untracked classification
- `mcp-merge`: template filling and non-destructive server merging
- `claudemd`: template token substitution, create vs. append
- `kits`: kit-source discovery and counting
- an end-to-end smoke test that spawns the actual `bin/supragents.js`
  against a temp project directory with `--yes` for scriptability

> **Note:** on some Node versions (observed on 24.13.0), running
> `node --test <dir>/` with a bare trailing-slash directory path throws a
> spurious `MODULE_NOT_FOUND` — this is a Node test-runner quirk unrelated
> to this package. Use `node --test test/*.test.js` (what `npm test` runs)
> or bare `node --test` (default discovery from inside `cli/`) instead.
