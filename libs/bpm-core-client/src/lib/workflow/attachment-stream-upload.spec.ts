import {
  configureBPMClient,
  readAttachmentUploadMaxBytes,
  type BPMClientConfig,
} from '../client-config';
import { readRequestErrorCode } from '../graphql-client';
import {
  BPMAttachmentUploadError,
  formatAttachmentSizeLimit,
  formatAttachmentTooLargeMessage,
  supplementInstanceAttachment,
  uploadAttachment,
  type AttachmentRecord,
} from './workflow-api';

const MIB = 1024 * 1024;
const INSTANCE_ID = '11111111-1111-4111-8111-111111111111';
const TASK_ID = '22222222-2222-4222-8222-222222222222';

const RECORD: AttachmentRecord = {
  checksumSha256: 'a'.repeat(64),
  createdAt: '2026-12-18T04:00:00.000Z',
  filename: '合約.pdf',
  formFieldPath: 'contract',
  id: 'att-1',
  instanceId: INSTANCE_ID,
  mimeType: 'application/pdf',
  note: null,
  sizeBytes: '5',
  source: 'FORM',
  storageKey: 'k',
  storageProvider: 'local',
  taskId: null,
  uploaderMemberId: 'member-1',
};

type FetchMock = jest.Mock<
  Promise<Response>,
  [RequestInfo | URL, RequestInit?]
>;

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
}

function configure(
  config: BPMClientConfig,
  respond: () => Promise<Response> = async (): Promise<Response> =>
    jsonResponse(201, RECORD),
): FetchMock {
  const fetchMock = jest.fn<
    Promise<Response>,
    [RequestInfo | URL, RequestInit?]
  >((): Promise<Response> => respond());

  configureBPMClient({
    ...config,
    fetch: fetchMock as unknown as typeof fetch,
  });

  return fetchMock;
}

function lastRequest(fetchMock: FetchMock): {
  readonly init: RequestInit;
  readonly url: string;
} {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const [url, init] = fetchMock.mock.calls[0] ?? [];

  return { init: init ?? {}, url: String(url) };
}

function decodeMetadata(init: RequestInit): Record<string, unknown> {
  const headers = init.headers as Record<string, string>;

  return JSON.parse(
    Buffer.from(headers['X-BPM-Attachment'] ?? '', 'base64url').toString(
      'utf8',
    ),
  ) as Record<string, unknown>;
}

function bigFile(size: number, name = 'big.bin'): File {
  return new File([new Uint8Array(size)], name);
}

describe('streaming attachment upload (ADR 31 §3)', () => {
  const originalFetch = globalThis.fetch;

  afterEach((): void => {
    configureBPMClient({});
    globalThis.fetch = originalFetch;
  });

  describe('readAttachmentUploadMaxBytes (§3.1)', () => {
    it('is 10 MiB when no upload URL is set, whatever the max says', () => {
      configureBPMClient({});
      expect(readAttachmentUploadMaxBytes()).toBe(10 * MIB);

      configureBPMClient({ attachmentUploadMaxBytes: 60 * MIB });
      expect(readAttachmentUploadMaxBytes()).toBe(10 * MIB);
    });

    it('is the configured value when both are set', () => {
      configureBPMClient({
        attachmentUploadBaseUrl: 'https://h.example/attachments',
        attachmentUploadMaxBytes: 60 * MIB,
      });

      expect(readAttachmentUploadMaxBytes()).toBe(60 * MIB);
    });

    it('is null when only the URL is set', () => {
      configureBPMClient({
        attachmentUploadBaseUrl: 'https://h.example/attachments',
      });

      expect(readAttachmentUploadMaxBytes()).toBeNull();
    });

    it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
      'treats %p as not set',
      (maxBytes) => {
        configureBPMClient({
          attachmentUploadBaseUrl: 'https://h.example/attachments',
          attachmentUploadMaxBytes: maxBytes,
        });

        expect(readAttachmentUploadMaxBytes()).toBeNull();
      },
    );

    it('treats a blank URL as not set', () => {
      configureBPMClient({
        attachmentUploadBaseUrl: '  ',
        attachmentUploadMaxBytes: 60 * MIB,
      });

      expect(readAttachmentUploadMaxBytes()).toBe(10 * MIB);
    });
  });

  describe('without attachmentUploadBaseUrl (GraphQL, unchanged)', () => {
    it('sends uploadAttachment through GraphQL and does not pre-check the size', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { uploadAttachment: RECORD } }),
      );
      const file = bigFile(10 * MIB + 1);

      await expect(
        uploadAttachment({ file, formFieldPath: 'contract' }),
      ).resolves.toEqual(RECORD);

      const { init, url } = lastRequest(fetchMock);
      const body = JSON.parse(String(init.body)) as {
        query: string;
        variables: { input: Record<string, unknown> };
      };

      expect(url).toBe('https://h.example/graphql');
      expect(body.query).toContain('mutation UploadAttachment');
      expect(body.variables.input).toMatchObject({
        filename: 'big.bin',
        formFieldPath: 'contract',
        mimeType: 'application/octet-stream',
        sizeBytes: 10 * MIB + 1,
      });
      expect(typeof body.variables.input['contentBase64']).toBe('string');
      expect(String(body.variables.input['checksumSha256'])).toHaveLength(64);
    });

    it('sends supplementInstanceAttachment through GraphQL', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { supplementInstanceAttachment: RECORD } }),
      );

      await supplementInstanceAttachment({
        file: new File(['hello'], 'a.txt', { type: 'text/plain' }),
        instanceId: INSTANCE_ID,
        note: ' memo ',
      });

      const { init, url } = lastRequest(fetchMock);
      const body = JSON.parse(String(init.body)) as {
        query: string;
        variables: { input: Record<string, unknown> };
      };

      expect(url).toBe('https://h.example/graphql');
      expect(body.query).toContain('mutation SupplementInstanceAttachment');
      expect(body.variables.input).toMatchObject({
        contentBase64: 'aGVsbG8=',
        instanceId: INSTANCE_ID,
        note: 'memo',
      });
    });
  });

  describe('without attachmentUploadBaseUrl, byte for byte as before (ADR 31 §6 C)', () => {
    // The mutation text and variables the client sent before the streaming
    // path existed, written out so a change to either shows up here.
    const RECORD_FIELDS = [
      '        checksumSha256',
      '        createdAt',
      '        filename',
      '        formFieldPath',
      '        id',
      '        instanceId',
      '        mimeType',
      '        note',
      '        sizeBytes',
      '        source',
      '        storageKey',
      '        storageProvider',
      '        taskId',
      '        uploaderMemberId',
    ];
    const UPLOAD_QUERY = [
      'mutation UploadAttachment($input: UploadAttachmentInput!) {',
      '      uploadAttachment(input: $input) {',
      ...RECORD_FIELDS,
      '      }',
      '    }',
    ].join('\n');
    const SUPPLEMENT_QUERY = [
      'mutation SupplementInstanceAttachment($input: SupplementInstanceAttachmentInput!) {',
      '      supplementInstanceAttachment(input: $input) {',
      ...RECORD_FIELDS,
      '      }',
      '    }',
    ].join('\n');
    const HELLO_SHA256 =
      '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';

    it('sends the uploadAttachment mutation with exactly these variables', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { uploadAttachment: RECORD } }),
      );

      await uploadAttachment({
        file: new File(['hello'], 'a.txt', { type: 'text/plain' }),
        formFieldPath: 'contract',
        instanceId: INSTANCE_ID,
        taskId: TASK_ID,
      });

      const { init, url } = lastRequest(fetchMock);

      expect(url).toBe('https://h.example/graphql');
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('include');
      expect(JSON.parse(String(init.body))).toEqual({
        query: UPLOAD_QUERY,
        variables: {
          input: {
            checksumSha256: HELLO_SHA256,
            contentBase64: 'aGVsbG8=',
            filename: 'a.txt',
            formFieldPath: 'contract',
            instanceId: INSTANCE_ID,
            mimeType: 'text/plain',
            sizeBytes: 5,
            taskId: TASK_ID,
          },
        },
      });
    });

    it('sends null ids and the fallback media type when none are given', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { uploadAttachment: RECORD } }),
      );

      await uploadAttachment({
        file: new File(['hello'], 'a.bin'),
        formFieldPath: 'contract',
      });

      expect(JSON.parse(String(lastRequest(fetchMock).init.body))).toEqual({
        query: UPLOAD_QUERY,
        variables: {
          input: {
            checksumSha256: HELLO_SHA256,
            contentBase64: 'aGVsbG8=',
            filename: 'a.bin',
            formFieldPath: 'contract',
            instanceId: null,
            mimeType: 'application/octet-stream',
            sizeBytes: 5,
            taskId: null,
          },
        },
      });
    });

    it('sends the supplementInstanceAttachment mutation with exactly these variables', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { supplementInstanceAttachment: RECORD } }),
      );

      await supplementInstanceAttachment({
        file: new File(['hello'], 'a.txt', { type: 'text/plain' }),
        instanceId: INSTANCE_ID,
        note: ' memo ',
      });

      const { init, url } = lastRequest(fetchMock);

      expect(url).toBe('https://h.example/graphql');
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('include');
      expect(JSON.parse(String(init.body))).toEqual({
        query: SUPPLEMENT_QUERY,
        variables: {
          input: {
            checksumSha256: HELLO_SHA256,
            contentBase64: 'aGVsbG8=',
            filename: 'a.txt',
            instanceId: INSTANCE_ID,
            mimeType: 'text/plain',
            note: 'memo',
            sizeBytes: 5,
          },
        },
      });
    });

    it('sends a null note for a blank one', async (): Promise<void> => {
      const fetchMock = configure({ baseUrl: 'https://h.example' }, async () =>
        jsonResponse(200, { data: { supplementInstanceAttachment: RECORD } }),
      );

      await supplementInstanceAttachment({
        file: new File(['hello'], 'a.txt', { type: 'text/plain' }),
        instanceId: INSTANCE_ID,
        note: '   ',
      });

      expect(
        (
          JSON.parse(String(lastRequest(fetchMock).init.body)) as {
            variables: { input: { note: unknown } };
          }
        ).variables.input.note,
      ).toBeNull();
    });
  });

  describe('with attachmentUploadBaseUrl', () => {
    const STREAM = { attachmentUploadBaseUrl: 'https://h.example/attachments' };

    it('posts the file itself to /upload with the metadata header', async (): Promise<void> => {
      const fetchMock = configure(STREAM);
      const file = new File(['hello'], '合約 final.pdf', {
        type: 'application/pdf',
      });

      const result = await uploadAttachment({
        file,
        formFieldPath: 'contract',
        instanceId: INSTANCE_ID,
        taskId: TASK_ID,
      });
      const { init, url } = lastRequest(fetchMock);
      const headers = init.headers as Record<string, string>;

      expect(result).toEqual(RECORD);
      expect(url).toBe('https://h.example/attachments/upload');
      expect(init.method).toBe('POST');
      expect(init.credentials).toBe('include');
      expect(init.body).toBe(file);
      expect(headers['Content-Type']).toBe('application/octet-stream');
      expect(headers['X-BPM-Attachment']).toMatch(/^[A-Za-z0-9_-]+$/);
      expect(decodeMetadata(init)).toEqual({
        filename: '合約 final.pdf',
        formFieldPath: 'contract',
        instanceId: INSTANCE_ID,
        mimeType: 'application/pdf',
        sizeBytes: 5,
        taskId: TASK_ID,
      });
      expect(Object.keys(headers).join(',')).not.toMatch(/uploaderMemberId/i);
      expect(JSON.stringify(decodeMetadata(init))).not.toContain(
        'uploaderMemberId',
      );
    });

    it('sends null instanceId and taskId by default and no checksum', async (): Promise<void> => {
      const fetchMock = configure(STREAM);

      await uploadAttachment({
        file: new File(['x'], 'a.txt'),
        formFieldPath: 'f',
      });

      const metadata = decodeMetadata(lastRequest(fetchMock).init);

      expect(metadata).toMatchObject({ instanceId: null, taskId: null });
      expect(metadata).not.toHaveProperty('checksumSha256');
    });

    it('posts to /supplement with the trimmed note', async (): Promise<void> => {
      const fetchMock = configure(STREAM);
      const file = new File(['hello'], '補件.txt', { type: 'text/plain' });

      await supplementInstanceAttachment({
        file,
        instanceId: INSTANCE_ID,
        note: '  補上簽約後的正本  ',
      });
      const { init, url } = lastRequest(fetchMock);

      expect(url).toBe('https://h.example/attachments/supplement');
      expect(init.body).toBe(file);
      expect(decodeMetadata(init)).toEqual({
        filename: '補件.txt',
        instanceId: INSTANCE_ID,
        mimeType: 'text/plain',
        note: '補上簽約後的正本',
        sizeBytes: 5,
      });
    });

    it('sends a null note when it is blank or missing', async (): Promise<void> => {
      const blank = configure(STREAM);

      await supplementInstanceAttachment({
        file: new File(['x'], 'a.txt'),
        instanceId: INSTANCE_ID,
        note: '   ',
      });
      expect(decodeMetadata(lastRequest(blank).init)['note']).toBeNull();

      const missing = configure(STREAM);

      await supplementInstanceAttachment({
        file: new File(['x'], 'a.txt'),
        instanceId: INSTANCE_ID,
      });
      expect(decodeMetadata(lastRequest(missing).init)['note']).toBeNull();
    });

    it('uses the configured fetch, not the global one, and merges configured headers', async (): Promise<void> => {
      const globalFetch = jest.fn();

      globalThis.fetch = globalFetch as unknown as typeof fetch;
      const fetchMock = configure({
        ...STREAM,
        headers: { 'X-Service-Token': 'tok' },
      });

      await uploadAttachment({
        file: new File(['x'], 'a.txt'),
        formFieldPath: 'f',
      });

      expect(globalFetch).not.toHaveBeenCalled();
      expect(lastRequest(fetchMock).init.headers).toMatchObject({
        'Content-Type': 'application/octet-stream',
        'X-Service-Token': 'tok',
      });
    });

    it('does not let configured headers replace Content-Type', async (): Promise<void> => {
      const fetchMock = configure({
        ...STREAM,
        headers: { 'Content-Type': 'application/json' },
      });

      await uploadAttachment({
        file: new File(['x'], 'a.txt'),
        formFieldPath: 'f',
      });

      expect(
        (lastRequest(fetchMock).init.headers as Record<string, string>)[
          'Content-Type'
        ],
      ).toBe('application/octet-stream');
    });

    it('drops a trailing slash from the base URL', async (): Promise<void> => {
      const fetchMock = configure({
        attachmentUploadBaseUrl: 'https://h.example/attachments//',
      });

      await uploadAttachment({
        file: new File(['x'], 'a.txt'),
        formFieldPath: 'f',
      });

      expect(lastRequest(fetchMock).url).toBe(
        'https://h.example/attachments/upload',
      );
    });

    it.each([
      '',
      'text/plain;charset=utf-8',
      'not a type',
      `a/${'b'.repeat(300)}`,
    ])(
      'sends application/octet-stream for the file type %p',
      async (type): Promise<void> => {
        const fetchMock = configure(STREAM);

        await uploadAttachment({
          file: new File(['x'], 'a.bin', { type }),
          formFieldPath: 'f',
        });

        expect(decodeMetadata(lastRequest(fetchMock).init)['mimeType']).toBe(
          'application/octet-stream',
        );
      },
    );

    it('encodes the header without padding', async (): Promise<void> => {
      const fetchMock = configure(STREAM);

      await uploadAttachment({
        file: new File(['x'], 'ab.txt'),
        formFieldPath: 'f',
      });

      const header = (
        lastRequest(fetchMock).init.headers as Record<string, string>
      )['X-BPM-Attachment'];

      expect(header).not.toContain('=');
      expect(header).not.toMatch(/[+/]/);
    });
  });

  describe('size pre-check (§3.1)', () => {
    const STREAM_WITH_MAX = {
      attachmentUploadBaseUrl: 'https://h.example/attachments',
      attachmentUploadMaxBytes: 5,
    };

    it('refuses a file over the limit without sending anything', async (): Promise<void> => {
      const fetchMock = configure(STREAM_WITH_MAX);
      const error = await uploadAttachment({
        file: bigFile(6),
        formFieldPath: 'f',
      }).catch((caught: unknown): unknown => caught);

      expect(error).toBeInstanceOf(BPMAttachmentUploadError);
      expect(error).toMatchObject({
        code: 'ATTACHMENT_TOO_LARGE',
        maxBytes: 5,
        status: null,
      });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('refuses a supplement over the limit without sending anything', async (): Promise<void> => {
      const fetchMock = configure(STREAM_WITH_MAX);

      await expect(
        supplementInstanceAttachment({
          file: bigFile(6),
          instanceId: INSTANCE_ID,
        }),
      ).rejects.toMatchObject({ code: 'ATTACHMENT_TOO_LARGE', maxBytes: 5 });
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('sends a file exactly at the limit', async (): Promise<void> => {
      const fetchMock = configure(STREAM_WITH_MAX);

      await uploadAttachment({ file: bigFile(5), formFieldPath: 'f' });

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('words the refusal with the limit in MB', async (): Promise<void> => {
      configure({
        attachmentUploadBaseUrl: 'https://h.example/attachments',
        attachmentUploadMaxBytes: 2 * MIB,
      });

      await expect(
        uploadAttachment({ file: bigFile(2 * MIB + 1), formFieldPath: 'f' }),
      ).rejects.toThrow('檔案超過 2 MB 上限');
    });

    it('does not pre-check when only the URL is set', async (): Promise<void> => {
      const fetchMock = configure({
        attachmentUploadBaseUrl: 'https://h.example/attachments',
      });

      await uploadAttachment({ file: bigFile(11 * MIB), formFieldPath: 'f' });

      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('responses (§3.2)', () => {
    const STREAM = { attachmentUploadBaseUrl: 'https://h.example/attachments' };
    const file = (): File => new File(['x'], 'a.txt');

    async function failWith(
      status: number,
      body?: unknown,
      config: BPMClientConfig = STREAM,
    ): Promise<BPMAttachmentUploadError> {
      configure(config, async () =>
        body === undefined
          ? new Response('not json', { status })
          : jsonResponse(status, body),
      );

      const error = await uploadAttachment({
        file: file(),
        formFieldPath: 'f',
      }).catch((caught: unknown): unknown => caught);

      expect(error).toBeInstanceOf(BPMAttachmentUploadError);

      return error as BPMAttachmentUploadError;
    }

    it('parses a 201 body as the attachment record', async (): Promise<void> => {
      configure(STREAM);

      await expect(
        uploadAttachment({ file: file(), formFieldPath: 'f' }),
      ).resolves.toEqual(RECORD);
    });

    it('treats an unreadable 2xx body as UPLOAD_FAILED', async (): Promise<void> => {
      configure(STREAM, async () => new Response('oops', { status: 201 }));

      await expect(
        uploadAttachment({ file: file(), formFieldPath: 'f' }),
      ).rejects.toMatchObject({ code: 'UPLOAD_FAILED', status: 201 });
    });

    it('maps 413 with a known limit', async (): Promise<void> => {
      const error = await failWith(
        413,
        { message: 'ignored' },
        {
          ...STREAM,
          attachmentUploadMaxBytes: 40 * MIB,
        },
      );

      expect(error).toMatchObject({
        code: 'ATTACHMENT_TOO_LARGE',
        maxBytes: 40 * MIB,
        message: '檔案超過 40 MB 上限',
        status: 413,
      });
    });

    it('maps 413 without a known limit', async (): Promise<void> => {
      const error = await failWith(413);

      expect(error).toMatchObject({
        code: 'ATTACHMENT_TOO_LARGE',
        maxBytes: null,
        message: '檔案超過系統上限',
        status: 413,
      });
    });

    it('maps 401', async (): Promise<void> => {
      expect(await failWith(401, { message: 'Unauthorized' })).toMatchObject({
        code: 'UNAUTHENTICATED',
        message: '登入已逾時，請重新登入',
        status: 401,
      });
    });

    it.each([
      [403, 'FORBIDDEN', '沒有權限上傳到這張單'],
      [404, 'NOT_FOUND', '找不到這張單'],
      [409, 'CONFLICT', '這張單目前不能補附件'],
      [400, 'UPLOAD_FAILED', '上傳失敗'],
      [415, 'UPLOAD_FAILED', '上傳失敗'],
      [500, 'UPLOAD_FAILED', '上傳失敗'],
      [502, 'UPLOAD_FAILED', '上傳失敗'],
    ])(
      'maps %i to %s, with the response message when it has one',
      async (status, code, fallback): Promise<void> => {
        expect(await failWith(status, { message: '案件已結案' })).toMatchObject(
          {
            code,
            message: '案件已結案',
            status,
          },
        );
        expect(await failWith(status)).toMatchObject({
          code,
          message: fallback,
          status,
        });
        expect(await failWith(status, { message: '' })).toMatchObject({
          message: fallback,
        });
        expect(await failWith(status, { message: ['a', 'b'] })).toMatchObject({
          message: fallback,
        });
        expect(await failWith(status, 'plain')).toMatchObject({
          message: fallback,
        });
      },
    );

    it('maps a fetch that throws to NETWORK_ERROR', async (): Promise<void> => {
      configure(STREAM, async () => {
        throw new TypeError('fetch failed');
      });

      const error = await uploadAttachment({
        file: file(),
        formFieldPath: 'f',
      }).catch((caught: unknown): unknown => caught);

      expect(error).toBeInstanceOf(BPMAttachmentUploadError);
      expect(error).toMatchObject({
        code: 'NETWORK_ERROR',
        message: '連線中斷，檔案未上傳',
        status: null,
      });
    });

    it('is an Error whose code readRequestErrorCode reads', async (): Promise<void> => {
      const error = await failWith(403);

      expect(error).toBeInstanceOf(Error);
      expect(error.name).toBe('BPMAttachmentUploadError');
      expect(readRequestErrorCode(error)).toBe('FORBIDDEN');
    });

    it('maps the supplement endpoint the same way', async (): Promise<void> => {
      configure(STREAM, async () => jsonResponse(409, { message: '已結案' }));

      await expect(
        supplementInstanceAttachment({ file: file(), instanceId: INSTANCE_ID }),
      ).rejects.toMatchObject({ code: 'CONFLICT', message: '已結案' });
    });
  });

  describe('formatAttachmentTooLargeMessage', () => {
    it.each([
      [10 * MIB, '檔案超過 10 MB 上限'],
      [40 * MIB, '檔案超過 40 MB 上限'],
      [1.5 * MIB, '檔案超過 1.5 MB 上限'],
      [Math.round(2.04 * MIB), '檔案超過 2 MB 上限'],
      [Math.round(2.06 * MIB), '檔案超過 2.1 MB 上限'],
      [null, '檔案超過系統上限'],
    ])('%p', (maxBytes, expected) => {
      expect(formatAttachmentTooLargeMessage(maxBytes)).toBe(expected);
    });
  });

  describe('formatAttachmentSizeLimit', () => {
    it.each([
      [10 * MIB, '10 MB'],
      [1.5 * MIB, '1.5 MB'],
      [Math.round(2.04 * MIB), '2 MB'],
    ])('%p', (maxBytes, expected) => {
      expect(formatAttachmentSizeLimit(maxBytes)).toBe(expected);
    });
  });
});
