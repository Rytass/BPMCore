import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { GraphQLObjectType, GraphQLSchema } from 'graphql';
import { InboxTaskPageQueries } from './inbox-task-page.queries';

describe('InboxTaskPageQueries schema', () => {
  let schema: GraphQLSchema;

  beforeAll(async (): Promise<void> => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
      logger: false,
    });

    try {
      schema = await app
        .get(GraphQLSchemaFactory)
        .create([InboxTaskPageQueries]);
    } finally {
      await app.close();
    }
  });

  const fieldsOf = (name: string): readonly string[] =>
    Object.values((schema.getType(name) as GraphQLObjectType).getFields()).map(
      (field) => `${field.name}: ${String(field.type)}`,
    );

  // There is no assignee argument: the list is always the signed-in member's.
  it('declares inboxTaskPage with exactly these arguments', (): void => {
    const field = schema.getQueryType()?.getFields()['inboxTaskPage'];

    expect(
      field?.args.map((arg) => `${arg.name}: ${String(arg.type)}`),
    ).toEqual([
      'page: Int',
      'pageSize: Int',
      'sort: BPMInboxTaskSortInput',
      'filters: [BPMInboxTaskFilterInput!]',
    ]);
    expect(String(field?.type)).toBe('BPMInboxTaskPage!');
  });

  it('declares the answer types', (): void => {
    expect(fieldsOf('BPMInboxTaskPage')).toEqual([
      'items: [BPMInboxTaskPageItem!]!',
      'totalCount: Int!',
      'openCount: Int!',
      'hostColumnsUnavailable: Boolean!',
      'initiatorNamesUnavailable: Boolean!',
    ]);
    expect(fieldsOf('BPMInboxTaskPageItem')).toEqual([
      'task: Task!',
      'caseTitle: String!',
      'templateName: String',
      'initiatorMemberId: String!',
      'initiatorName: String',
      'submittedAt: DateTime!',
      'arrivedAt: DateTime!',
      'hostColumns: [BPMInboxTaskHostColumnValue!]!',
    ]);
    expect(fieldsOf('BPMInboxTaskHostColumnValue')).toEqual([
      'key: String!',
      'value: String',
    ]);
  });
});
