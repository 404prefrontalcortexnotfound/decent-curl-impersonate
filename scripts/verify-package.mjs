#!/usr/bin/env node

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const [manifestPath] = process.argv.slice(2);
if (!manifestPath) throw new Error("usage: node scripts/verify-package.mjs <npm-pack-json>");

const parsed = JSON.parse(await readFile(manifestPath, "utf8"));
if (!Array.isArray(parsed) || parsed.length !== 1 || !Array.isArray(parsed[0]?.files)) {
  throw new Error("npm pack JSON must describe exactly one package and its files");
}

const packageRoot = process.cwd();
const files = parsed[0].files.map((entry) => entry.path).sort();
const required = [
  "LICENSE",
  "README.md",
  "THIRD_PARTY_NOTICES.md",
  "dist/index.js",
  "package.json",
  "pyproject.toml",
  "python/decent_curl_impersonate/__init__.py",
  "python/decent_curl_impersonate/__main__.py",
  "python/decent_curl_impersonate/engine.py",
  "python/decent_curl_impersonate/protocol.py",
  "python/decent_curl_impersonate/worker.py",
  "upstream/curl_cffi.lock.json",
  "upstream/curl_impersonate.lock.json",
  "uv.lock",
];
const allowed = [
  /^(LICENSE|README\.md|THIRD_PARTY_NOTICES\.md|package\.json|pyproject\.toml|uv\.lock)$/,
  /^dist\/[^/]+\.js$/,
  /^python\/decent_curl_impersonate\/[^/]+\.py$/,
  /^upstream\/(curl_cffi|curl_impersonate)\.lock\.json$/,
];

const unexpected = files.filter((path) => !allowed.some((pattern) => pattern.test(path)));
const missing = required.filter((path) => !files.includes(path));
if (unexpected.length) throw new Error(`unexpected package files: ${unexpected.join(", ")}`);
if (missing.length) throw new Error(`missing package files: ${missing.join(", ")}`);

const packageJson = JSON.parse(await readFile(resolve(packageRoot, "package.json"), "utf8"));
const lifecycleHooks = ["preinstall", "install", "postinstall", "prepublish", "prepare"]
  .filter((name) => Object.hasOwn(packageJson.scripts ?? {}, name));
if (lifecycleHooks.length) {
  throw new Error(`install/publication lifecycle hooks are forbidden: ${lifecycleHooks.join(", ")}`);
}

const expectedMetadata = {
  author: "404prefrontalcortexnotfound",
  repository: {
    type: "git",
    url: "git+https://github.com/404prefrontalcortexnotfound/decent-curl-impersonate.git",
  },
  homepage: "https://github.com/404prefrontalcortexnotfound/decent-curl-impersonate#readme",
  bugs: {
    url: "https://github.com/404prefrontalcortexnotfound/decent-curl-impersonate/issues",
  },
};
for (const [field, expected] of Object.entries(expectedMetadata)) {
  if (JSON.stringify(packageJson[field]) !== JSON.stringify(expected)) {
    throw new Error(`package metadata field ${field} is missing or incorrect`);
  }
}
if (packageJson.author.includes("@")) throw new Error("package author must not be an email address");

const forbidden = [
  { label: "developer home path", pattern: /(?:\/Users\/|[A-Za-z]:\\Users\\)/ },
  { label: "worktree path", pattern: /\.worktrees\// },
];

// SHA-256 digests of lowercase internal hostnames, domains, org/project names,
// session headers, and personal identifiers so the guard itself never embeds
// them in plaintext.
const forbiddenIdentifierHashes = new Set([
  "014036ddd18912ac30d21f23224a23c8f2f508ab0baad801589663e85cb2b468",
  "0c22c626c141043d9be201a5ee507cc8905baaca9f022b6ab9017316c6b5b583",
  "0fcde26f15244863344da4e83a32634aaeed920062ab56879b9bbbd5004525ed",
  "1917a27399e25a75ae974713f011b5038bb12e6e2a9318c7f17eef1d4f12c329",
  "35c37305d59442173c105f918d03ff5526a708dcbb4325c79eda14eaebb559e4",
  "4128983986852b7ba8b720261273850533f97cd33d1f945e2be58d7761e6afdf",
  "4e461df75597889372739c261b24a566c34bb390bad3eb429c64f0a679a02c74",
  "55383d1dc3467942036e90f3bf012f06e27e4ad28469fafa186a6966f29b1748",
  "62879724f20d95071e943b71414af9a49683e8fca6e2812542950694185bb8dc",
  "692f97a8c2b01521a73510d0bd56e82e673d2ca4765740d41f42506a727662eb",
  "7b597600768aa27deac9afbd05228b4621c62f37d8ec61dd1a5c02ae4d4d02a9",
  "824fb0c204efb017c02008c1b6f330452d7c54b0a2badab2bab7bffc002dd898",
  "98253ff66ed815362cffe1a5b08ea6bb4ae6835545dcdf098fa8bf17b95952ff",
  "b455318171375aa2795f808f4e29a4124ed64d983b049566a573258409a4c2ec",
  "c0439fbe01ef27fdb015bf91c6d550d9337ba0e5b24a4eea233775c4786d2d53",
  "ce3c25cdc1853092477219f5ef502d7771a3db18a0091e7fb3c3f9d0633fff1a",
  "d05031c5e672e0320608883089f0b424e54ae6512f49bd50c01d152740f305a0",
  "ef257f3eda7caf48ab1b6b45e67b83275e43f18c82b4e7c35c1420a4383bdaac",
]);

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

function extractCandidateTokens(text) {
  const lower = text.toLowerCase();
  const tokens = new Set();
  for (const match of lower.matchAll(/[a-z0-9]+/g)) {
    tokens.add(match[0]);
  }
  for (const match of lower.matchAll(/[a-z0-9]+(?:-[a-z0-9]+)+/g)) {
    const parts = match[0].split("-");
    for (let i = 0; i < parts.length - 1; i += 1) {
      tokens.add(`${parts[i]}-${parts[i + 1]}`);
    }
  }
  for (const match of lower.matchAll(/[a-z0-9]+(?:\.[a-z0-9]+)+/g)) {
    const parts = match[0].split(".");
    for (let i = 0; i < parts.length - 1; i += 1) {
      tokens.add(`${parts[i]}.${parts[i + 1]}`);
    }
  }
  return tokens;
}

for (const path of files) {
  const content = await readFile(resolve(packageRoot, path));
  if (content.includes(0)) continue;
  const text = content.toString("utf8");
  for (const { label, pattern } of forbidden) {
    if (pattern.test(text)) throw new Error(`${label} found in package file ${path}`);
  }
  for (const token of extractCandidateTokens(text)) {
    if (forbiddenIdentifierHashes.has(sha256(token))) {
      throw new Error(`forbidden internal identifier found in package file ${path}`);
    }
  }
}

console.log(`verified ${files.length} intended package files; no private paths, tests, environments, or lifecycle hooks`);
