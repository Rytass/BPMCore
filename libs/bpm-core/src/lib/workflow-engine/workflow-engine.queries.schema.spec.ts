import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { GraphQLObjectType, GraphQLSchema } from 'graphql';
import { WorkflowEngineQueries } from './workflow-engine.queries';

describe('WorkflowEngineQueries schema', () => {
  let schema: GraphQLSchema;

  beforeAll(async (): Promise<void> => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
      logger: false,
    });

    try {
      schema = await app
        .get(GraphQLSchemaFactory)
        .create([WorkflowEngineQueries]);
    } finally {
      await app.close();
    }
  });

  // The add-signer dialog's client sends exactly these arguments; a renamed or
  // re-typed one breaks it without any server-side test noticing.
  it('declares adhocTargetCandidates with its arguments and answer type', (): void => {
    const field = schema.getQueryType()?.getFields()['adhocTargetCandidates'];

    expect(
      field?.args.map((arg) => `${arg.name}: ${String(arg.type)}`),
    ).toEqual([
      'taskId: ID!',
      'orgUnitId: ID',
      'positionId: ID',
      'includeDescendants: Boolean',
    ]);
    expect(String(field?.type)).toBe('AdhocTargetCandidateList!');
  });

  it('declares adhocTargetPositionOptions with its arguments and answer type', (): void => {
    const field =
      schema.getQueryType()?.getFields()['adhocTargetPositionOptions'];

    expect(
      field?.args.map((arg) => `${arg.name}: ${String(arg.type)}`),
    ).toEqual(['taskId: ID!', 'searchText: String', 'limit: Int']);
    expect(String(field?.type)).toBe('[AdhocTargetPositionOption!]!');
  });

  it('gives a position option exactly id, code and name', (): void => {
    const option = schema.getType('AdhocTargetPositionOption');

    expect(option).toBeInstanceOf(GraphQLObjectType);
    // No level and no metadata: the dialog only needs these three.
    expect(
      Object.values((option as GraphQLObjectType).getFields()).map(
        (field) => `${field.name}: ${String(field.type)}`,
      ),
    ).toEqual(['id: ID!', 'code: String!', 'name: String!']);
  });

  it('gives the list and each candidate exactly their documented fields', (): void => {
    const list = schema.getType('AdhocTargetCandidateList');
    const candidate = schema.getType('AdhocTargetCandidate');

    expect(list).toBeInstanceOf(GraphQLObjectType);
    expect(candidate).toBeInstanceOf(GraphQLObjectType);
    expect(
      Object.values((list as GraphQLObjectType).getFields()).map(
        (field) => `${field.name}: ${String(field.type)}`,
      ),
    ).toEqual([
      'members: [AdhocTargetCandidate!]!',
      'truncated: Boolean!',
      'limit: Int!',
    ]);
    // No email and no custom fields: the dialog only needs these four.
    expect(
      Object.values((candidate as GraphQLObjectType).getFields()).map(
        (field) => `${field.name}: ${String(field.type)}`,
      ),
    ).toEqual([
      'memberId: ID!',
      'name: String!',
      'orgUnitName: String!',
      'positionName: String',
    ]);
  });
});
