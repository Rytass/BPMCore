import { createHash } from 'node:crypto';
import { PassThrough, Readable } from 'node:stream';
import { AttachmentUploadMeter } from './attachment-upload-meter';

function sha256(buffer: Buffer): string {
  return createHash('sha256').update(buffer).digest('hex');
}

async function collect(stream: Readable): Promise<Buffer> {
  const chunks: Buffer[] = [];

  for await (const chunk of stream) {
    chunks.push(chunk as Buffer);
  }

  return Buffer.concat(chunks);
}

describe('AttachmentUploadMeter', (): void => {
  it('passes the bytes through, counts them and hashes them', async (): Promise<void> => {
    const meter = new AttachmentUploadMeter(11, 100);
    const source = Readable.from([Buffer.from('hello '), Buffer.from('world')]);

    source.pipe(meter);

    const passed = await collect(meter);

    expect(passed.toString()).toBe('hello world');
    expect(meter.receivedBytes).toBe(11);
    expect(meter.overflow).toBeNull();
    expect(meter.digestHex()).toBe(sha256(Buffer.from('hello world')));
  });

  it('lets exactly the declared size through without an overflow', async (): Promise<void> => {
    const meter = new AttachmentUploadMeter(5, 5);
    const overflow = jest.fn();

    meter.on('overflow', overflow);
    Readable.from([Buffer.from('hello')]).pipe(meter);
    await collect(meter);

    expect(overflow).not.toHaveBeenCalled();
    expect(meter.receivedBytes).toBe(5);
  });

  it('reports an overflow of the declared size at the first chunk over it, drops that chunk and everything after, and still ends', async (): Promise<void> => {
    const meter = new AttachmentUploadMeter(5, 100);
    const overflow = jest.fn();

    meter.on('overflow', overflow);
    Readable.from([
      Buffer.from('abc'),
      Buffer.from('defg'),
      Buffer.from('hij'),
    ]).pipe(meter);

    const passed = await collect(meter);

    expect(overflow).toHaveBeenCalledTimes(1);
    expect(overflow).toHaveBeenCalledWith('declared');
    expect(meter.overflow).toBe('declared');
    expect(passed.toString()).toBe('abc');
  });

  it('reports the host limit, ahead of the declared size, when the declared size is over it', async (): Promise<void> => {
    // The service refuses such a declaration before reading; the meter is the
    // second line, so it is exercised here directly.
    const meter = new AttachmentUploadMeter(50, 10);
    const overflow = jest.fn();

    meter.on('overflow', overflow);
    Readable.from([Buffer.from('0123456'), Buffer.from('789abc')]).pipe(meter);

    const passed = await collect(meter);

    expect(overflow).toHaveBeenCalledTimes(1);
    expect(overflow).toHaveBeenCalledWith('max');
    expect(meter.overflow).toBe('max');
    expect(passed.toString()).toBe('0123456');
  });

  it('emits the overflow synchronously inside the write, before a following chunk can be written', (): void => {
    const meter = new AttachmentUploadMeter(2, 100);
    const seen: string[] = [];

    meter.on('overflow', (): void => {
      seen.push('overflow');
    });
    meter.write(Buffer.from('abc'), (): void => {
      seen.push('written');
    });

    expect(seen[0]).toBe('overflow');
  });

  it('can be ended normally after an overflow, and finishes', async (): Promise<void> => {
    const meter = new AttachmentUploadMeter(1, 100);
    const sink = new PassThrough();
    const finished = new Promise<void>((resolve): void => {
      sink.on('finish', resolve);
    });

    meter.pipe(sink);
    meter.write(Buffer.from('abc'));
    meter.end();
    sink.resume();

    await finished;

    expect(meter.overflow).toBe('declared');
  });
});
