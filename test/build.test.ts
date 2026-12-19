import { afterAll, beforeAll, expect, test } from "bun:test";
import {
	appendFile,
	cp,
	mkdir,
	mkdtemp,
	rm,
	stat,
	symlink,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const checkout = join(import.meta.dir, "..");
const timeout = 120_000;

let dir = "";
let root = "";
let executable = "";

beforeAll(async () => {
	dir = await mkdtemp(join(tmpdir(), "project-flow-build-"));
	root = join(dir, "repo");
	executable = join(root, "dist/project-flow");
	await mkdir(root);
	for (const name of [
		"src",
		"scripts",
		"bun.lock",
		"bunfig.toml",
		"package.json",
		"tsconfig.json",
	]) {
		await cp(join(checkout, name), join(root, name), { recursive: true });
	}
	await symlink(join(checkout, "node_modules"), join(root, "node_modules"));
});

afterAll(() => rm(dir, { recursive: true, force: true }));

async function build(): Promise<string> {
	const child = Bun.spawn([process.execPath, "scripts/build.ts"], {
		cwd: root,
		stdout: "pipe",
		stderr: "pipe",
	});
	const [out, err, code] = await Promise.all([
		new Response(child.stdout).text(),
		new Response(child.stderr).text(),
		child.exited,
	]);
	expect({ code, err: code === 0 ? "" : err }).toEqual({ code: 0, err: "" });
	return out.trim();
}

test(
	"the build compiles an app that serves the page and its workers, and compiles again only after a source change",
	async () => {
		expect(await build()).toBe("built dist/project-flow");
		const first = await stat(executable);
		expect(await build()).toBe("dist/project-flow is up to date");
		expect((await stat(executable)).mtimeMs).toBe(first.mtimeMs);

		// An empty PATH keeps the app away from the credentials of this machine.
		const app = Bun.spawn([executable, "--port", "0"], {
			env: { HOME: dir, PATH: "", XDG_CONFIG_HOME: dir, XDG_DATA_HOME: dir },
			stdout: "pipe",
			stderr: "ignore",
		});
		try {
			const { value } = await app.stdout.getReader().read();
			const base = new TextDecoder().decode(value).trim();
			const page = await (await fetch(base)).text();
			expect(page).toMatch(/background-color:#[0-9a-f]{6};color:#[0-9a-f]{6}/i);
			for (const worker of ["elk-worker.js", "force-worker.js"]) {
				const script = await fetch(new URL(worker, base));
				expect(script.status).toBe(200);
				expect((await script.text()).length).toBeGreaterThan(1000);
			}
		} finally {
			app.kill();
			await app.exited;
		}

		await appendFile(join(root, "src/main.ts"), "\n// changed\n");
		expect(await build()).toBe("built dist/project-flow");
	},
	timeout,
);
