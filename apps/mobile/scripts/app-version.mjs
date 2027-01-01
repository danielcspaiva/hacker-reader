#!/usr/bin/env node
/**
 * The app version lives in several tracked files, and EAS reads the native ones
 * (`appVersionSource: local`), so app.json alone is not enough.
 *
 *   node scripts/app-version.mjs             print every version and fail on a mismatch
 *   node scripts/app-version.mjs 1.6.0 30    set the version and build number everywhere
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const plistValue = (key) =>
  new RegExp(`(<key>${key}</key>\\s*<string>)([^<]*)(</string>)`, "g");

/** The project-level `1` / `1.0` defaults in the pbxproj are overridden by Info.plist. */
const SOURCES = [
  ["package.json", "version", /("version": ")([^"]*)(")/],
  ["app.json", "version", /("version": ")([^"]*)(")/],
  ["app.json", "build", /("buildNumber": ")([^"]*)(")/],
  [
    "ios/HackerReader/Info.plist",
    "version",
    plistValue("CFBundleShortVersionString"),
  ],
  ["ios/HackerReader/Info.plist", "build", plistValue("CFBundleVersion")],
  [
    "ios/ExpoWidgetsTarget/Info.plist",
    "version",
    plistValue("CFBundleShortVersionString"),
  ],
  ["ios/ExpoWidgetsTarget/Info.plist", "build", plistValue("CFBundleVersion")],
  [
    "ios/HackerReader.xcodeproj/project.pbxproj",
    "version",
    /(MARKETING_VERSION = )(\d+\.\d+\.\d+)(;)/g,
  ],
  [
    "ios/HackerReader.xcodeproj/project.pbxproj",
    "build",
    /(CURRENT_PROJECT_VERSION = )(\d{2,})(;)/g,
  ],
  ["android/app/build.gradle", "version", /(versionName ")([^"]*)(")/],
  ["android/app/build.gradle", "build", /(versionCode )(\d+)()/],
];

const pathOf = (file) => fileURLToPath(new URL(`../${file}`, import.meta.url));

export function readVersions() {
  return SOURCES.flatMap(([file, kind, pattern]) => {
    const text = readFileSync(pathOf(file), "utf8");
    const matches = pattern.global
      ? [...text.matchAll(pattern)]
      : [text.match(pattern)].filter(Boolean);
    if (matches.length === 0) throw new Error(`No ${kind} found in ${file}`);
    return matches.map((match) => ({ file, kind, value: match[2] }));
  });
}

function writeVersions(next) {
  for (const [file, kind, pattern] of SOURCES) {
    const path = pathOf(file);
    const text = readFileSync(path, "utf8");
    writeFileSync(
      path,
      text.replace(
        pattern,
        (_match, before, _value, after) => before + next[kind] + after
      )
    );
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [version, build] = process.argv.slice(2);
  if (version || build) {
    if (!/^\d+\.\d+\.\d+$/.test(version) || !/^\d{2,}$/.test(build ?? "")) {
      console.error("Usage: app-version.mjs <major.minor.patch> <build>");
      process.exit(1);
    }
    writeVersions({ version, build });
  }
  const versions = readVersions();
  for (const { file, kind, value } of versions) {
    console.log(`${kind.padEnd(8)} ${value.padEnd(8)} ${file}`);
  }
  for (const kind of ["version", "build"]) {
    const values = new Set(
      versions.filter((v) => v.kind === kind).map((v) => v.value)
    );
    if (values.size > 1) {
      console.error(`Mismatched ${kind}: ${[...values].join(", ")}`);
      process.exitCode = 1;
    }
  }
}
