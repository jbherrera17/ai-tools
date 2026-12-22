import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

// Run from ai-tools. Optionally sync the same source files to Media Kit Builder.
const check = process.argv.includes("--check");
const [consumer] = process.argv.slice(2).filter((arg) => arg !== "--check");
const linksFile = "shared/site-nav/links.json";
const stylesheet = "public/styles/site-nav.css";
const links = JSON.parse(await readFile(linksFile, "utf8"));

const pages = [
  "index", "digest", "ai-stack", "skills", "ai-readiness", "ai-search-visibility",
  "growth-pattern-lab", "year-ahead", "living-book", "living-book-studio",
  "quorum", "gtm", "admin", "ca-bill-tracker", "_template/page",
];
for (const page of pages) {
  const current = ["digest", "quorum"].includes(page) ? page : null;
  const path = `public/${page}.html`;
  const html = await readFile(path, "utf8");
  const linksBlock = /<!-- BEGIN:site-nav-links -->[\s\S]*?<!-- END:site-nav-links -->/;
  if (!linksBlock.test(html)) throw new Error(`Missing shared menu in ${path}`);
  const markup = links.map(({ id, label, href }) => {
    const currentPage = id === current ? ' aria-current="page"' : "";
    return `    <a href="${href}" class="site-nav-link"${currentPage}>${label}</a>`;
  });
  const updated = html.replace(linksBlock, [
    "<!-- BEGIN:site-nav-links -->",
    ...markup,
    "    <!-- END:site-nav-links -->",
  ].join("\n"));
  if (check && updated !== html) throw new Error(`Shared menu is out of date in ${path}`);
  if (!check && updated !== html) await writeFile(path, updated);
}

if (consumer) {
  const target = join(consumer, "components/site-nav");
  if (!check) await mkdir(target, { recursive: true });
  for (const [source, name] of [[linksFile, "links.json"], [stylesheet, "site-nav.css"]]) {
    const destination = join(target, name);
    if (!check) {
      await copyFile(source, destination);
    } else if (!(await readFile(source)).equals(await readFile(destination))) {
      throw new Error(`Shared menu source is out of date in ${destination}`);
    }
  }
}
