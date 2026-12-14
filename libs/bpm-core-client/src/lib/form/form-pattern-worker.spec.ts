import {
  FormDefinitionSchema,
  FormUiSchema,
} from '@rytass/bpm-core-shared/form';
import {
  FormPatternCheckRequest,
  FormPatternCheckResponse,
  FormPatternWorker,
  createFormPatternWorker,
  validateFormRendererValuesInWorker,
} from './form-pattern-worker';

const schema: FormDefinitionSchema = {
  fields: [
    {
      fieldKey: 'code',
      label: '代碼',
      pattern: '[A-Z]{3}',
      required: false,
      type: 'text',
    },
    {
      columns: [
        {
          fieldKey: 'sku',
          label: '料號',
          pattern: '[0-9]{4}',
          required: false,
          type: 'text',
        },
      ],
      fieldKey: 'items',
      label: '明細',
      required: false,
      type: 'table',
    },
    {
      fieldKey: 'note',
      label: '備註',
      required: false,
      type: 'text',
    },
  ],
  schemaVersion: 1,
};
const uiSchema: FormUiSchema = {
  layout: [
    { fieldKey: 'code', width: 'HALF' },
    { fieldKey: 'items', width: 'FULL' },
    { fieldKey: 'note', width: 'HALF' },
  ],
  schemaVersion: 1,
};

/**
 * A worker that answers each request on a later tick, with `answer` deciding
 * what it says; `RegExp#test` by default, like the real one under budget.
 */
const createFakeWorker = (
  answer: (
    request: FormPatternCheckRequest,
  ) => FormPatternCheckResponse['result'] | null = (request) =>
    new RegExp(request.source, request.flags).test(request.value),
): FormPatternWorker & {
  readonly received: () => readonly FormPatternCheckRequest[];
  readonly terminate: jest.Mock;
} => {
  const sent: FormPatternCheckRequest[][] = [];
  // One object: the validation sets its handlers on it, and the answers read
  // them from it.
  const worker: FormPatternWorker & {
    readonly received: () => readonly FormPatternCheckRequest[];
    readonly terminate: jest.Mock;
  } = {
    onerror: null,
    onmessage: null,
    postMessage: (requests): void => {
      sent.push([...requests]);
      requests.forEach((request, index) => {
        const result = answer(request);

        if (result !== null) {
          setTimeout(() => worker.onmessage?.({ data: { index, result } }), 0);
        }
      });
    },
    received: () => sent.flat(),
    terminate: jest.fn(),
  };

  return worker;
};

describe('validateFormRendererValuesInWorker', () => {
  it('runs every pattern in the worker and words a mismatch as before', async (): Promise<void> => {
    const worker = createFakeWorker();
    const result = await validateFormRendererValuesInWorker(
      {
        schema,
        uiSchema,
        values: { code: 'abc', items: [{ sku: '12' }, { sku: '1234' }] },
      },
      { createWorker: () => worker },
    );

    expect(result.errors).toEqual({
      code: '代碼格式不正確。',
      'items[0].sku': '料號格式不正確。',
    });
    expect(worker.received()).toEqual([
      { flags: 'u', source: '^(?:[A-Z]{3})$', value: 'abc' },
      { flags: 'u', source: '^(?:[0-9]{4})$', value: '12' },
      { flags: 'u', source: '^(?:[0-9]{4})$', value: '1234' },
    ]);
    expect(worker.terminate).toHaveBeenCalledTimes(1);
  });

  it('words a pattern the worker timed out on as not checked', async (): Promise<void> => {
    const result = await validateFormRendererValuesInWorker(
      { schema, uiSchema, values: { code: 'ABC' } },
      { createWorker: () => createFakeWorker(() => 'timeout') },
    );

    expect(result.errors).toEqual({
      code: '代碼的格式檢查逾時，請縮短內容後再試，或請表單設計者簡化格式。',
    });
  });

  it('terminates a worker that has not answered by the deadline', async (): Promise<void> => {
    jest.useFakeTimers();

    try {
      const worker = createFakeWorker(() => null);
      const pending = validateFormRendererValuesInWorker(
        { schema, uiSchema, values: { code: 'ABC' } },
        { createWorker: () => worker, deadlineMs: 300 },
      );

      await jest.advanceTimersByTimeAsync(300);

      await expect(pending).resolves.toMatchObject({
        errors: {
          code: '代碼的格式檢查逾時，請縮短內容後再試，或請表單設計者簡化格式。',
        },
      });
      expect(worker.terminate).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it('checks on the calling thread when no worker can run', async (): Promise<void> => {
    await expect(
      validateFormRendererValuesInWorker(
        { schema, uiSchema, values: { code: 'abc' } },
        { createWorker: () => null },
      ),
    ).resolves.toMatchObject({ errors: { code: '代碼格式不正確。' } });
    await expect(
      validateFormRendererValuesInWorker(
        { schema, uiSchema, values: { code: 'ABC' } },
        {
          createWorker: () => {
            throw new Error('blocked by the Content Security Policy');
          },
        },
      ),
    ).resolves.toMatchObject({ valid: true });
  });

  it('checks on the calling thread when the worker fails', async (): Promise<void> => {
    const failing: FormPatternWorker = {
      onerror: null,
      onmessage: null,
      postMessage: (): void => {
        setTimeout(() => failing.onerror?.(), 0);
      },
      terminate: jest.fn(),
    };

    await expect(
      validateFormRendererValuesInWorker(
        { schema, uiSchema, values: { code: 'abc' } },
        { createWorker: () => failing },
      ),
    ).resolves.toMatchObject({ errors: { code: '代碼格式不正確。' } });
  });

  it('starts no worker for values that reach no pattern', async (): Promise<void> => {
    const createWorker = jest.fn(() => createFakeWorker());

    await expect(
      validateFormRendererValuesInWorker(
        { schema, uiSchema, values: { note: 'free text' } },
        { createWorker },
      ),
    ).resolves.toMatchObject({ valid: true });
    expect(createWorker).not.toHaveBeenCalled();
  });

  it('carries the clock to both passes, so the date rules agree with the plain check', async (): Promise<void> => {
    const dateSchema: FormDefinitionSchema = {
      fields: [
        ...schema.fields,
        {
          earliest: { monthsAgo: 2 },
          fieldKey: 'startOn',
          label: '開始日',
          required: false,
          type: 'date',
        },
      ],
      schemaVersion: 1,
    };
    const dateUiSchema: FormUiSchema = {
      layout: [...uiSchema.layout, { fieldKey: 'startOn', width: 'HALF' }],
      schemaVersion: 1,
    };
    const clock = { timeZone: 'Asia/Taipei', today: '2026-12-14' };
    const values = { code: 'ABC', startOn: '2026-10-13' };
    const withWorker = await validateFormRendererValuesInWorker(
      { clock, schema: dateSchema, uiSchema: dateUiSchema, values },
      { createWorker: () => createFakeWorker() },
    );

    expect(withWorker.errors).toEqual({
      startOn: '開始日不可早於 2026-10-14。',
    });
    await expect(
      validateFormRendererValuesInWorker(
        { schema: dateSchema, uiSchema: dateUiSchema, values },
        { createWorker: () => null },
      ),
    ).resolves.toMatchObject({ valid: true });
  });

  it('carries the whole form to both passes, so a date compares with a field the checked schema lacks', async (): Promise<void> => {
    const whole: FormDefinitionSchema = {
      fields: [
        { fieldKey: 'from', label: '開始日', required: false, type: 'date' },
        {
          after: { fieldKey: 'from' },
          fieldKey: 'to',
          label: '結束日',
          required: false,
          type: 'date',
        },
      ],
      schemaVersion: 1,
    };
    const part: FormDefinitionSchema = {
      fields: [whole.fields[1]],
      schemaVersion: 1,
    };
    const partUi: FormUiSchema = {
      layout: [{ fieldKey: 'to', width: 'HALF' }],
      schemaVersion: 1,
    };
    const values = { from: '2026-12-05', to: '2026-12-01' };
    const wholeForm = { schema: whole, values };

    await expect(
      validateFormRendererValuesInWorker(
        { schema: part, uiSchema: partUi, values, wholeForm },
        { createWorker: () => createFakeWorker() },
      ),
    ).resolves.toMatchObject({ errors: { to: '結束日必須晚於開始日。' } });
    await expect(
      validateFormRendererValuesInWorker(
        { schema: part, uiSchema: partUi, values, wholeForm },
        { createWorker: () => null },
      ),
    ).resolves.toMatchObject({ errors: { to: '結束日必須晚於開始日。' } });
  });

  it('has no worker to offer outside a browser', (): void => {
    expect(createFormPatternWorker()).toBeNull();
  });
});
