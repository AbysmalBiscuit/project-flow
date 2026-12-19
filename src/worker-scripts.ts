const elkWorkerFile = Bun.resolveSync(
	"elkjs/lib/elk-worker.min.js",
	import.meta.dir,
);

export function elkWorkerScript(): Promise<string> {
	return Bun.file(elkWorkerFile).text();
}

let bundled: Promise<string> | undefined;

/** Bundles the Force layout worker on its first read. */
export function forceWorkerScript(): Promise<string> {
	bundled ??= Bun.build({
		entrypoints: [Bun.resolveSync("./graph-force-worker.ts", import.meta.dir)],
		target: "browser",
		minify: true,
	}).then((built) => {
		const [script] = built.outputs;
		if (script === undefined) {
			throw new Error("the Force layout worker did not bundle");
		}
		return script.text();
	});
	return bundled;
}
