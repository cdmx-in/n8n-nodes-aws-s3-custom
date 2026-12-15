import fs from 'fs';
import path from 'path';
import { builtinModules } from 'module';

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));

// n8n itself provides these at runtime; community nodes must not bundle them.
const HOST_PROVIDED = ['n8n-workflow'];

function sourceFiles(dir: string): string[] {
	return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
		const p = path.join(dir, e.name);
		return e.isDirectory() ? sourceFiles(p) : p.endsWith('.ts') ? [p] : [];
	});
}

function bareImports(file: string): string[] {
	const src = fs
		.readFileSync(file, 'utf8')
		.replace(/\/\*[\s\S]*?\*\//g, '') // block comments
		.replace(/^\s*\/\/.*$/gm, ''); // whole-line comments (e.g. commented-out imports)
	const re = /(?:from|import|require\()\s*['"]([^'"]+)['"]/g;
	const found = new Set<string>();
	for (const m of src.matchAll(re)) {
		const spec = m[1];
		if (spec.startsWith('.') || spec.startsWith('node:')) continue;
		const name = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
		if (!builtinModules.includes(name)) found.add(name);
	}
	return [...found];
}

describe('package contract', () => {
	// Regression: 0.1.7 listed @aws-sdk/client-s3 under devDependencies and imported
	// change-case without declaring it, so the node failed to load once installed by n8n.
	test('every package imported by the shipped source is a runtime dependency', () => {
		const declared = new Set([
			...Object.keys(pkg.dependencies ?? {}),
			...Object.keys(pkg.peerDependencies ?? {}),
			...HOST_PROVIDED,
		]);
		const missing = sourceFiles(path.join(root, 'nodes'))
			.flatMap((f) => bareImports(f).map((name) => `${name} (${path.relative(root, f)})`))
			.filter((entry) => !declared.has(entry.split(' ')[0]));
		expect(missing).toEqual([]);
	});

	test('declares a node API version the supported n8n accepts (n8n 2.50 supports up to 1)', () => {
		expect(pkg.n8n.n8nNodesApiVersion).toBeLessThanOrEqual(1);
	});

	test('every declared node entry has a source file and dist is published', () => {
		expect(pkg.files).toContain('dist');
		for (const entry of pkg.n8n.nodes as string[]) {
			const source = entry.replace(/^dist\//, '').replace(/\.js$/, '.ts');
			expect(fs.existsSync(path.join(root, source))).toBe(true);
		}
	});
});
