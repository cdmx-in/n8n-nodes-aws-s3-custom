import type { INodeProperties } from 'n8n-workflow';
import { AwsS3Custom } from '../nodes/AwsS3Custom/AwsS3Custom.node';

const properties = new AwsS3Custom().description.properties;

// Every parameter that can hold nested values; n8n walks `options` of these when it builds a workflow.
function containers(props: INodeProperties[], path = ''): Array<{ path: string; prop: any }> {
	return props.flatMap((p: any) => {
		const here = `${path}/${p.name}(${p.displayOptions?.show?.operation ?? 'all'})`;
		const own = ['collection', 'fixedCollection'].includes(p.type) ? [{ path: here, prop: p }] : [];
		const nested = p.type === 'fixedCollection' ? (p.options ?? []).flatMap((o: any) => containers(o.values ?? [], `${here}/${o.name}`)) : [];
		return [...own, ...nested];
	});
}

describe('node definition', () => {
	// Regression: Copy's additionalFields had no `options`, so any workflow that stored it
	// ("additionalFields": {}) crashed n8n with "nodePropertiesArray is not iterable".
	test.each(containers(properties).map((c) => [c.path, c.prop]))('%s defines an options array', (_path, prop) => {
		expect(Array.isArray(prop.options)).toBe(true);
	});

	test('fixedCollection options each define their values', () => {
		for (const { prop } of containers(properties).filter((c) => c.prop.type === 'fixedCollection')) {
			for (const option of prop.options) expect(Array.isArray(option.values)).toBe(true);
		}
	});

	test('exposes the five file operations', () => {
		const op = properties.find((p) => p.name === 'operation')!;
		expect((op.options as any[]).map((o) => o.value).sort()).toEqual(['copy', 'delete', 'download', 'move', 'upload']);
	});
});
