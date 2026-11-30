/**
 * Builds the same single-file server for Claude Code, Codex and Grok Bot from `src/cli.ts`.
 * Every plugin package is self-contained. `pnpm --filter @wf/agent-mcp bundle` refreshes all three copies.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
export const pluginRoot = resolve(here, '..');
export const bundlePath = resolve(pluginRoot, '../claude-code/server/wf-agent.mjs');
export const codexBundlePath = resolve(pluginRoot, '../codex/server/wf-agent.mjs');
export const grokbotBundlePath = resolve(pluginRoot, '../grokbot/server/wf-agent.mjs');

const BANNER = [
  '#!/usr/bin/env node',
  '// The workflow site agent plugin: MCP server and wf-agent CLI, built from plugins/mcp (do not edit; run the bundle script).',
  "import { createRequire as __wfCreateRequire } from 'node:module';",
  'const require = __wfCreateRequire(import.meta.url);',
].join('\n');

/** The bundle as text. */
export async function bundleText(): Promise<string> {
  const result = await build({
    entryPoints: [join(pluginRoot, 'src/cli.ts')],
    absWorkingDir: resolve(pluginRoot, '../..'),
    bundle: true,
    write: false,
    platform: 'node',
    format: 'esm',
    target: 'node20',
    legalComments: 'none',
    banner: { js: BANNER },
    logLevel: 'silent',
  });
  const out = result.outputFiles[0];
  if (!out) throw new Error('esbuild produced no output');
  // esbuild keeps the entry's own shebang after the banner; one is enough.
  return out.text.replace(/\n#!\/usr\/bin\/env node\n/, '\n');
}

if (import.meta.main) {
  const text = await bundleText();
  for (const path of [bundlePath, codexBundlePath, grokbotBundlePath]) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text, { mode: 0o755 });
    process.stdout.write(`${path} (${text.length} bytes)\n`);
  }
}
