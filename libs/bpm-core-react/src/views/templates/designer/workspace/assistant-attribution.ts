/**
 * Attribution of template changes between the assistant and the user.
 *
 * The workspace content (form fields, flow nodes and edges, field access,
 * basic settings) is flattened into keyed objects. Two snapshots of the same
 * content tell which objects changed between them; a three-way merge of
 * `before` (turn start), `after` (the assistant's last change of the turn)
 * and `current` undoes only what the assistant changed and the user has not
 * touched since.
 */

export interface AttributionEntry {
  /** What equality is judged on. */
  readonly sig: string;
  /** What is put back when the object is restored. */
  readonly value: unknown;
}

export type AttributionSnapshot = Readonly<Record<string, AttributionEntry>>;

/** `null` removes the object, an entry puts it (back). */
export type AttributionPatch = Readonly<Record<string, AttributionEntry | null>>;

export const FORM_ORDER_KEY = 'form:order';
export const CASE_TITLE_KEY = 'form:caseTitle';
export const LAUNCH_MODE_KEY = 'basics:launchMode';
export const INITIATOR_POLICY_KEY = 'basics:initiatorPolicyCel';

export interface AttributionNode {
  readonly data: { readonly fieldAccess?: unknown; readonly label?: string };
  readonly id: string;
  readonly position?: unknown;
}

export interface AttributionEdge {
  readonly data?: { readonly label?: string };
  readonly id: string;
  readonly source: string;
  readonly target: string;
}

export interface AttributionField {
  readonly fieldKey: string;
  readonly label?: string;
}

export interface AttributionLayoutItem {
  readonly fieldKey: string;
  readonly width: string;
}

export interface AttributionParts<
  TNode extends AttributionNode = AttributionNode,
  TEdge extends AttributionEdge = AttributionEdge,
  TField extends AttributionField = AttributionField,
  TLayout extends AttributionLayoutItem = AttributionLayoutItem,
> {
  /** The fields the case title is made of; none when unset. */
  readonly caseTitleFieldKeys?: readonly string[];
  readonly edges: readonly TEdge[];
  readonly formFields: readonly TField[];
  readonly formLayout: readonly TLayout[];
  readonly initiatorPolicyCel: string | null;
  readonly launchMode: string;
  readonly nodes: readonly TNode[];
}

export interface AttributionMergeResult {
  readonly conflicts: readonly string[];
  readonly patch: AttributionPatch;
  readonly restored: readonly string[];
}

interface FieldEntryValue<TField, TLayout> {
  readonly definition: TField;
  readonly layout: TLayout | null;
}

/** JSON with sorted keys, so equal content gives an equal string. */
export function stableStringify(value: unknown): string {
  if (value === undefined) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (typeof value === 'object' && value !== null) {
    const record = value as Readonly<Record<string, unknown>>;

    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

function readNodeSignature(node: AttributionNode): string {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { position: _position, ...rest } = node as AttributionNode &
    Readonly<Record<string, unknown>>;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { fieldAccess: _fieldAccess, ...data } = node.data;

  return stableStringify({
    ...rest,
    data,
    dragging: undefined,
    selected: undefined,
  });
}

/** Flattens the workspace content into keyed objects. */
export function readAttributionSnapshot(
  parts: AttributionParts,
): AttributionSnapshot {
  const entries: [string, AttributionEntry][] = [];

  for (const node of parts.nodes) {
    entries.push([
      `node:${node.id}`,
      { sig: readNodeSignature(node), value: node },
    ]);
    entries.push([
      `access:${node.id}`,
      {
        sig: stableStringify(node.data.fieldAccess ?? null),
        value: node.data.fieldAccess ?? null,
      },
    ]);
  }

  for (const edge of parts.edges) {
    entries.push([
      `edge:${edge.id}`,
      { sig: stableStringify(edge), value: edge },
    ]);
  }

  for (const field of parts.formFields) {
    const layout =
      parts.formLayout.find((item) => item.fieldKey === field.fieldKey) ??
      null;
    const value: FieldEntryValue<AttributionField, AttributionLayoutItem> = {
      definition: field,
      layout,
    };

    entries.push([
      `field:${field.fieldKey}`,
      { sig: stableStringify(value), value },
    ]);
  }

  const order = parts.formFields.map((field) => field.fieldKey);

  entries.push([
    FORM_ORDER_KEY,
    { sig: stableStringify(order), value: order },
  ]);
  entries.push([
    CASE_TITLE_KEY,
    {
      sig: stableStringify(parts.caseTitleFieldKeys ?? []),
      value: parts.caseTitleFieldKeys ?? [],
    },
  ]);
  entries.push([
    LAUNCH_MODE_KEY,
    { sig: stableStringify(parts.launchMode), value: parts.launchMode },
  ]);
  entries.push([
    INITIATOR_POLICY_KEY,
    {
      sig: stableStringify(parts.initiatorPolicyCel),
      value: parts.initiatorPolicyCel,
    },
  ]);

  return Object.fromEntries(entries);
}

/** Keys whose object differs (or exists on one side only) between two snapshots. */
export function diffAttributionSnapshots(
  from: AttributionSnapshot,
  to: AttributionSnapshot,
): readonly string[] {
  const keys = new Set([...Object.keys(from), ...Object.keys(to)]);

  return [...keys].filter((key) => from[key]?.sig !== to[key]?.sig);
}

/** `base` with only the objects named by `keys` taken from `source`. */
export function overlayAttributionKeys(
  base: AttributionSnapshot,
  source: AttributionSnapshot,
  keys: readonly string[],
): AttributionSnapshot {
  const kept = Object.entries(base).filter(([key]) => !keys.includes(key));
  const taken = keys
    .filter((key) => source[key] !== undefined)
    .map((key): [string, AttributionEntry] => [key, source[key]]);

  return Object.fromEntries([...kept, ...taken]);
}

function readOrder(entry: AttributionEntry | undefined): readonly string[] {
  return Array.isArray(entry?.value) ? (entry.value as readonly string[]) : [];
}

/**
 * Judges one object. Returns what to do with it: nothing, restore, or a
 * conflict (the user changed it after the assistant did).
 */
function judgeObject(
  before: AttributionEntry | undefined,
  after: AttributionEntry | undefined,
  current: AttributionEntry | undefined,
): 'conflict' | 'none' | 'restore' {
  if (before?.sig === after?.sig) {
    return 'none';
  }

  // The user already put it back (or removed what the assistant added).
  if (current?.sig === before?.sig) {
    return 'none';
  }

  return current?.sig === after?.sig ? 'restore' : 'conflict';
}

/**
 * Three-way merge. Only objects the assistant changed between `before` and
 * `after` are touched, and only while `current` still equals `after`.
 */
export function mergeAttributedChanges(
  before: AttributionSnapshot,
  after: AttributionSnapshot,
  current: AttributionSnapshot,
): AttributionMergeResult {
  const patch: Record<string, AttributionEntry | null> = {};
  const conflicts: string[] = [];
  const restored: string[] = [];
  const keys = new Set([
    ...Object.keys(before),
    ...Object.keys(after),
    ...Object.keys(current),
  ]);

  for (const key of keys) {
    if (key === FORM_ORDER_KEY) {
      continue;
    }

    const verdict = judgeObject(before[key], after[key], current[key]);

    if (verdict === 'conflict') {
      conflicts.push(key);
    } else if (verdict === 'restore') {
      patch[key] = before[key] ?? null;
      restored.push(key);
    }
  }

  // Order is judged on the fields all three sides still have, so a field
  // the assistant added or the user removed does not decide it.
  const common = readOrder(before[FORM_ORDER_KEY]).filter(
    (fieldKey) =>
      readOrder(after[FORM_ORDER_KEY]).includes(fieldKey) &&
      readOrder(current[FORM_ORDER_KEY]).includes(fieldKey),
  );
  const restrict = (entry: AttributionEntry | undefined): string =>
    stableStringify(readOrder(entry).filter((key) => common.includes(key)));
  const orderVerdict = (():
    | 'conflict'
    | 'none'
    | 'restore' => {
    const beforeSig = restrict(before[FORM_ORDER_KEY]);
    const afterSig = restrict(after[FORM_ORDER_KEY]);
    const currentSig = restrict(current[FORM_ORDER_KEY]);

    if (beforeSig === afterSig || currentSig === beforeSig) {
      return 'none';
    }

    return currentSig === afterSig ? 'restore' : 'conflict';
  })();

  if (orderVerdict === 'conflict') {
    conflicts.push(FORM_ORDER_KEY);
  } else if (orderVerdict === 'restore') {
    const order = readOrder(before[FORM_ORDER_KEY]).filter((key) =>
      common.includes(key),
    );

    patch[FORM_ORDER_KEY] = { sig: stableStringify(order), value: order };
    restored.push(FORM_ORDER_KEY);
  }

  return guardDanglingEdges(current, { conflicts, patch, restored });
}

function readEndpoints(
  entry: AttributionEntry | null | undefined,
): readonly string[] {
  const value = entry?.value as
    | { readonly source?: string; readonly target?: string }
    | null
    | undefined;

  return value?.source !== undefined && value.target !== undefined
    ? [value.source, value.target]
    : [];
}

/**
 * A node is not removed while an edge the user drew still points at it, and
 * an edge is not put back onto a node that is gone: both become conflicts.
 */
function guardDanglingEdges(
  current: AttributionSnapshot,
  result: AttributionMergeResult,
): AttributionMergeResult {
  const patch: Record<string, AttributionEntry | null> = { ...result.patch };
  const conflicts = [...result.conflicts];
  const restored = [...result.restored];
  const block = (key: string): void => {
    delete patch[key];
    conflicts.push(key);
    restored.splice(restored.indexOf(key), 1);
  };
  const edgeKeys = (): readonly string[] =>
    [
      ...new Set([
        ...Object.keys(current).filter((key) => key.startsWith('edge:')),
        ...Object.keys(patch).filter((key) => key.startsWith('edge:')),
      ]),
    ].filter((key) => (key in patch ? patch[key] !== null : true));
  const readEdge = (key: string): AttributionEntry | null =>
    key in patch ? patch[key] : (current[key] ?? null);

  for (const key of Object.keys(patch)) {
    if (!key.startsWith('node:') || patch[key] !== null) {
      continue;
    }

    const nodeId = key.slice('node:'.length);
    const pointedAt = edgeKeys().some((edgeKey) =>
      readEndpoints(readEdge(edgeKey)).includes(nodeId),
    );

    if (pointedAt) {
      block(key);

      if (`access:${nodeId}` in patch) {
        block(`access:${nodeId}`);
      }
    }
  }

  const hasNode = (nodeId: string): boolean =>
    `node:${nodeId}` in patch
      ? patch[`node:${nodeId}`] !== null
      : `node:${nodeId}` in current;

  for (const key of Object.keys(patch)) {
    if (
      key.startsWith('edge:') &&
      patch[key] !== null &&
      !readEndpoints(patch[key]).every(hasNode)
    ) {
      block(key);
    }
  }

  return { conflicts, patch, restored };
}

/** Human labels for keys, read from whichever snapshot knows the object. */
export function describeAttributionKeys(
  keys: readonly string[],
  snapshots: readonly AttributionSnapshot[],
): readonly string[] {
  const find = (key: string): unknown =>
    snapshots.map((snapshot) => snapshot[key]).find((entry) => entry)?.value;
  const nodeName = (nodeId: string): string => {
    const node = find(`node:${nodeId}`) as AttributionNode | undefined;

    return node?.data.label || nodeId;
  };
  const labels = keys.map((key): string => {
    const [kind, ...rest] = key.split(':');
    const id = rest.join(':');

    switch (kind) {
      case 'node':
        return `關卡「${nodeName(id)}」`;
      case 'access':
        return `關卡「${nodeName(id)}」的欄位權限`;
      case 'edge': {
        const edge = find(key) as AttributionEdge | undefined;

        return edge
          ? `「${nodeName(edge.source)}」到「${nodeName(edge.target)}」的連線`
          : '連線';
      }
      case 'field': {
        const field = find(key) as
          | FieldEntryValue<AttributionField, AttributionLayoutItem>
          | undefined;

        return `欄位「${field?.definition.label || id}」`;
      }
      default:
        if (key === FORM_ORDER_KEY) {
          return '表單欄位的順序';
        }

        if (key === CASE_TITLE_KEY) {
          return '案件主旨';
        }

        if (key === LAUNCH_MODE_KEY) {
          return '發起方式';
        }

        if (key === INITIATOR_POLICY_KEY) {
          return '誰可以發起';
        }

        return key;
    }
  });

  return [...new Set(labels)];
}

/** The content after a patch: objects put back, removed or reordered. */
export function applyAttributionPatch<
  TNode extends AttributionNode,
  TEdge extends AttributionEdge,
  TField extends AttributionField,
  TLayout extends AttributionLayoutItem,
>(
  parts: AttributionParts<TNode, TEdge, TField, TLayout>,
  patch: AttributionPatch,
): AttributionParts<TNode, TEdge, TField, TLayout> {
  const patchedKeys = Object.keys(patch);
  const idsOf = (prefix: string): readonly string[] =>
    patchedKeys
      .filter((key) => key.startsWith(prefix))
      .map((key) => key.slice(prefix.length));

  // Nodes: a node still there keeps where it is on the canvas.
  const removedNodes = new Set(
    idsOf('node:').filter((id) => patch[`node:${id}`] === null),
  );
  const keptNodes = parts.nodes
    .filter((node) => !removedNodes.has(node.id))
    .map((node): TNode => {
      const entry = patch[`node:${node.id}`];

      if (!entry) {
        return node;
      }

      const restoredNode = entry.value as TNode;

      return {
        ...restoredNode,
        data: { ...restoredNode.data, fieldAccess: node.data.fieldAccess },
        position: node.position,
      };
    });
  const addedNodes = idsOf('node:')
    .filter(
      (id) =>
        patch[`node:${id}`] !== null &&
        !parts.nodes.some((node) => node.id === id),
    )
    .map((id) => (patch[`node:${id}`] as AttributionEntry).value as TNode);
  const nodes = [...keptNodes, ...addedNodes].map((node): TNode => {
    const entry = patch[`access:${node.id}`];

    if (entry === undefined) {
      return node;
    }

    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { fieldAccess: _dropped, ...data } = node.data;

    return {
      ...node,
      data: entry === null || entry.value === null
        ? data
        : { ...data, fieldAccess: entry.value },
    };
  });

  // Edges.
  const removedEdges = new Set(
    idsOf('edge:').filter((id) => patch[`edge:${id}`] === null),
  );
  const edges = [
    ...parts.edges
      .filter((edge) => !removedEdges.has(edge.id))
      .map((edge): TEdge => {
        const entry = patch[`edge:${edge.id}`];

        return entry ? (entry.value as TEdge) : edge;
      }),
    ...idsOf('edge:')
      .filter(
        (id) =>
          patch[`edge:${id}`] !== null &&
          !parts.edges.some((edge) => edge.id === id),
      )
      .map((id) => (patch[`edge:${id}`] as AttributionEntry).value as TEdge),
  ];

  // Form fields, then their order, then the layout that follows them.
  const removedFields = new Set(
    idsOf('field:').filter((id) => patch[`field:${id}`] === null),
  );
  const readFieldValue = (
    id: string,
  ): FieldEntryValue<TField, TLayout> | null => {
    const entry = patch[`field:${id}`];

    return entry ? (entry.value as FieldEntryValue<TField, TLayout>) : null;
  };
  const keptFields = parts.formFields
    .filter((field) => !removedFields.has(field.fieldKey))
    .map((field): TField => readFieldValue(field.fieldKey)?.definition ?? field);
  const addedFields = idsOf('field:')
    .filter(
      (id) =>
        patch[`field:${id}`] !== null &&
        !parts.formFields.some((field) => field.fieldKey === id),
    )
    .map((id) => (readFieldValue(id) as FieldEntryValue<TField, TLayout>).definition);
  const unordered = [...keptFields, ...addedFields];
  const orderEntry = patch[FORM_ORDER_KEY];
  const formFields = orderEntry
    ? reorderFields(unordered, orderEntry.value as readonly string[])
    : unordered;
  const formLayout = formFields.map((field): TLayout => {
    const patched = readFieldValue(field.fieldKey)?.layout;
    const existing = parts.formLayout.find(
      (item) => item.fieldKey === field.fieldKey,
    );

    return (patched ?? existing ?? { fieldKey: field.fieldKey, width: 'FULL' }) as TLayout;
  });

  return {
    caseTitleFieldKeys:
      CASE_TITLE_KEY in patch
        ? readOrder(patch[CASE_TITLE_KEY] ?? undefined)
        : parts.caseTitleFieldKeys,
    edges,
    formFields,
    formLayout,
    initiatorPolicyCel:
      INITIATOR_POLICY_KEY in patch
        ? ((patch[INITIATOR_POLICY_KEY]?.value as string | null) ?? null)
        : parts.initiatorPolicyCel,
    launchMode:
      LAUNCH_MODE_KEY in patch
        ? ((patch[LAUNCH_MODE_KEY]?.value as string) ?? parts.launchMode)
        : parts.launchMode,
    nodes,
  };
}

/**
 * Puts the fields named in `order` back into the slots they occupy now, in
 * that order; every other field stays where it is.
 */
function reorderFields<TField extends AttributionField>(
  fields: readonly TField[],
  order: readonly string[],
): readonly TField[] {
  const members = new Set(order);
  const byKey = new Map(fields.map((field) => [field.fieldKey, field]));
  const queue = order
    .map((fieldKey) => byKey.get(fieldKey))
    .filter((field): field is TField => field !== undefined);
  let next = 0;

  return fields.map((field) =>
    members.has(field.fieldKey) && next < queue.length ? queue[next++] : field,
  );
}
