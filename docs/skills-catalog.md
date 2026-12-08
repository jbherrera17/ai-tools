# Repository skills catalog

`/skills` opens the full `jbherrera17/synergi-skills` catalog by default.
Search, department filters and skill details work without Supabase or GitHub
credentials. The source selector also provides the existing database registry
for context references, matches and dependency review.

The catalog is a committed metadata snapshot at
`public/data/synergi-skills.json`, not a live GitHub query. It includes every
top-level `*/SKILL.md`, including placeholders with their status shown in the
detail drawer. Archived skills and supporting reference files are excluded.
Descriptions and versions come from frontmatter. GitHub links point to the
recorded commit and require access to the private repository.

To refresh after updating your adjacent `synergi-skills` checkout:

```sh
python3 -m pip install PyYAML
npm run build:skills-catalog
# Or specify a different checkout:
python3 scripts/build_skills_catalog.py --source /path/to/synergi-skills
```

Review and commit the regenerated JSON with the application. Deployment serves
it as a static asset; it needs no new environment variables or database changes.
Only catalog metadata is exported, not skill instructions or supporting files.
New source changes appear after regenerating and deploying the snapshot.

The **Sync Registry** button previews the deployed catalog and syncs its metadata
to Supabase using `POST /api/admin/skills/sync-repository`, behind the existing
admin token check. No file upload or GitHub token is required. Sources shows the
repository link, snapshot revision, skill count, and last completed registry sync.
Existing runtime instructions, version approvals, personas, and dependency links
are preserved; this action does not fetch newer commits or sync skill bodies.

To verify the browser, serve `public/` locally and run:

```sh
python3 -m http.server 3001 --directory public
# In another terminal (after installing package.json dependencies):
npm run test:skills-catalog:browser
```

Set `SKILLS_BASE_URL` for another server or `BROWSER_EXECUTABLE` for an installed
Chromium. The check mocks database endpoints and exercises both source choices.
