import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { GraphQLObjectType, GraphQLSchema } from 'graphql';
import { listBPMResolverHandlers } from '../bpm-auth/bpm-resolver-metadata';
import { TemplateViewerGrantMutations } from './template-viewer-grant.mutations';
import { TemplateViewerGrantQueries } from './template-viewer-grant.queries';

describe('template viewer grant GraphQL', () => {
  let schema: GraphQLSchema;

  beforeAll(async (): Promise<void> => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
      logger: false,
    });

    try {
      schema = await app
        .get(GraphQLSchemaFactory)
        .create([TemplateViewerGrantQueries, TemplateViewerGrantMutations]);
    } finally {
      await app.close();
    }
  });

  const signature = (
    type: GraphQLObjectType | null | undefined,
    name: string,
  ): string => {
    const field = type?.getFields()[name];
    const args = field?.args.map((arg) => `${arg.name}: ${String(arg.type)}`);

    return `(${args?.join(', ')}): ${String(field?.type)}`;
  };

  it('declares the operations with their arguments and answer types', (): void => {
    const query = schema.getQueryType();
    const mutation = schema.getMutationType();

    expect(signature(query, 'approvalTemplateViewerGrants')).toBe(
      '(templateId: String!, includeRevoked: Boolean): [ApprovalTemplateViewerGrant!]!',
    );
    expect(signature(query, 'approvalTemplateViewerGrantsAllowed')).toBe(
      '(templateId: String!): Boolean!',
    );
    expect(signature(query, 'approvalTemplateViewerGrantMemberCount')).toBe(
      '(targets: [ApprovalTemplateViewerGrantTargetInput!]!): Int!',
    );
    expect(signature(mutation, 'addApprovalTemplateViewerGrant')).toBe(
      '(input: AddApprovalTemplateViewerGrantInput!): ApprovalTemplateViewerGrant!',
    );
    expect(signature(mutation, 'revokeApprovalTemplateViewerGrant')).toBe(
      '(id: String!): ApprovalTemplateViewerGrant!',
    );
  });

  it('keeps every operation administrator only', (): void => {
    const handlers = listBPMResolverHandlers().filter((handler) =>
      handler.resolverName.startsWith('TemplateViewerGrant'),
    );

    expect(handlers).toHaveLength(5);
    handlers.forEach((handler): void => {
      expect(handler.access).toBe('admin');
    });
  });
});
