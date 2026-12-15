import { createHash } from 'crypto';
import { Readable } from 'stream';

const mockSend = jest.fn();
const mockConfigs: any[] = [];

// Each command class keeps its name + input so tests can assert what was sent.
jest.mock('@aws-sdk/client-s3', () => {
	const named = (n: string): any => ({ [n]: class { constructor(public input: any) {} } })[n];
	return {
		S3Client: class {
			constructor(config: any) {
				mockConfigs.push(config);
			}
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

import {
	awsGetFile,
	awsCreateFolder,
	awsDeleteFolder,
	moveFileInS3,
	deleteFileInS3,
	createS3Bucket,
	uploadStreamToS3,
} from '../nodes/AwsS3Custom/GenericFunctions';

const context = {
	getNode: () => ({ name: 'S3', type: 'test', typeVersion: 1, position: [0, 0], parameters: {} }),
};
const sent = () => mockSend.mock.calls.map(([cmd]) => ({ name: cmd.constructor.name, input: cmd.input }));
const notFound = () => Object.assign(new Error('not found'), { name: 'NotFound' });

beforeEach(() => {
	mockSend.mockReset();
	mockConfigs.length = 0;
});

describe('client configuration', () => {
	const call = (provider: string, endpoint: string) => {
		mockSend.mockResolvedValue({ Body: Readable.from([Buffer.from('x')]) });
		return awsGetFile(context, 'b', 'k', 'AKIA', 'secret', 'eu-west-1', endpoint, provider);
	};

	test('aws provider uses the default endpoint and virtual-host style', async () => {
		await call('aws', '');
		expect(mockConfigs[0]).toEqual({
			credentials: { accessKeyId: 'AKIA', secretAccessKey: 'secret' },
			region: 'eu-west-1',
		});
	});

	test('custom provider with an endpoint uses it with path-style addressing', async () => {
		await call('custom', 'https://s3.example.test');
		expect(mockConfigs[0]).toMatchObject({ endpoint: 'https://s3.example.test', forcePathStyle: true });
	});

	test('custom provider without an endpoint falls back to AWS', async () => {
		await call('custom', '');
		expect(mockConfigs[0]).not.toHaveProperty('endpoint');
		expect(mockConfigs[0]).not.toHaveProperty('forcePathStyle');
	});
});

describe('awsGetFile', () => {
	test('joins streamed chunks and returns the content type', async () => {
		mockSend.mockResolvedValue({
			Body: Readable.from([Buffer.from('he'), Buffer.from('llo')]),
			ContentType: 'text/plain',
		});
		const res = await awsGetFile(context, 'b', 'k', 'a', 's', 'r', '', 'aws');
		expect(res.fileContent.toString()).toBe('hello');
		expect(res.metadata.ContentType).toBe('text/plain');
		expect(sent()[0]).toEqual({ name: 'GetObjectCommand', input: { Bucket: 'b', Key: 'k' } });
	});

	test('wraps SDK errors in a NodeOperationError', async () => {
		mockSend.mockRejectedValue(new Error('AccessDenied'));
		await expect(awsGetFile(context, 'b', 'k', 'a', 's', 'r', '', 'aws')).rejects.toMatchObject({
			name: 'NodeOperationError',
			message: 'AccessDenied',
		});
	});
});

describe('move / delete', () => {
	test('moveFileInS3 copies then deletes the source', async () => {
		mockSend.mockResolvedValue({});
		const res = await moveFileInS3(context, 'src', 'a.txt', 'dst', 'b.txt', 'a', 's', 'r', '', 'aws');
		expect(sent()).toEqual([
			{ name: 'CopyObjectCommand', input: { CopySource: '/src/a.txt', Bucket: 'dst', Key: 'b.txt' } },
			{ name: 'DeleteObjectCommand', input: { Bucket: 'src', Key: 'a.txt' } },
		]);
		expect(res.success).toBe(true);
	});

	test('deleteFileInS3 deletes the key', async () => {
		mockSend.mockResolvedValue({});
		const res = await deleteFileInS3(context, 'b', 'k', 'a', 's', 'r', '', 'aws');
		expect(sent()).toEqual([{ name: 'DeleteObjectCommand', input: { Bucket: 'b', Key: 'k' } }]);
		expect(res[0].success).toBe(true);
	});
});

describe('folders', () => {
	test('awsCreateFolder puts the marker object when the folder is absent', async () => {
		mockSend.mockRejectedValueOnce(notFound()).mockResolvedValue({});
		const res = await awsCreateFolder(context, 'b', 'f', 'a', 's', 'r', '', 'aws');
		expect(sent().map((c) => c.name)).toEqual(['HeadObjectCommand', 'PutObjectCommand']);
		// same key shape as awsDeleteFolder ("f/"), not "b/f/" nested under the bucket name
		expect(sent().map((c) => c.input.Key)).toEqual(['f/', 'f/']);
		expect(res).toEqual({ success: true });
	});

	test('awsCreateFolder refuses to overwrite an existing folder', async () => {
		mockSend.mockResolvedValue({});
		await expect(awsCreateFolder(context, 'b', 'f', 'a', 's', 'r', '', 'aws')).rejects.toThrow(/already exists/);
		expect(sent().map((c) => c.name)).toEqual(['HeadObjectCommand']);
	});

	test('awsDeleteFolder reports a missing folder', async () => {
		mockSend.mockRejectedValueOnce(notFound());
		await expect(awsDeleteFolder(context, 'b', 'f', 'a', 's', 'r', '', 'aws')).rejects.toThrow(/does not exist/);
	});

	test('awsDeleteFolder deletes the contents, then the folder key', async () => {
		mockSend
			.mockResolvedValueOnce({}) // head
			.mockResolvedValueOnce({ Contents: [{ Key: 'f/1' }, { Key: 'f/2' }] }) // list
			.mockResolvedValue({});
		await awsDeleteFolder(context, 'b', 'f', 'a', 's', 'r', '', 'aws');
		const calls = sent();
		expect(calls.map((c) => c.name)).toEqual([
			'HeadObjectCommand',
			'ListObjectsCommand',
			'DeleteObjectsCommand',
			'DeleteObjectCommand',
		]);
		expect(calls[2].input.Delete.Objects).toEqual([
			{ Bucket: 'b', Key: 'f/1' },
			{ Bucket: 'b', Key: 'f/2' },
		]);
		expect(calls[3].input).toEqual({ Bucket: 'b', Key: 'f/' });
	});
});

describe('createS3Bucket', () => {
	test('defaults to a private ACL', async () => {
		mockSend.mockResolvedValue({});
		await createS3Bucket(context, 'b', 'a', 's', 'r', '', 'aws');
		expect(sent()[0].input).toEqual({ Bucket: 'b', ACL: 'private' });
	});

	test('passes through an explicit ACL', async () => {
		mockSend.mockResolvedValue({});
		await createS3Bucket(context, 'b', 'a', 's', 'r', '', 'aws', { acl: 'public-read' });
		expect(sent()[0].input.ACL).toBe('public-read');
	});
});

describe('uploadStreamToS3', () => {
	const md5 = (b: Buffer) => createHash('md5').update(b).digest('base64');

	test('uploads a Buffer as a single checksummed part and completes the upload', async () => {
		const data = Buffer.from('payload');
		mockSend
			.mockResolvedValueOnce({ UploadId: 'u1' })
			.mockResolvedValueOnce({ ETag: 'e1' })
			.mockResolvedValueOnce({ Location: 'done' });
		const res = await uploadStreamToS3(context, 'b', 'a', 's', 'r', data, 'k', { ContentType: 'text/plain' }, '', 'aws');
		const calls = sent();
		expect(calls[0]).toEqual({
			name: 'CreateMultipartUploadCommand',
			input: { Bucket: 'b', Key: 'k', ContentType: 'text/plain' },
		});
		expect(calls[1].input).toMatchObject({ UploadId: 'u1', PartNumber: 1, ContentMD5: md5(data) });
		expect(calls[2].input).toMatchObject({ UploadId: 'u1', MultipartUpload: { Parts: [{ PartNumber: 1, ETag: 'e1' }] } });
		expect(res).toEqual({ Location: 'done' });
	});

	test('uploads each stream chunk as its own numbered part', async () => {
		mockSend
			.mockResolvedValueOnce({ UploadId: 'u2' })
			.mockResolvedValueOnce({ ETag: 'e1' })
			.mockResolvedValueOnce({ ETag: 'e2' })
			.mockResolvedValueOnce({});
		const stream = Readable.from([Buffer.from('aa'), Buffer.from('bb')]);
		await uploadStreamToS3(context, 'b', 'a', 's', 'r', stream, 'k', {}, '', 'aws');
		const calls = sent();
		expect(calls.map((c) => c.name)).toEqual([
			'CreateMultipartUploadCommand',
			'UploadPartCommand',
			'UploadPartCommand',
			'CompleteMultipartUploadCommand',
		]);
		expect(calls[3].input.MultipartUpload.Parts).toEqual([
			{ PartNumber: 1, ETag: 'e1' },
			{ PartNumber: 2, ETag: 'e2' },
		]);
	});

	test('wraps failures in a NodeOperationError', async () => {
		mockSend.mockRejectedValue(new Error('boom'));
		await expect(
			uploadStreamToS3(context, 'b', 'a', 's', 'r', Buffer.from('x'), 'k', {}, '', 'aws'),
		).rejects.toMatchObject({ name: 'NodeOperationError' });
	});
});
