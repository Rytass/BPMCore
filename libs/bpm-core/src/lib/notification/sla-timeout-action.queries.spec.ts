import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { resolveBPMNotificationOptions } from './notification-options';
import { SlaTimeoutActionQueries } from './sla-timeout-action.queries';

describe('SlaTimeoutActionQueries', () => {
  it('answers only REMIND on a host that turned nothing on', (): void => {
    expect(new SlaTimeoutActionQueries().enabledSlaTimeoutActions()).toEqual([
      'REMIND',
    ]);
  });

  it.each([
    ['notificationSlaTimeoutAutoApproveEnabled', 'AUTO_APPROVE'],
    ['notificationSlaTimeoutEscalateEnabled', 'ESCALATE'],
    ['notificationSlaTimeoutTerminateInstanceEnabled', 'TERMINATE_INSTANCE'],
  ])('adds the action %s turns on', (option, action): void => {
    const queries = new SlaTimeoutActionQueries(
      resolveBPMNotificationOptions({ [option]: true }),
    );

    expect(queries.enabledSlaTimeoutActions()).toEqual(['REMIND', action]);
  });

  it('keeps REMIND when its hook is off, as the overdue notice still goes out', (): void => {
    const queries = new SlaTimeoutActionQueries(
      resolveBPMNotificationOptions({
        notificationSlaTimeoutRemindEnabled: false,
      }),
    );

    expect(queries.enabledSlaTimeoutActions()).toEqual(['REMIND']);
  });

  it('puts the query and its enum in the GraphQL schema', async (): Promise<void> => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
      logger: false,
    });

    try {
      const schema = await app
        .get(GraphQLSchemaFactory)
        .create([SlaTimeoutActionQueries]);

      expect(
        String(
          schema.getQueryType()?.getFields()['enabledSlaTimeoutActions']?.type,
        ),
      ).toBe('[BPMSlaTimeoutAction!]!');
    } finally {
      await app.close();
    }
  });
});
