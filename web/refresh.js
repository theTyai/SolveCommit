/** Copies what the page shares with the extension: its version, changelog and privacy policy. Run it after changing those. */
import { cpSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [from, to] = ["../extension", "content"].map((folder) =>
  join(import.meta.dirname, folder),
);
mkdirSync(to, { recursive: true });
for (const name of ["CHANGELOG.md", "PRIVACY.md"])
  cpSync(join(from, name), join(to, name));
const { version } = JSON.parse(
  readFileSync(join(from, "package.json"), "utf8"),
);
writeFileSync(join(to, "version.json"), JSON.stringify({ version }) + "\n");
