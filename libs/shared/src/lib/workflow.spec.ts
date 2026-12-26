import {
  type ApproverResolver,
  type ApproverResolverFallback,
  formatOrgManagerChainPlaceholder,
  isFallbackCapableApproverResolverType,
  isNotifyRecipientResolverType,
  isOrgManagerChainContinuation,
  isOrgManagerChainSkippingWhenStartReached,
  isOrgManagerChainStartedFromInitiator,
  parseOrgManagerChainPlaceholder,
  readOrgManagerChainStartPositionLevel,
  readUnsupportedApproverFallbackType,
  readUnsupportedApproverResolverType,
  readUnsupportedOrgManagerChainStartType,
} from './workflow';

describe('readUnsupportedApproverFallbackType', () => {
  it('returns null for every fallback type this build knows', () => {
    const known: readonly ApproverResolverFallback[] = [
      { type: 'NONE' },
      { memberId: 'm-1', type: 'DIRECT' },
      { positionId: 'p-1', type: 'POSITION' },
    ];

    expect(known.map(readUnsupportedApproverFallbackType)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('returns the type name for a fallback saved by a newer version', () => {
    expect(readUnsupportedApproverFallbackType({ type: 'FUTURE_KIND' })).toBe(
      'FUTURE_KIND',
    );
  });

  it('does not treat inherited object keys as known types', () => {
    expect(readUnsupportedApproverFallbackType({ type: 'toString' })).toBe(
      'toString',
    );
  });
});

const KNOWN_RESOLVERS: readonly ApproverResolver[] = [
  { memberIds: ['m-1'], type: 'DIRECT' },
  { positionId: 'p-1', type: 'POSITION' },
  { orgUnitId: 'o-1', type: 'ORG_UNIT_MEMBER' },
  { orgUnitId: 'o-1', positionId: 'p-1', type: 'ORG_UNIT_POSITION' },
  { baseFromInitiator: true, levelsUp: 1, type: 'ORG_MANAGER' },
  { orgUnitId: 'o-1', type: 'ORG_UNIT_MANAGER' },
  { minPositionLevel: 2, type: 'ORG_MANAGER_CHAIN' },
  { formPath: 'a', type: 'DYNAMIC_FORM' },
  { expression: 'x', type: 'EXPRESSION' },
  { type: 'INITIATOR' },
  { formPath: 'a', levelsUp: 1, type: 'FORM_MEMBER_MANAGER' },
  { formPath: 'a', type: 'FORM_ORG_UNIT_MANAGER' },
  { nodeIds: ['n-1'], type: 'NODE_ACTOR' },
  { levelsUp: 1, nodeIds: ['n-1'], type: 'NODE_ACTOR_MANAGER' },
];

describe('readUnsupportedApproverResolverType', () => {
  it('returns null for every resolver type this build knows', () => {
    expect(KNOWN_RESOLVERS.map(readUnsupportedApproverResolverType)).toEqual(
      KNOWN_RESOLVERS.map(() => null),
    );
  });

  it('returns the type name for a resolver saved by a newer version', () => {
    expect(readUnsupportedApproverResolverType({ type: 'FUTURE_TYPE' })).toBe(
      'FUTURE_TYPE',
    );
  });

  it('does not treat inherited object keys as known types', () => {
    expect(readUnsupportedApproverResolverType({ type: 'toString' })).toBe(
      'toString',
    );
  });
});

describe('isNotifyRecipientResolverType', () => {
  it.each([
    'DIRECT',
    'DYNAMIC_FORM',
    'EXPRESSION',
    'ORG_MANAGER',
    'ORG_MANAGER_CHAIN',
    'ORG_UNIT_MANAGER',
    'ORG_UNIT_MEMBER',
    'ORG_UNIT_POSITION',
    'POSITION',
  ])('accepts the original type %s', (type) => {
    expect(isNotifyRecipientResolverType(type)).toBe(true);
  });

  it.each([
    'FORM_MEMBER_MANAGER',
    'FORM_ORG_UNIT_MANAGER',
    'INITIATOR',
    'NODE_ACTOR',
    'NODE_ACTOR_MANAGER',
  ])('accepts %s, a source it shares with an approval node', (type) => {
    expect(isNotifyRecipientResolverType(type)).toBe(true);
  });

  it.each(['FUTURE_TYPE', 'toString', 'hasOwnProperty', ''])(
    'still refuses a type this build does not know (%j)',
    (type) => {
      expect(isNotifyRecipientResolverType(type)).toBe(false);
    },
  );
});

describe('isFallbackCapableApproverResolverType', () => {
  it('accepts the six manager-style types', () => {
    const capable = [
      'ORG_MANAGER',
      'ORG_UNIT_MANAGER',
      'ORG_MANAGER_CHAIN',
      'FORM_MEMBER_MANAGER',
      'FORM_ORG_UNIT_MANAGER',
      'NODE_ACTOR_MANAGER',
    ];

    expect(capable.map(isFallbackCapableApproverResolverType)).toEqual(
      capable.map(() => true),
    );
  });

  it('refuses types that have no manager to miss', () => {
    expect(isFallbackCapableApproverResolverType('DIRECT')).toBe(false);
    expect(isFallbackCapableApproverResolverType('NODE_ACTOR')).toBe(false);
    expect(isFallbackCapableApproverResolverType('FUTURE_TYPE')).toBe(false);
  });
});

describe('readUnsupportedOrgManagerChainStartType', () => {
  it('returns null for every start type this build knows', () => {
    expect(
      [
        { type: 'INITIATOR' },
        { formPath: 'a', type: 'FORM_MEMBER' },
        { nodeIds: ['n-1'], type: 'NODE_ACTOR' },
      ].map(readUnsupportedOrgManagerChainStartType),
    ).toEqual([null, null, null]);
  });

  it('returns the type name for a start saved by a newer version', () => {
    expect(
      readUnsupportedOrgManagerChainStartType({ type: 'FUTURE_START' }),
    ).toBe('FUTURE_START');
  });

  it('does not treat inherited object keys as known types', () => {
    expect(readUnsupportedOrgManagerChainStartType({ type: 'toString' })).toBe(
      'toString',
    );
  });

  it.each([
    ['no type', {}],
    ['an undefined type', { type: undefined }],
    ['a type that is not a string', { type: 5 }],
    ['an empty type', { type: '' }],
  ])('names a start with %s in words, never as undefined', (_label, start) => {
    expect(
      readUnsupportedOrgManagerChainStartType(
        start as unknown as { readonly type: string },
      ),
    ).toBe('（缺少型別）');
  });
});

describe('manager chain start readers', () => {
  it('reads an absent, null or INITIATOR start as the initiator', () => {
    expect(isOrgManagerChainStartedFromInitiator({})).toBe(true);
    expect(
      isOrgManagerChainStartedFromInitiator({
        startFrom: null as unknown as undefined,
      }),
    ).toBe(true);
    expect(
      isOrgManagerChainStartedFromInitiator({
        startFrom: { type: 'INITIATOR' },
      }),
    ).toBe(true);
  });

  it('does not read a form or stage start as the initiator', () => {
    expect(
      isOrgManagerChainStartedFromInitiator({
        startFrom: { formPath: 'a', type: 'FORM_MEMBER' },
      }),
    ).toBe(false);
    expect(
      isOrgManagerChainStartedFromInitiator({
        startFrom: { nodeIds: ['n-1'], type: 'NODE_ACTOR' },
      }),
    ).toBe(false);
  });

  it('reads the start level, and nothing for an absent or non-numeric one', () => {
    expect(
      readOrgManagerChainStartPositionLevel({ startPositionLevel: 10 }),
    ).toBe(10);
    expect(readOrgManagerChainStartPositionLevel({})).toBeNull();
    expect(
      readOrgManagerChainStartPositionLevel({
        startPositionLevel: null as unknown as undefined,
      }),
    ).toBeNull();
    expect(
      readOrgManagerChainStartPositionLevel({
        startPositionLevel: '10' as unknown as number,
      }),
    ).toBeNull();
  });
});

describe('manager chain dry-run placeholder', () => {
  it('keeps today\'s text when neither setting is used', () => {
    expect(formatOrgManagerChainPlaceholder({ minPositionLevel: 3 })).toBe(
      'orgManagerChain:3',
    );
    expect(
      formatOrgManagerChainPlaceholder({
        minPositionLevel: 3,
        startFrom: { type: 'INITIATOR' },
      }),
    ).toBe('orgManagerChain:3');
  });

  it.each<
    readonly [
      string,
      Parameters<typeof formatOrgManagerChainPlaceholder>[0],
      string,
    ]
  >([
    [
      'a start level only',
      { minPositionLevel: 30, startPositionLevel: 20 },
      'orgManagerChain:30:20',
    ],
    [
      'a form start',
      {
        minPositionLevel: 30,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      },
      'orgManagerChain:30::formMember:picked',
    ],
    [
      'a stage start with a start level',
      {
        minPositionLevel: 30,
        startFrom: { nodeIds: ['a', 'b'], type: 'NODE_ACTOR' },
        startPositionLevel: 20,
      },
      'orgManagerChain:30:20:nodeActor:a,b',
    ],
    [
      // A draft the publish lint refuses, but the dry run still shows it.
      'a fractional start level',
      { minPositionLevel: 30, startPositionLevel: 1.5 },
      'orgManagerChain:30:1.5',
    ],
    [
      'an INITIATOR start with a start level',
      {
        minPositionLevel: 30,
        startFrom: { type: 'INITIATOR' },
        startPositionLevel: 20,
      },
      'orgManagerChain:30:20',
    ],
  ])('writes %s', (_label, resolver, placeholder) => {
    expect(formatOrgManagerChainPlaceholder(resolver)).toBe(placeholder);
  });

  it.each([
    [
      'orgManagerChain:3',
      { minPositionLevel: 3, startFrom: null, startPositionLevel: null },
    ],
    [
      'orgManagerChain:30:20',
      { minPositionLevel: 30, startFrom: null, startPositionLevel: 20 },
    ],
    [
      'orgManagerChain:30::formMember:picked',
      {
        minPositionLevel: 30,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        startPositionLevel: null,
      },
    ],
    [
      'orgManagerChain:30:20:nodeActor:a,b',
      {
        minPositionLevel: 30,
        startFrom: { nodeIds: ['a', 'b'], type: 'NODE_ACTOR' },
        startPositionLevel: 20,
      },
    ],
    [
      // A form path may hold a colon: the key is everything after the kind.
      'orgManagerChain:30:20:formMember:a:b',
      {
        minPositionLevel: 30,
        startFrom: { formPath: 'a:b', type: 'FORM_MEMBER' },
        startPositionLevel: 20,
      },
    ],
    [
      // Written by a draft with a fractional level: it reads back as written.
      'orgManagerChain:30:1.5',
      { minPositionLevel: 30, startFrom: null, startPositionLevel: 1.5 },
    ],
  ])('reads %s back', (placeholder, parts) => {
    expect(parseOrgManagerChainPlaceholder(placeholder)).toEqual(parts);
  });

  it.each([
    'orgManagerChain',
    'orgManagerChain:x',
    'orgManagerChain:3:',
    'orgManagerChain:3:x',
    'orgManagerChain:3:2:formMember',
    'orgManagerChain:3:2:unknown:key',
    'orgManagerChain:3:2:formMember:',
    'orgManagerChain:3:formMember:key',
    'position:p-1',
  ])('reads %s as not a chain placeholder', (placeholder) => {
    expect(parseOrgManagerChainPlaceholder(placeholder)).toBeNull();
  });
});

describe('manager chain continuation and skip flag', () => {
  it('knows the CHAIN_CONTINUATION start type', () => {
    expect(
      readUnsupportedOrgManagerChainStartType({ type: 'CHAIN_CONTINUATION' }),
    ).toBeNull();
  });

  it('reads a CHAIN_CONTINUATION start as a continuation, and nothing else', () => {
    expect(
      isOrgManagerChainContinuation({
        startFrom: { nodeId: 's', type: 'CHAIN_CONTINUATION' },
      }),
    ).toBe(true);
    expect(isOrgManagerChainContinuation({})).toBe(false);
    expect(
      isOrgManagerChainContinuation({
        startFrom: null as unknown as undefined,
      }),
    ).toBe(false);
    expect(
      isOrgManagerChainContinuation({ startFrom: { type: 'INITIATOR' } }),
    ).toBe(false);
    expect(
      isOrgManagerChainContinuation({
        startFrom: { formPath: 'a', type: 'FORM_MEMBER' },
      }),
    ).toBe(false);
  });

  it('does not read a continuation as a start at the initiator', () => {
    expect(
      isOrgManagerChainStartedFromInitiator({
        startFrom: { nodeId: 's', type: 'CHAIN_CONTINUATION' },
      }),
    ).toBe(false);
  });

  it('reads the skip flag only when it is exactly true', () => {
    expect(
      isOrgManagerChainSkippingWhenStartReached({ skipWhenStartReached: true }),
    ).toBe(true);
    expect(isOrgManagerChainSkippingWhenStartReached({})).toBe(false);
    expect(
      isOrgManagerChainSkippingWhenStartReached({
        skipWhenStartReached: false,
      }),
    ).toBe(false);
    expect(
      isOrgManagerChainSkippingWhenStartReached({
        skipWhenStartReached: null,
      }),
    ).toBe(false);
    expect(
      isOrgManagerChainSkippingWhenStartReached({
        skipWhenStartReached: 'true' as unknown as boolean,
      }),
    ).toBe(false);
  });
});

describe('manager chain dry-run placeholder: continuation and skip flag', () => {
  it.each<
    readonly [
      string,
      Parameters<typeof formatOrgManagerChainPlaceholder>[0],
      string,
    ]
  >([
    [
      'a continuation',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
      },
      'orgManagerChain:40::continue:unit',
    ],
    [
      'a continuation with a start level',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: 35,
      },
      'orgManagerChain:40:35:continue:unit',
    ],
    [
      'the skip flag alone',
      { minPositionLevel: 30, skipWhenStartReached: true },
      'orgManagerChainSkipReached:30',
    ],
    [
      'the skip flag with a start level',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startPositionLevel: 20,
      },
      'orgManagerChainSkipReached:30:20',
    ],
    [
      'the skip flag with a form start',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
      },
      'orgManagerChainSkipReached:30::formMember:picked',
    ],
    [
      // The publish lint refuses the pair, but a draft still gets a preview.
      'the skip flag together with a continuation',
      {
        minPositionLevel: 40,
        skipWhenStartReached: true,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
      },
      'orgManagerChainSkipReached:40::continue:unit',
    ],
  ])('writes %s', (_label, resolver, placeholder) => {
    expect(formatOrgManagerChainPlaceholder(resolver)).toBe(placeholder);
  });

  it.each([false, null])(
    "writes today's text for a skip flag of %p",
    (skipWhenStartReached) => {
      expect(
        formatOrgManagerChainPlaceholder({
          minPositionLevel: 30,
          skipWhenStartReached,
          startPositionLevel: 20,
        }),
      ).toBe('orgManagerChain:30:20');
      expect(
        formatOrgManagerChainPlaceholder({
          minPositionLevel: 30,
          skipWhenStartReached,
        }),
      ).toBe('orgManagerChain:30');
    },
  );

  it.each([
    [
      'orgManagerChain:40::continue:unit',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: null,
      },
    ],
    [
      'orgManagerChain:40:35:continue:unit',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: 35,
      },
    ],
    [
      // A node id may hold a colon: the key is everything after the kind.
      'orgManagerChain:40::continue:a:b',
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'a:b', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: null,
      },
    ],
    [
      'orgManagerChainSkipReached:30:20',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: null,
        startPositionLevel: 20,
      },
    ],
    [
      'orgManagerChainSkipReached:30::nodeActor:a,b',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { nodeIds: ['a', 'b'], type: 'NODE_ACTOR' },
        startPositionLevel: null,
      },
    ],
    [
      'orgManagerChainSkipReached:30::continue:unit',
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: null,
      },
    ],
  ])('reads %s back', (placeholder, parts) => {
    expect(parseOrgManagerChainPlaceholder(placeholder)).toEqual(parts);
  });

  it('round-trips what it writes', () => {
    const resolvers: readonly Parameters<
      typeof formatOrgManagerChainPlaceholder
    >[0][] = [
      {
        minPositionLevel: 40,
        startFrom: { nodeId: 'unit', type: 'CHAIN_CONTINUATION' },
        startPositionLevel: 35,
      },
      {
        minPositionLevel: 30,
        skipWhenStartReached: true,
        startFrom: { formPath: 'picked', type: 'FORM_MEMBER' },
        startPositionLevel: 20,
      },
      { minPositionLevel: 30, skipWhenStartReached: true },
    ];

    resolvers.forEach((resolver) => {
      const parsed = parseOrgManagerChainPlaceholder(
        formatOrgManagerChainPlaceholder(resolver),
      );

      expect(parsed).toEqual({
        minPositionLevel: resolver.minPositionLevel,
        ...(resolver.skipWhenStartReached === true
          ? { skipWhenStartReached: true }
          : {}),
        startFrom: resolver.startFrom ?? null,
        startPositionLevel: resolver.startPositionLevel ?? null,
      });
    });
  });

  it('leaves the skip key off every placeholder of the old kind', () => {
    [
      'orgManagerChain:3',
      'orgManagerChain:30:20',
      'orgManagerChain:30::formMember:picked',
      'orgManagerChain:40::continue:unit',
    ].forEach((placeholder) => {
      expect(parseOrgManagerChainPlaceholder(placeholder)).not.toHaveProperty(
        'skipWhenStartReached',
      );
    });
  });

  it.each([
    'orgManagerChain:40::continue',
    'orgManagerChain:40::continue:',
    'orgManagerChain:40:continue:unit',
    'orgManagerChainSkipReached',
    'orgManagerChainSkipReached:x',
    'orgManagerChainSkipReached:30:',
    'orgManagerChainSkipReached:30::unknown:key',
    'orgManagerChainSkip:30',
  ])('reads %s as not a chain placeholder', (placeholder) => {
    expect(parseOrgManagerChainPlaceholder(placeholder)).toBeNull();
  });
});
