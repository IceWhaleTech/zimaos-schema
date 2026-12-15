import { readFile } from "node:fs/promises";

import Ajv2020 from "ajv/dist/2020.js";
import { beforeAll, describe, expect, it } from "vitest";

const ajv = new Ajv2020({ formats: { uri: (value) => URL.canParse(value) } });
const base = "https://schema.zimaos.com/schema/appstore/packages/v1/";
const build = {
  architecture: "x86_64",
  sha256: "a".repeat(64),
  size_bytes: 4096,
  bundle_sha256: "b".repeat(64),
};
const release = { schema_version: 1, name: "demo", version: "1.0.0", builds: [build] };

beforeAll(async () => {
  for (const name of ["common", "release", "packages", "mod", "mod-v2", "repository", "versions"]) {
    const filename = `${name}.schema.json`;
    const file = new URL(`../schema/appstore/packages/v1/${filename}`, import.meta.url);
    ajv.addSchema(JSON.parse(await readFile(file, "utf8")), base + filename);
  }
});

describe("v1 package publication", () => {
  it("allows builds with no public links but still requires integrity metadata", () => {
    const validate = ajv.getSchema(base + "release.schema.json");
    expect(validate({ ...release, archived_builds: [build] })).toBe(true);
    expect(validate({ ...release, builds: [{ ...build, sha256: undefined }] })).toBe(false);
    expect(ajv.validate(base + "mod-v2.schema.json", [])).toBe(true);
    expect(ajv.validate(base + "mod-v2.schema.json", [{ name: "demo", title: "Demo" }])).toBe(
      false,
    );
  });

  it.each(["http://192.168.1.20:8080/packages", "http://[::1]:8080", "https://cdn.example.org"])(
    "accepts absolute links under %s",
    (root) => {
      const url = `${root}/demo.raw`;
      const links = {
        url,
        bundle_url: `${root}/demo.bundle.tar.gz`,
        checksums_url: `${root}/demo.SHA256SUMS`,
      };
      const doc = {
        ...release,
        $schema: `${root}/v1/release.schema.json`,
        builds: [{ ...build, ...links }],
      };
      expect(ajv.validate(base + "release.schema.json", doc)).toBe(true);
      const entry = { name: "demo", title: "Demo", version: release.version, url };
      for (const name of ["mod", "mod-v2"]) {
        expect(ajv.validate(`${base}${name}.schema.json`, [entry])).toBe(true);
      }
    },
  );

  it.each([
    "",
    "../files/",
    "//cdn/",
    "ftp://cdn/",
    "http://user@cdn/",
    "http:///files/",
    "http://cdn/a b/",
    "https://cdn/a\\b/",
  ])("rejects unsupported or incomplete roots %j", (root) => {
    const validate = ajv.getSchema(base + "release.schema.json");
    expect(validate({ ...release, $schema: root + "release.schema.json" })).toBe(false);
    for (const field of ["url", "bundle_url", "checksums_url"]) {
      expect(validate({ ...release, builds: [{ ...build, [field]: root && root + "file" }] })).toBe(
        false,
      );
    }
  });
});
