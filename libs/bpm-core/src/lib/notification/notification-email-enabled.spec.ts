import { NestFactory } from '@nestjs/core';
import {
  GraphQLSchemaBuilderModule,
  GraphQLSchemaFactory,
} from '@nestjs/graphql';
import { resolveBPMNotificationOptions } from './notification-options';
import { NotificationQueries } from './notification.queries';
import { NotificationService } from './notification.service';

const SMTP = {
  notificationEmailFrom: 'bpm@example.com',
  notificationEmailSmtpHost: 'smtp.example.com',
  notificationEmailSmtpPassword: 'secret',
  notificationEmailSmtpPort: 587,
  notificationEmailSmtpUsername: 'bpm',
};

describe('notificationEmailEnabled', () => {
  // Only the options matter here, so the service is built without its
  // repositories.
  function answer(
    options: Parameters<typeof resolveBPMNotificationOptions>[0],
  ): boolean {
    const service = Object.assign(
      Object.create(NotificationService.prototype) as NotificationService,
      { notificationOptions: resolveBPMNotificationOptions(options) },
    );

    return new NotificationQueries(service).notificationEmailEnabled();
  }

  it('is off without SMTP settings', (): void => {
    expect(answer({})).toBe(false);
  });

  it('is on when `auto` finds complete SMTP settings', (): void => {
    expect(answer(SMTP)).toBe(true);
  });

  it('is off when the host turns email off', (): void => {
    expect(answer({ ...SMTP, notificationEmailEnabled: false })).toBe(false);
  });

  it('puts the query in the GraphQL schema', async (): Promise<void> => {
    const app = await NestFactory.create(GraphQLSchemaBuilderModule, {
      logger: false,
    });

    try {
      const schema = await app
        .get(GraphQLSchemaFactory)
        .create([NotificationQueries]);

      expect(
        String(
          schema.getQueryType()?.getFields()['notificationEmailEnabled']?.type,
        ),
      ).toBe('Boolean!');
    } finally {
      await app.close();
    }
  });
});
