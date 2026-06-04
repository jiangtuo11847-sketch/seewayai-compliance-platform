import { redactSensitive, safeStringify } from '../../server/common/utils/redact';
import {
  mergeRedactedConfigDescription,
  redactConfigDescription,
} from '../../server/common/utils/config-description';

describe('redactSensitive', () => {
  it('masks nested credential-like fields without dropping non-sensitive data', () => {
    const redacted = redactSensitive({
      name: 'aws-prod',
      accessKeyId: 'AKIA...',
      nested: {
        secretAccessKey: 'secret',
        region: 'cn-north-1',
      },
      items: [{ authCredential: 'token' }],
    });

    expect(redacted).toEqual({
      name: 'aws-prod',
      accessKeyId: '[REDACTED]',
      nested: {
        secretAccessKey: '[REDACTED]',
        region: 'cn-north-1',
      },
      items: [{ authCredential: '[REDACTED]' }],
    });
  });

  it('safeStringify serializes the redacted object', () => {
    expect(safeStringify({ token: 'abc', status: 'ok' })).toBe(
      '{"token":"[REDACTED]","status":"ok"}',
    );
  });

  it('redacts config descriptions and preserves existing secrets on update', () => {
    const current = JSON.stringify({
      name: 'prod',
      secretAccessKey: 'real-secret',
      nested: { authCredential: 'real-token' },
    });
    const redacted = redactConfigDescription(current);

    expect(redacted).toBe(
      '{"name":"prod","secretAccessKey":"[REDACTED]","nested":{"authCredential":"[REDACTED]"}}',
    );
    expect(mergeRedactedConfigDescription(redacted, current)).toBe(current);
  });
});
