import {
  ATTACHMENT_UPLOAD_METADATA_HEADER_MAX_LENGTH,
  isAttachmentUploadContentType,
  parseAttachmentUploadMetadata,
} from './attachment-upload-metadata';

const INSTANCE_ID = '8e3fd0fc-cc1e-43f5-9601-017dd26ad8ce';
const TASK_ID = '0b0f0a8c-6c5e-4d6f-9a51-6f4f2a0c1e11';
const SHA256 =
  '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824';

// Only builds the request header a client would send; the rules under test
// all live in parseAttachmentUploadMetadata.
function header(value: unknown): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function rawHeader(text: string): string {
  return Buffer.from(text, 'utf8').toString('base64url');
}

const validUpload = {
  filename: 'hello.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 5,
};
const validSupplement = { ...validUpload, instanceId: INSTANCE_ID };

function expectUploadRefused(
  value: string | readonly string[] | undefined,
  messagePart: string,
): void {
  const result = parseAttachmentUploadMetadata(value, 'upload');

  expect(result.ok).toBe(false);
  expect(result.ok ? '' : result.message).toContain(messagePart);
}

function expectSupplementRefused(
  value: string | readonly string[] | undefined,
  messagePart: string,
): void {
  const result = parseAttachmentUploadMetadata(value, 'supplement');

  expect(result.ok).toBe(false);
  expect(result.ok ? '' : result.message).toContain(messagePart);
}

describe('parseAttachmentUploadMetadata', (): void => {
  describe('a valid upload', (): void => {
    it('reads the required fields and fills the absent optional ones with null', (): void => {
      expect(
        parseAttachmentUploadMetadata(header(validUpload), 'upload'),
      ).toEqual({
        metadata: {
          checksumSha256: null,
          filename: 'hello.pdf',
          formFieldPath: null,
          instanceId: null,
          mimeType: 'application/pdf',
          sizeBytes: 5,
          taskId: null,
        },
        ok: true,
      });
    });

    it('reads every optional field, and keeps a Chinese filename as it is', (): void => {
      expect(
        parseAttachmentUploadMetadata(
          header({
            ...validUpload,
            checksumSha256: SHA256,
            filename: '驗收單 (final).pdf',
            formFieldPath: 'form.file',
            instanceId: INSTANCE_ID,
            taskId: TASK_ID,
          }),
          'upload',
        ),
      ).toEqual({
        metadata: {
          checksumSha256: SHA256,
          filename: '驗收單 (final).pdf',
          formFieldPath: 'form.file',
          instanceId: INSTANCE_ID,
          mimeType: 'application/pdf',
          sizeBytes: 5,
          taskId: TASK_ID,
        },
        ok: true,
      });
    });

    it('takes null for every nullable field', (): void => {
      const result = parseAttachmentUploadMetadata(
        header({
          ...validUpload,
          checksumSha256: null,
          formFieldPath: null,
          instanceId: null,
          taskId: null,
        }),
        'upload',
      );

      expect(result.ok).toBe(true);
    });

    it('lower-cases an upper-case UUID', (): void => {
      const result = parseAttachmentUploadMetadata(
        header({ ...validUpload, instanceId: INSTANCE_ID.toUpperCase() }),
        'upload',
      );

      expect(result.ok && result.metadata.instanceId).toBe(INSTANCE_ID);
    });
  });

  describe('a valid supplement', (): void => {
    it('reads the required fields and fills the absent optional ones with null', (): void => {
      expect(
        parseAttachmentUploadMetadata(header(validSupplement), 'supplement'),
      ).toEqual({
        metadata: {
          checksumSha256: null,
          filename: 'hello.pdf',
          instanceId: INSTANCE_ID,
          mimeType: 'application/pdf',
          note: null,
          sizeBytes: 5,
        },
        ok: true,
      });
    });

    it('reads the note and the checksum', (): void => {
      const result = parseAttachmentUploadMetadata(
        header({
          ...validSupplement,
          checksumSha256: SHA256,
          note: '補上驗收單\n第二行\t縮排\r\n',
        }),
        'supplement',
      );

      expect(result).toMatchObject({
        metadata: {
          checksumSha256: SHA256,
          note: '補上驗收單\n第二行\t縮排\r\n',
        },
        ok: true,
      });
    });
  });

  describe('the header itself', (): void => {
    it.each([
      ['missing', undefined],
      ['empty', ''],
    ])('refuses a header that is %s', (_label, value): void => {
      expectUploadRefused(value, 'required');
      expectSupplementRefused(value, 'required');
    });

    it('refuses a header sent more than once, as an array', (): void => {
      expectUploadRefused(
        [header(validUpload), header(validUpload)],
        'exactly once',
      );
      expectUploadRefused([], 'exactly once');
      // Node hands a custom header over as one string; an array is not that.
      expectUploadRefused([header(validUpload)], 'exactly once');
    });

    it('refuses a header Node joined from two with ", "', (): void => {
      expectUploadRefused(
        `${header(validUpload)}, ${header(validUpload)}`,
        'single base64url',
      );
      expectUploadRefused(
        `${header(validUpload)},${header(validUpload)}`,
        'single base64url',
      );
    });

    it('refuses whitespace, padding, the base64 alphabet and other characters before decoding', (): void => {
      const valid = header(validUpload);

      expectUploadRefused(` ${valid}`, 'single base64url');
      expectUploadRefused(`${valid}\n`, 'single base64url');
      expectUploadRefused(`${valid}=`, 'single base64url');
      expectUploadRefused(valid.replace('e', '+'), 'single base64url');
      expectUploadRefused(valid.replace('e', '/'), 'single base64url');
      expectUploadRefused(`${valid}!`, 'single base64url');
      // Buffer.from(…, 'base64url') would skip these and decode the rest.
      expectUploadRefused(`${valid.slice(0, 8)}*${valid.slice(8)}`, 'single');
    });

    it('refuses a length that no base64url value has', (): void => {
      expectUploadRefused(`${header(validUpload)}A`.slice(0, 5), 'single');
    });

    it('refuses a header one character over the length limit for its length, and lets one at the limit on to decoding', (): void => {
      const limit = ATTACHMENT_UPLOAD_METADATA_HEADER_MAX_LENGTH;

      expect(limit).toBe(12 * 1024);
      expectUploadRefused('A'.repeat(limit + 1), 'longer than');

      // Neither is a JSON object; the message tells which rule stopped it.
      const atLimit = parseAttachmentUploadMetadata(
        'A'.repeat(limit),
        'upload',
      );

      expect(atLimit.ok).toBe(false);
      expect(atLimit.ok ? '' : atLimit.message).not.toContain('longer than');
    });

    it('refuses bytes that are not UTF-8', (): void => {
      expectUploadRefused(
        Buffer.from([0x7b, 0xff, 0xfe, 0x7d]).toString('base64url'),
        'UTF-8',
      );
      // An overlong encoding of "/" and a lone continuation byte.
      expectUploadRefused(
        Buffer.from([0x22, 0xc0, 0xaf, 0x22]).toString('base64url'),
        'UTF-8',
      );
      expectUploadRefused(
        Buffer.from([0x22, 0x80, 0x22]).toString('base64url'),
        'UTF-8',
      );
    });

    it('does not let a UTF-8 byte order mark through', (): void => {
      const withBom = Buffer.concat([
        Buffer.from([0xef, 0xbb, 0xbf]),
        Buffer.from(JSON.stringify(validUpload), 'utf8'),
      ]).toString('base64url');

      expect(parseAttachmentUploadMetadata(withBom, 'upload').ok).toBe(false);
    });

    it.each([
      ['not JSON', 'not json'],
      ['truncated JSON', '{"filename":'],
      ['an array', '[]'],
      ['null', 'null'],
      ['a string', '"hello"'],
      ['a number', '5'],
      ['true', 'true'],
    ])('refuses a root that is %s', (_label, text): void => {
      expectUploadRefused(rawHeader(text), 'JSON object');
      expectSupplementRefused(rawHeader(text), 'JSON object');
    });
  });

  describe('the field list', (): void => {
    it.each([
      'uploaderMemberId',
      'contentBase64',
      'extra',
      'constructor',
      'toString',
    ])('refuses an unknown field %s on both kinds', (field): void => {
      expectUploadRefused(
        header({ ...validUpload, [field]: 'x' }),
        `"${field}"`,
      );
      expectSupplementRefused(
        header({ ...validSupplement, [field]: 'x' }),
        `"${field}"`,
      );
    });

    it('refuses __proto__ as a field', (): void => {
      // JSON.stringify drops a "__proto__" literal key, so write the text.
      const text = `{"filename":"a.pdf","mimeType":"application/pdf","sizeBytes":5,"__proto__":{"uploaderMemberId":"x"}}`;

      expectUploadRefused(rawHeader(text), '"__proto__"');
      expectSupplementRefused(
        rawHeader(
          `{"instanceId":"${INSTANCE_ID}","filename":"a.pdf","mimeType":"application/pdf","sizeBytes":5,"__proto__":{}}`,
        ),
        '"__proto__"',
      );
    });

    it('does not read a field from the prototype', (): void => {
      // `constructor` etc. are not own properties of the parsed object.
      expectUploadRefused(
        rawHeader('{"mimeType":"application/pdf","sizeBytes":5}'),
        'filename',
      );
    });

    it('takes only the fields of the kind: note is not an upload field, and formFieldPath and taskId are not supplement fields', (): void => {
      expectUploadRefused(header({ ...validUpload, note: 'x' }), '"note"');
      expectSupplementRefused(
        header({ ...validSupplement, formFieldPath: 'form.file' }),
        '"formFieldPath"',
      );
      expectSupplementRefused(
        header({ ...validSupplement, taskId: TASK_ID }),
        '"taskId"',
      );
    });
  });

  describe('filename', (): void => {
    it('takes 1 and 255 UTF-16 code units, and refuses 0 and 256', (): void => {
      const ok = (filename: string): boolean =>
        parseAttachmentUploadMetadata(
          header({ ...validUpload, filename }),
          'upload',
        ).ok;

      expect(ok('a')).toBe(true);
      expect(ok('a'.repeat(255))).toBe(true);
      expect(ok('')).toBe(false);
      expect(ok('a'.repeat(256))).toBe(false);
    });

    it('counts UTF-16 code units, so a surrogate pair is two', (): void => {
      const ok = (filename: string): boolean =>
        parseAttachmentUploadMetadata(
          header({ ...validUpload, filename }),
          'upload',
        ).ok;

      expect(ok('😀'.repeat(127))).toBe(true);
      expect(ok('😀'.repeat(127) + 'a')).toBe(true);
      expect(ok('😀'.repeat(128))).toBe(false);
    });

    it.each([
      ['NUL', '\u0000'],
      ['U+001F', '\u001f'],
      ['TAB', '\t'],
      ['LF', '\n'],
      ['DEL', '\u007f'],
    ])('refuses a control character: %s', (_label, character): void => {
      expectUploadRefused(
        header({ ...validUpload, filename: `a${character}b.pdf` }),
        'filename',
      );
    });

    it('takes U+0020 and U+0080 (just outside the control ranges)', (): void => {
      expect(
        parseAttachmentUploadMetadata(
          header({ ...validUpload, filename: 'a b\u0080.pdf' }),
          'upload',
        ).ok,
      ).toBe(true);
    });

    it.each([
      ['missing', undefined],
      ['null', null],
      ['a number', 5],
      ['an object', {}],
    ])('refuses a filename that is %s', (_label, filename): void => {
      expectUploadRefused(header({ ...validUpload, filename }), 'filename');
      expectSupplementRefused(
        header({ ...validSupplement, filename }),
        'filename',
      );
    });
  });

  describe('mimeType', (): void => {
    it.each([
      'application/pdf',
      'image/svg+xml',
      'application/vnd.ms-excel',
      'application/x-custom_type',
      'a/b',
      'Application/PDF',
      'text/!#$&^_.+-',
    ])('accepts %s', (mimeType): void => {
      expect(
        parseAttachmentUploadMetadata(
          header({ ...validUpload, mimeType }),
          'upload',
        ).ok,
      ).toBe(true);
    });

    it.each([
      ['empty', ''],
      ['no slash', 'pdf'],
      ['two slashes', 'a/b/c'],
      ['empty subtype', 'application/'],
      ['empty type', '/pdf'],
      ['a parameter', 'text/plain; charset=utf-8'],
      ['a space', 'text/pl ain'],
      ['a comma', 'text/plain,text/html'],
      ['a control character', 'text/pl\nain'],
      ['a non-ASCII character', 'text/純文字'],
    ])('refuses %s', (_label, mimeType): void => {
      expectUploadRefused(header({ ...validUpload, mimeType }), 'mimeType');
    });

    it('takes 255 characters and refuses 256', (): void => {
      // "a/" + 253 characters
      const at255 = `a/${'b'.repeat(253)}`;
      const at256 = `a/${'b'.repeat(254)}`;

      expect(at255).toHaveLength(255);
      expect(
        parseAttachmentUploadMetadata(
          header({ ...validUpload, mimeType: at255 }),
          'upload',
        ).ok,
      ).toBe(true);
      expectUploadRefused(
        header({ ...validUpload, mimeType: at256 }),
        'mimeType',
      );
    });

    it.each([undefined, null, 5, []])(
      'refuses a mimeType that is %p',
      (mimeType): void => {
        expectUploadRefused(header({ ...validUpload, mimeType }), 'mimeType');
      },
    );
  });

  describe('sizeBytes', (): void => {
    it('takes 1 and the largest safe integer, and refuses 0 and the one after', (): void => {
      const ok = (text: string): boolean =>
        parseAttachmentUploadMetadata(
          rawHeader(`{"filename":"a","mimeType":"a/b","sizeBytes":${text}}`),
          'upload',
        ).ok;

      expect(ok('1')).toBe(true);
      expect(ok(String(Number.MAX_SAFE_INTEGER))).toBe(true);
      expect(ok('0')).toBe(false);
      expect(ok('-1')).toBe(false);
      expect(ok(String(Number.MAX_SAFE_INTEGER + 1))).toBe(false);
    });

    it.each([
      ['a fraction', '1.5'],
      ['a string', '"5"'],
      ['null', 'null'],
      ['a boolean', 'true'],
      ['an array', '[5]'],
      ['beyond the double range', '1e999'],
    ])('refuses %s', (_label, text): void => {
      expectUploadRefused(
        rawHeader(`{"filename":"a","mimeType":"a/b","sizeBytes":${text}}`),
        'sizeBytes',
      );
    });

    it('refuses a missing sizeBytes', (): void => {
      expectUploadRefused(
        header({ filename: 'a', mimeType: 'a/b' }),
        'sizeBytes',
      );
    });

    it('takes a whole number written as 5.0 or 5e0', (): void => {
      // JSON numbers have no integer type; both parse to the number 5.
      for (const text of ['5.0', '5e0']) {
        expect(
          parseAttachmentUploadMetadata(
            rawHeader(`{"filename":"a","mimeType":"a/b","sizeBytes":${text}}`),
            'upload',
          ),
        ).toMatchObject({ metadata: { sizeBytes: 5 }, ok: true });
      }
    });
  });

  describe('formFieldPath', (): void => {
    it('takes 255 characters and refuses 256', (): void => {
      expect(
        parseAttachmentUploadMetadata(
          header({ ...validUpload, formFieldPath: 'f'.repeat(255) }),
          'upload',
        ).ok,
      ).toBe(true);
      expectUploadRefused(
        header({ ...validUpload, formFieldPath: 'f'.repeat(256) }),
        'formFieldPath',
      );
    });

    it('refuses a control character, a newline included', (): void => {
      expectUploadRefused(
        header({ ...validUpload, formFieldPath: 'form\n.file' }),
        'formFieldPath',
      );
      expectUploadRefused(
        header({ ...validUpload, formFieldPath: 'form\u007f' }),
        'formFieldPath',
      );
    });

    it('refuses a value that is neither a string nor null', (): void => {
      expectUploadRefused(
        header({ ...validUpload, formFieldPath: 5 }),
        'formFieldPath',
      );
    });
  });

  describe('instanceId and taskId', (): void => {
    it.each([
      ['not a UUID', 'not-a-uuid'],
      ['too short', INSTANCE_ID.slice(1)],
      ['too long', `${INSTANCE_ID}0`],
      ['without dashes', INSTANCE_ID.replace(/-/g, '')],
      ['with a non-hex digit', INSTANCE_ID.replace('8e3f', '8e3g')],
      ['with a space', ` ${INSTANCE_ID}`],
      ['a number', 5],
      ['an empty string', ''],
    ])(
      'refuses an upload instanceId that is %s',
      (_label, instanceId): void => {
        expectUploadRefused(
          header({ ...validUpload, instanceId }),
          'instanceId',
        );
      },
    );

    it('refuses a taskId that is not a UUID', (): void => {
      expectUploadRefused(
        header({ ...validUpload, taskId: 'task-1' }),
        'taskId',
      );
    });

    it('takes a UUID of any version', (): void => {
      // Version 7, which a [1-5] pattern would refuse.
      const v7 = '0190a8c2-3f4e-7abc-8def-0123456789ab';

      expect(
        parseAttachmentUploadMetadata(
          header({ ...validUpload, instanceId: v7 }),
          'upload',
        ),
      ).toMatchObject({ metadata: { instanceId: v7 }, ok: true });
    });

    it('requires the instanceId of a supplement', (): void => {
      expectSupplementRefused(header(validUpload), 'instanceId');
      expectSupplementRefused(
        header({ ...validUpload, instanceId: null }),
        'instanceId',
      );
      expectSupplementRefused(
        header({ ...validUpload, instanceId: 'x' }),
        'instanceId',
      );
    });
  });

  describe('checksumSha256', (): void => {
    it.each([
      ['upper-case hex', SHA256.toUpperCase()],
      ['63 characters', SHA256.slice(1)],
      ['65 characters', `${SHA256}0`],
      ['a non-hex digit', `g${SHA256.slice(1)}`],
      ['a number', 5],
      ['an empty string', ''],
    ])('refuses %s', (_label, checksumSha256): void => {
      expectUploadRefused(
        header({ ...validUpload, checksumSha256 }),
        'checksumSha256',
      );
      expectSupplementRefused(
        header({ ...validSupplement, checksumSha256 }),
        'checksumSha256',
      );
    });
  });

  describe('note', (): void => {
    it('takes 2000 code units and refuses 2001', (): void => {
      const parse = (note: string): boolean =>
        parseAttachmentUploadMetadata(
          header({ ...validSupplement, note }),
          'supplement',
        ).ok;

      expect(parse('字'.repeat(2000))).toBe(true);
      expect(parse('字'.repeat(2001))).toBe(false);
      expect(parse('😀'.repeat(1000))).toBe(true);
      expect(parse('😀'.repeat(1000) + 'a')).toBe(false);
    });

    it.each([
      ['NUL', '\u0000'],
      ['BS', '\u0008'],
      ['VT', '\u000b'],
      ['FF', '\u000c'],
      ['SO', '\u000e'],
      ['U+001F', '\u001f'],
      ['DEL', '\u007f'],
    ])('refuses the control character %s', (_label, character): void => {
      expectSupplementRefused(
        header({ ...validSupplement, note: `a${character}b` }),
        'note',
      );
    });

    it('takes tab, newline and carriage return', (): void => {
      expect(
        parseAttachmentUploadMetadata(
          header({ ...validSupplement, note: 'a\tb\nc\rd' }),
          'supplement',
        ).ok,
      ).toBe(true);
    });

    it('refuses a note that is neither a string nor null', (): void => {
      expectSupplementRefused(header({ ...validSupplement, note: 5 }), 'note');
    });
  });
});

describe('isAttachmentUploadContentType', (): void => {
  it.each([
    'application/octet-stream',
    'Application/Octet-Stream',
    'APPLICATION/OCTET-STREAM',
    'application/octet-stream; charset=binary',
    'application/octet-stream;charset=binary',
    'application/octet-stream ;boundary=x',
    '  application/octet-stream  ',
  ])('accepts %p', (value): void => {
    expect(isAttachmentUploadContentType(value)).toBe(true);
  });

  it.each([
    undefined,
    '',
    'application/json',
    'text/plain',
    'multipart/form-data; boundary=x',
    'application/octet-streamx',
    'application/octet',
    'x-application/octet-stream',
    ';application/octet-stream',
    'text/plain; application/octet-stream',
  ])('refuses %p', (value): void => {
    expect(isAttachmentUploadContentType(value)).toBe(false);
  });
});
