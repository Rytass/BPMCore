import {
  applyAttributionPatch,
  describeAttributionKeys,
  diffAttributionSnapshots,
  FORM_ORDER_KEY,
  mergeAttributedChanges,
  overlayAttributionKeys,
  readAttributionSnapshot,
  type AttributionEdge,
  type AttributionField,
  type AttributionLayoutItem,
  type AttributionNode,
  type AttributionParts,
} from './assistant-attribution';

type Parts = AttributionParts<
  AttributionNode,
  AttributionEdge,
  AttributionField,
  AttributionLayoutItem
>;

function node(id: string, label = id, fieldAccess?: unknown): AttributionNode {
  return { data: { fieldAccess, label }, id, position: { x: 0, y: 0 } };
}

function edge(id: string, source: string, target: string): AttributionEdge {
  return { id, source, target };
}

function parts(overrides: Partial<Parts> = {}): Parts {
  return {
    edges: [edge('e1', 'a', 'b')],
    formFields: [
      { fieldKey: 'f1', label: 'F1' },
      { fieldKey: 'f2', label: 'F2' },
    ],
    formLayout: [
      { fieldKey: 'f1', width: 'FULL' },
      { fieldKey: 'f2', width: 'HALF' },
    ],
    initiatorPolicyCel: null,
    launchMode: 'DEFAULT',
    nodes: [node('a'), node('b')],
    ...overrides,
  };
}

function undo(before: Parts, after: Parts, current: Parts): {
  readonly conflicts: readonly string[];
  readonly result: Parts;
  readonly restored: readonly string[];
} {
  const merged = mergeAttributedChanges(
    readAttributionSnapshot(before),
    readAttributionSnapshot(after),
    readAttributionSnapshot(current),
  );

  return {
    conflicts: merged.conflicts,
    restored: merged.restored,
    result: applyAttributionPatch(current, merged.patch),
  };
}

describe('mergeAttributedChanges', () => {
  it('restores everything when the user changed nothing after the assistant', () => {
    const before = parts();
    const after = parts({
      edges: [edge('e1', 'a', 'b'), edge('e2', 'b', 'c')],
      formFields: [{ fieldKey: 'f1', label: 'Renamed' }],
      formLayout: [{ fieldKey: 'f1', width: 'FULL' }],
      launchMode: 'OTHER',
      nodes: [node('a', 'A2'), node('b'), node('c')],
    });
    const { conflicts, result } = undo(before, after, after);

    expect(conflicts).toEqual([]);
    expect(result).toEqual(before);
  });

  it('keeps what the user changed after the assistant and lists it', () => {
    const before = parts();
    const after = parts({ nodes: [node('a', 'AI name'), node('b')] });
    const current = parts({
      launchMode: 'USER',
      nodes: [node('a', 'User name'), node('b')],
    });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual(['node:a']);
    expect(result.nodes[0].data.label).toBe('User name');
    expect(result.launchMode).toBe('USER');
  });

  it('restores the rest when only some objects conflict', () => {
    const before = parts();
    const after = parts({
      formFields: [
        { fieldKey: 'f1', label: 'AI 1' },
        { fieldKey: 'f2', label: 'AI 2' },
      ],
    });
    const current = parts({
      formFields: [
        { fieldKey: 'f1', label: 'AI 1' },
        { fieldKey: 'f2', label: 'User 2' },
      ],
    });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual(['field:f2']);
    expect(result.formFields.map((field) => field.label)).toEqual([
      'F1',
      'User 2',
    ]);
  });

  it('leaves an assistant-added object alone when the user changed it', () => {
    const before = parts();
    const after = parts({ nodes: [node('a'), node('b'), node('c')] });
    const current = parts({
      nodes: [node('a'), node('b'), node('c', 'User edited c')],
    });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual(['node:c']);
    expect(result.nodes.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });

  it('removes an assistant-added object the user did not touch', () => {
    const before = parts();
    const after = parts({
      formFields: [...before.formFields, { fieldKey: 'f3', label: 'F3' }],
      formLayout: [...before.formLayout, { fieldKey: 'f3', width: 'FULL' }],
    });
    const { result } = undo(before, after, after);

    expect(result.formFields.map((field) => field.fieldKey)).toEqual([
      'f1',
      'f2',
    ]);
    expect(result.formLayout.map((item) => item.fieldKey)).toEqual(['f1', 'f2']);
  });

  it('puts back an object the assistant deleted', () => {
    const before = parts();
    const after = parts({
      formFields: [{ fieldKey: 'f1', label: 'F1' }],
      formLayout: [{ fieldKey: 'f1', width: 'FULL' }],
    });
    const { result } = undo(before, after, after);

    expect(result.formFields.map((field) => field.fieldKey)).toEqual([
      'f1',
      'f2',
    ]);
    expect(result.formLayout[1]).toEqual({ fieldKey: 'f2', width: 'HALF' });
  });

  it('does not touch objects the user added', () => {
    const before = parts();
    const after = parts({ launchMode: 'OTHER' });
    const current = parts({
      formFields: [...before.formFields, { fieldKey: 'mine', label: 'Mine' }],
      formLayout: [...before.formLayout, { fieldKey: 'mine', width: 'FULL' }],
      launchMode: 'OTHER',
      nodes: [node('a'), node('b'), node('mine')],
    });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual([]);
    expect(result.launchMode).toBe('DEFAULT');
    expect(result.formFields.map((field) => field.fieldKey)).toContain('mine');
    expect(result.nodes.map((entry) => entry.id)).toContain('mine');
  });

  it('does not bring back an object the user already deleted', () => {
    const before = parts();
    const after = parts({ nodes: [node('a', 'AI'), node('b')] });
    const current = parts({ edges: [], nodes: [node('b')] });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toContain('node:a');
    expect(result.nodes.map((entry) => entry.id)).toEqual(['b']);
  });

  it('keeps a node where the user moved it', () => {
    const before = parts();
    const after = parts({ nodes: [node('a', 'AI'), node('b')] });
    const moved = {
      ...after.nodes[0],
      position: { x: 99, y: 99 },
    };
    const current = parts({ nodes: [moved, node('b')] });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual([]);
    expect(result.nodes[0].data.label).toBe('a');
    expect(result.nodes[0].position).toEqual({ x: 99, y: 99 });
  });

  it('judges field access apart from the node itself', () => {
    const before = parts();
    const after = parts({ nodes: [node('a', 'a', ['AI']), node('b')] });
    const current = parts({ nodes: [node('a', 'User renamed', ['AI']), node('b')] });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toEqual([]);
    expect(result.nodes[0].data.fieldAccess).toBeUndefined();
    expect(result.nodes[0].data.label).toBe('User renamed');
  });

  it('keeps an assistant-added node while the user drew an edge to it', () => {
    const before = parts();
    const after = parts({ nodes: [node('a'), node('b'), node('c')] });
    const current = parts({
      edges: [edge('e1', 'a', 'b'), edge('mine', 'b', 'c')],
      nodes: [node('a'), node('b'), node('c')],
    });
    const { conflicts, result } = undo(before, after, current);

    expect(conflicts).toContain('node:c');
    expect(result.nodes.map((entry) => entry.id)).toContain('c');
  });

  it('restores field order when only the assistant moved fields', () => {
    const before = parts();
    const after = parts({
      formFields: [...before.formFields].reverse(),
    });
    const { result } = undo(before, after, after);

    expect(result.formFields.map((field) => field.fieldKey)).toEqual([
      'f1',
      'f2',
    ]);
  });

  it('reports an order conflict when the user reordered afterwards', () => {
    const f = (fieldKey: string): AttributionField => ({ fieldKey });
    const before = parts({ formFields: [f('1'), f('2'), f('3')] });
    const after = parts({ formFields: [f('2'), f('1'), f('3')] });
    const current = parts({ formFields: [f('3'), f('2'), f('1')] });
    const { conflicts } = undo(before, after, current);

    expect(conflicts).toContain(FORM_ORDER_KEY);
  });
});

describe('the case title', () => {
  const before = parts({ caseTitleFieldKeys: ['f1', 'f2'] });
  const after = parts({
    caseTitleFieldKeys: ['f1'],
    formFields: [{ fieldKey: 'f1', label: 'F1' }],
    formLayout: [{ fieldKey: 'f1', width: 'FULL' }],
  });

  it('comes back with the field the assistant deleted', () => {
    expect(undo(before, after, after).result.caseTitleFieldKeys).toEqual([
      'f1',
      'f2',
    ]);
  });

  it('stays as the user set it afterwards, and is named', () => {
    const { conflicts, result } = undo(before, after, {
      ...after,
      caseTitleFieldKeys: [],
    });

    expect(result.caseTitleFieldKeys).toEqual([]);
    expect(describeAttributionKeys(conflicts, [])).toEqual(['案件主旨']);
  });
});

describe('diffAttributionSnapshots and labels', () => {
  it('lists the objects that differ', () => {
    const base = readAttributionSnapshot(parts());
    const changed = readAttributionSnapshot(
      parts({ nodes: [node('a', 'Renamed'), node('b')] }),
    );

    expect(diffAttributionSnapshots(base, base)).toEqual([]);
    expect(diffAttributionSnapshots(base, changed)).toEqual(['node:a']);
  });

  it('names objects in plain words', () => {
    const snapshot = readAttributionSnapshot(parts({ nodes: [node('a', 'Boss'), node('b')] }));

    expect(
      describeAttributionKeys(['node:a', 'field:f1', 'edge:e1'], [snapshot]),
    ).toEqual(['關卡「Boss」', '欄位「F1」', '「Boss」到「b」的連線']);
  });
});

describe('overlayAttributionKeys', () => {
  it('takes only the named objects, so the user edits stay out', () => {
    const base = readAttributionSnapshot(parts());
    const source = readAttributionSnapshot(
      parts({
        launchMode: 'USER',
        nodes: [node('a', 'AI'), node('b'), node('c')],
      }),
    );
    const overlaid = overlayAttributionKeys(base, source, [
      'node:a',
      'node:c',
    ]);

    expect(diffAttributionSnapshots(base, overlaid)).toEqual([
      'node:a',
      'node:c',
    ]);
    expect(overlaid['basics:launchMode']).toEqual(base['basics:launchMode']);
  });

  it('drops an object the source no longer has', () => {
    const base = readAttributionSnapshot(parts());
    const source = readAttributionSnapshot(parts({ edges: [] }));

    expect(overlayAttributionKeys(base, source, ['edge:e1'])['edge:e1']).toBeUndefined();
  });
});
