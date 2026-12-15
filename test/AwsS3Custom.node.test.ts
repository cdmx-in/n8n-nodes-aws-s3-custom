const mockSend = jest.fn();

jest.mock('@aws-sdk/client-s3', () => {
	const named = (n: string): any => ({ [n]: class { constructor(public input: any) {} } })[n];
	return {
		S3Client: class {
			send = mockSend;
		},
		GetObjectCommand: named('GetObjectCommand'),
		CopyObjectCommand: named('CopyObjectCommand'),
		DeleteObjectCommand: named('DeleteObjectCommand'),
		DeleteObjectsCommand: named('DeleteObjectsCommand'),
		HeadObjectCommand: named('HeadObjectCommand'),
		PutObjectCommand: named('PutObjectCommand'),
		ListObjectsCommand: named('ListObjectsCommand'),
		CreateBucketCommand: named('CreateBucketCommand'),
		CreateMultipartUploadCommand: named('CreateMultipartUploadCommand'),
		UploadPartCommand: named('UploadPartCommand'),
		CompleteMultipartUploadCommand: named('CompleteMultipartUploadCommand'),
	};
});

import { AwsS3Custom } from '../nodes/AwsS3Custom/AwsS3Custom.node';

const connection = {
	resource: 'file',
	operation: 'upload',
	provider: 'aws',
	region: 'eu-west-1',
	accessKeyId: 'AKIA',
	secretAccessKey: 'secret',
	customEndpoint: '',
	bucketName: 'bkt',
	fileName: 'note.txt',
	binaryPropertyName: 'data',
	fileContent: 'hello',
};

// Minimal IExecuteFunctions: only what the upload path touches. Unknown parameters throw,
// so the node cannot quietly depend on a field these tests did not provide.
function executeContext(params: Record<string, unknown>, mimeType = 'text/plain') {
	return {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name: string) => {
			if (!(name in params)) throw new Error(`unexpected parameter read: ${name}`);
			return params[name];
		},
		getNode: () => ({ name: 'S3', type: 'test', typeVersion: 1, position: [0, 0], parameters: {} }),
		helpers: {
			assertBinaryData: () => ({ mimeType, fileName: 'note.txt' }), // no id -> buffer path
			getBinaryDataBuffer: async () => Buffer.from('binary payload'),
			constructExecutionMetaData: (d: unknown) => d,
			returnJsonArray: (d: unknown) => [{ json: d }],
		},
	} as any;
}

const run = (params: Record<string, unknown>, mimeType?: string) =>
	new AwsS3Custom().execute.call(executeContext({ ...connection, ...params }, mimeType));

const sent = () => mockSend.mock.calls.map(([cmd]) => ({ name: cmd.constructor.name, input: cmd.input }));
const createInput = () => sent().find((c) => c.name === 'CreateMultipartUploadCommand')!.input;

beforeEach(() => {
	mockSend.mockReset();
	mockSend.mockImplementation(async (cmd: any) => {
		const name = cmd.constructor.name;
		if (name === 'CreateMultipartUploadCommand') return { UploadId: 'u1' };
		if (name === 'UploadPartCommand') return { ETag: 'e1' };
		return {};
	});
});

describe('upload', () => {
	test('binary upload keeps the file mime type as the object ContentType', async () => {
		await run({ binaryData: true, tagsUi: {} }, 'application/pdf');
		expect(createInput().ContentType).toBe('application/pdf');
		// the hyphenated key is not an SDK parameter and used to be silently ignored
		expect(createInput()).not.toHaveProperty('Content-Type');
	});

	test('tags are sent as a URL-encoded Tagging string (binary upload)', async () => {
		const tagsUi = { tagsValues: [{ key: 'env', value: 'compat' }, { key: 'team name', value: 'a+b=c' }] };
		await run({ binaryData: true, tagsUi });
		expect(createInput().Tagging).toBe('env=compat&team%20name=a%2Bb%3Dc');
	});

	test('tags are sent for text uploads too (they used to be dropped)', async () => {
		await run({ binaryData: false, tagsUi: { tagsValues: [{ key: 'env', value: 'compat' }] } });
		expect(createInput().Tagging).toBe('env=compat');
	});

	test('no tags means no Tagging field, and text uploads set no ContentType', async () => {
		await run({ binaryData: false, tagsUi: {} });
		expect(createInput()).not.toHaveProperty('Tagging');
		expect(createInput()).not.toHaveProperty('ContentType');
	});

	test('returns success and completes the multipart upload', async () => {
		const [out] = await run({ binaryData: false, tagsUi: {} });
		expect(out).toEqual([{ json: { success: true } }]);
		expect(sent().map((c) => c.name)).toEqual([
			'CreateMultipartUploadCommand',
			'UploadPartCommand',
			'CompleteMultipartUploadCommand',
		]);
	});
});
