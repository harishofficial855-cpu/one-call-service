import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEmailConfigured,
  isResendApiKeyRenameConfigured,
  renameConfiguredResendApiKey,
  sendAdminPasswordResetCode,
  getEmailConfigurationStatus,
  ADMIN_RESET_CODE_EXPIRY_MS,
  generateAdminResetCode,
} from '../services/email.js';

const withEnvironment = async (values, callback) => {
  const originalEnvironment = {
    RESEND_API_KEY: process.env.RESEND_API_KEY,
    RESEND_API_KEY_ID: process.env.RESEND_API_KEY_ID,
    RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
    ADMIN_EMAIL: process.env.ADMIN_EMAIL,
    NODE_ENV: process.env.NODE_ENV,
  };

  Object.assign(process.env, values);

  try {
    await callback();
  } finally {
    for (const [key, value] of Object.entries(originalEnvironment)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
};

test('reports Resend as configured only when its API key and sender are set', async () => {
  await withEnvironment({ NODE_ENV: 'test', RESEND_API_KEY: '', RESEND_FROM_EMAIL: '' }, () => {
    assert.equal(isEmailConfigured(), false);
  });

  await withEnvironment({ NODE_ENV: 'test', RESEND_API_KEY: 'test-only-placeholder', RESEND_FROM_EMAIL: '' }, () => {
    assert.equal(isEmailConfigured(), false);
  });

  await withEnvironment({ NODE_ENV: 'test', RESEND_API_KEY: '', RESEND_FROM_EMAIL: 'onboarding@resend.dev' }, () => {
    assert.equal(isEmailConfigured(), false);
  });

  await withEnvironment(
    { NODE_ENV: 'test', RESEND_API_KEY: 'test-only-placeholder', RESEND_FROM_EMAIL: 'onboarding@resend.dev' },
    () => {
      assert.equal(isEmailConfigured(), true);
    }
  );
});

test('sends admin reset code through Resend using environment configuration', async () => {
  await withEnvironment(
    {
      NODE_ENV: 'test',
      ADMIN_EMAIL: 'admin@example.com',
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      let receivedApiKey;
      let receivedMessage;
      await sendAdminPasswordResetCode('admin@example.com', '123456', (apiKey) => {
        receivedApiKey = apiKey;
        return {
          emails: {
            send: async (message) => {
              receivedMessage = message;
              return { data: { id: 'test-email-id' }, error: null };
            },
          },
        };
      });

      assert.equal(receivedApiKey, 'test-only-placeholder');
      assert.equal(receivedMessage.from, 'onboarding@resend.dev');
      assert.equal(receivedMessage.to, 'admin@example.com');
      assert.match(receivedMessage.text, /123456/);
      assert.match(receivedMessage.html, /123456/);
    }
  );
});

test('surfaces Resend API delivery errors', async () => {
  await withEnvironment(
    {
      NODE_ENV: 'test',
      ADMIN_EMAIL: 'admin@example.com',
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      await assert.rejects(
        sendAdminPasswordResetCode('admin@example.com', '123456', () => ({
          emails: { send: async () => ({ data: null, error: { message: 'Rejected' } }) },
        })),
        (error) => error.code === 'RESEND_PROVIDER_REJECTED'
      );
    }
  );
});

test('surfaces network failures and missing successful response IDs safely', async () => {
  await withEnvironment(
    {
      NODE_ENV: 'test',
      ADMIN_EMAIL: 'admin@example.com',
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      await assert.rejects(
        sendAdminPasswordResetCode('admin@example.com', '123456', () => ({
          emails: {
            send: async () => {
              const error = new Error('network failure');
              error.code = 'ECONNRESET';
              throw error;
            },
          },
        })),
        (error) => (
          error.code === 'RESEND_REQUEST_FAILED' &&
          error.providerCode === 'ECONNRESET'
        )
      );

      await assert.rejects(
        sendAdminPasswordResetCode('admin@example.com', '123456', () => ({
          emails: {
            send: async () => ({ data: {}, error: null }),
          },
        })),
        (error) => error.code === 'RESEND_RESPONSE_MISSING_ID'
      );
    }
  );
});

test('rejects production onboarding sender and wrong admin recipients', async () => {
  await withEnvironment(
    {
      NODE_ENV: 'production',
      ADMIN_EMAIL: 'admin@example.com',
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      assert.equal(isEmailConfigured(), false);
      assert.equal(getEmailConfigurationStatus().productionOnboardingSender, true);
      await assert.rejects(
        sendAdminPasswordResetCode('admin@example.com', '123456'),
        (error) => error.code === 'RESEND_TEST_SENDER_IN_PRODUCTION'
      );
    }
  );

  await withEnvironment(
    {
      NODE_ENV: 'test',
      ADMIN_EMAIL: 'admin@example.com',
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_FROM_EMAIL: 'notifications@verified.example',
    },
    async () => {
      await assert.rejects(
        sendAdminPasswordResetCode('other@example.com', '123456'),
        (error) => error.code === 'ADMIN_RECIPIENT_MISMATCH'
      );
    }
  );
});

test('admin reset code expiry is exactly ten minutes', () => {
  assert.equal(ADMIN_RESET_CODE_EXPIRY_MS, 10 * 60 * 1000);
});

test('generated admin reset codes are six-digit numeric strings', () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(generateAdminResetCode(), /^\d{6}$/);
  }
});

test('renames configured Resend API key without exposing credentials', async () => {
  await withEnvironment(
    {
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_API_KEY_ID: 'test-key-id',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      let receivedApiKey;
      let receivedId;
      let receivedOptions;
      assert.equal(isResendApiKeyRenameConfigured(), true);
      await renameConfiguredResendApiKey((apiKey) => {
        receivedApiKey = apiKey;
        return {
          apiKeys: {
            update: async (id, options) => {
              receivedId = id;
              receivedOptions = options;
              return { data: { id }, error: null };
            },
          },
        };
      });

      assert.equal(receivedApiKey, 'test-only-placeholder');
      assert.equal(receivedId, 'test-key-id');
      assert.deepEqual(receivedOptions, { name: 'resend main key' });
    }
  );
});

test('reports Resend API key rename configuration and API errors', async () => {
  await withEnvironment(
    { RESEND_API_KEY: '', RESEND_API_KEY_ID: '', RESEND_FROM_EMAIL: '' },
    async () => {
      assert.equal(isResendApiKeyRenameConfigured(), false);
      await assert.rejects(renameConfiguredResendApiKey(), /configuration is incomplete/);
    }
  );

  await withEnvironment(
    {
      RESEND_API_KEY: 'test-only-placeholder',
      RESEND_API_KEY_ID: 'test-key-id',
      RESEND_FROM_EMAIL: 'onboarding@resend.dev',
    },
    async () => {
      await assert.rejects(
        renameConfiguredResendApiKey(() => ({
          apiKeys: { update: async () => ({ data: null, error: { message: 'Rejected' } }) },
        })),
        /Resend API key rename failed/
      );
    }
  );
});
