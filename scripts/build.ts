import { existsSync } from "node:fs";
import { mkdir, rename } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { BunPlugin } from "bun";

import stylex, { pageThemeMeta } from "../src/stylex-plugin.ts";
import { statusColours } from "../src/token-palette.ts";
import { elkWorkerScript, forceWorkerScript } from "../src/worker-scripts.ts";

const root = resolve(import.meta.dir, "..");
const executable = join(root, "dist/project-flow");
const stamp = join(root, "dist/project-flow.sha256");

/** The hash of everything that decides what the executable holds. */
async function sourceHash(): Promise<string> {
	const sources = await Array.fromAsync(
		new Bun.Glob("src/**/*").scan({ cwd: root }),
	);
	const hash = new Bun.CryptoHasher("sha256");
	hash.update(
		`${Bun.version} ${Bun.revision} ${process.platform} ${process.arch}`,
	);
	for (const name of [
		...sources.toSorted(),
		"scripts/build.ts",
		"bun.lock",
		"bunfig.toml",
		"package.json",
		"tsconfig.json",
	]) {
		const content = await Bun.file(join(root, name)).bytes();
		hash.update(`\0${name}\0${content.length}\0`);
		hash.update(content);
	}
	return hash.digest("hex");
}

/**
 * Replaces each module that reads the source tree with the values it computes,
 * because an executable has no source tree to read.
 */
async function computedModules(): Promise<BunPlugin> {
	// The StyleX plugin knows the theme colours only after it compiles the tokens.
	await Bun.build({
		entrypoints: [join(root, "src/tokens.stylex.ts")],
		target: "bun",
		plugins: [stylex],
	});
	const theme = pageThemeMeta();
	if (theme.light === "" || theme.dark === "") {
		throw new Error("the StyleX compile gave no theme colours");
	}
	const script = async (read: Promise<string>) =>
		`() => Promise.resolve(${JSON.stringify(await read)})`;
	const modules = new Map([
		[
			join(root, "src/stylex-plugin.ts"),
			`export const pageThemeMeta = () => (${JSON.stringify(theme)});`,
		],
		[
			join(root, "src/token-palette.ts"),
			`export const statusColours = ${JSON.stringify(statusColours)};`,
		],
		[
			join(root, "src/worker-scripts.ts"),
			`export const elkWorkerScript = ${await script(elkWorkerScript())};
export const forceWorkerScript = ${await script(forceWorkerScript())};`,
		],
	]);
	return {
		name: "computed-modules",
		setup(build) {
			build.onLoad(
				{ filter: /\/src\/(stylex-plugin|token-palette|worker-scripts)\.ts$/ },
				({ path }) => {
					const contents = modules.get(path);
					return contents === undefined
						? undefined
						: { contents, loader: "js" as const };
				},
			);
		},
	};
}

const hash = await sourceHash();
const built = Bun.file(stamp);
if (
	existsSync(executable) &&
	(await built.exists()) &&
	(await built.text()) === hash
) {
	console.log("dist/project-flow is up to date");
} else {
	await mkdir(join(root, "dist"), { recursive: true });
	const next = `${executable}.next`;
	await Bun.build({
		entrypoints: [join(root, "src/main.ts")],
		root,
		target: "bun",
		minify: true,
		plugins: [await computedModules(), stylex],
		compile: {
			aot: true,
			trim: true,
			// Zod then takes its path without `new Function`, so trim can do more.
			disallowCodeGenerationFromStrings: true,
			outfile: next,
		},
	});
	await rename(next, executable);
	await Bun.write(stamp, hash);
	console.log("built dist/project-flow");
}
