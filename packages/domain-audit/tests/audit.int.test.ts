import {
  createDatabase,
  MIGRATIONS_DIR,
  runMigrations,
  tenants,
  withTenant,
  type DatabaseHandle,
  type TenantScopedDatabase,
} from '@odudu/db';
import { expectCrossTenantMethodProbe } from '@odudu/db/testing';
import { newId } from '@odudu/kernel';
import { createAppRole, startTestDatabase, type TestDatabase } from '@odudu/testkit';
import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type AdminMutationAction } from '#/service/admin-mutation-actions';
import { auditRepository } from '#/repository/audit';
import { type AuditEventInput } from '#/service/vocabulary';

let containerHandle: TestDatabase | undefined;
let ownerHandle: DatabaseHandle | undefined;
let appHandle: DatabaseHandle | undefined;

let container: TestDatabase;
let owner: DatabaseHandle;
let app: DatabaseHandle;

beforeAll(async () => {
  containerHandle = await startTestDatabase();
  container = containerHandle;

  ownerHandle = createDatabase(container.adminUrl);
  owner = ownerHandle;
  await runMigrations(owner.db, MIGRATIONS_DIR);

  const appUrl = await createAppRole(container.adminUrl);
  appHandle = createDatabase(appUrl, { max: 5 });
  app = appHandle;
}, 120_000);

afterAll(async () => {
  await appHandle?.close();
  await ownerHandle?.close();
  await containerHandle?.stop();
});

async function seedTenant(tx: TenantScopedDatabase, tenantId: string): Promise<void> {
  await tx.insert(tenants).values({ id: tenantId, name: `tenant-${tenantId}` });
}

// The types refuse an action outside the admin list, so this is reachable only by
// a caller that bypasses them; the repository still has to treat it as the row it is.
const collidingAction = 'token.revoke' as unknown as AdminMutationAction;

describe('record and list', () => {
  it('round-trips a token/token.issue row', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).record({
        eventType: 'token',
        action: 'token.issue',
        outcome: 'allowed',
        detail: { grant_type: 'authorization_code', scope: 'openid' },
      });
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventType: 'token',
      action: 'token.issue',
      outcome: 'allowed',
      detail: { grant_type: 'authorization_code', scope: 'openid' },
    });
  });

  it('names the row’s own tenant as the actor’s when the event names none', async () => {
    const tenantId = newId();
    const issuerTenantId = newId();
    await withTenant(app.db, issuerTenantId, (tx) => seedTenant(tx, issuerTenantId));
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).recordAll([
        { eventType: 'session', action: 'session.created', outcome: 'allowed' },
        {
          eventType: 'admin_access',
          action: 'token.foreign_issuer',
          outcome: 'refused',
          actorTenantId: issuerTenantId,
          detail: { reason: 'foreign_issuer' },
        },
      ]);
      await auditRepository(tx).record({
        eventType: 'token',
        action: 'token.revoke',
        outcome: 'allowed',
      });
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(Object.fromEntries(rows.map((row) => [row.action, row.actorTenantId]))).toEqual({
      'session.created': tenantId,
      'token.revoke': tenantId,
      'token.foreign_issuer': issuerTenantId,
    });
  });

  it('filters by eventType', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).record({
        eventType: 'token',
        action: 'token.issue',
        outcome: 'allowed',
        detail: { grant_type: 'authorization_code', scope: 'openid' },
      });
    });

    const tokenRows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ eventType: 'token', limit: 10 }),
    );
    const sessionRows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ eventType: 'session', limit: 10 }),
    );

    expect(tokenRows).toHaveLength(1);
    expect(sessionRows).toHaveLength(0);
  });

  it('rejects a disallowed detail key and writes nothing', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, (tx) => seedTenant(tx, tenantId));

    // A cast, not a plain literal: assertDetailAllowed is what has to catch
    // this, since the type-level union already refuses `client_secret` on
    // `token.issue` at compile time.
    const disallowed = {
      eventType: 'token',
      action: 'token.issue',
      outcome: 'allowed',
      detail: { grant_type: 'authorization_code', scope: 'openid', client_secret: 's' },
    } as unknown as AuditEventInput;

    await expect(
      withTenant(app.db, tenantId, (tx) => auditRepository(tx).record(disallowed)),
    ).rejects.toThrow(/client_secret/);

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(0);
  });

  it('does not let a foreign tenant read a row record wrote for another tenant', async () => {
    await expectCrossTenantMethodProbe(app.db, {
      seed: async (tx, tenantId) => {
        await seedTenant(tx, tenantId);
        await auditRepository(tx).record({
          eventType: 'token',
          action: 'token.issue',
          outcome: 'allowed',
          detail: { grant_type: 'authorization_code', scope: 'openid' },
        });
      },
      verifySeeded: async (tx) => {
        const rows = await auditRepository(tx).list({ limit: 10 });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.action).toBe('token.issue');
      },
      attempt: async (tx) => auditRepository(tx).list({ limit: 10 }),
      expectBlocked: (result) => {
        expect(result).toEqual([]);
      },
    });
  });

  it('leaves out the assistant’s own record, and a foreign tenant’s rows stay out of reach', async () => {
    const reader = newId();
    await expectCrossTenantMethodProbe(app.db, {
      seed: async (tx, tenantId) => {
        await seedTenant(tx, tenantId);
        await auditRepository(tx).record({
          eventType: 'admin_mutation',
          action: 'assistant.turn',
          outcome: 'allowed',
          detail: {},
        });
        await auditRepository(tx).record({
          eventType: 'admin_mutation',
          action: 'client.amend',
          outcome: 'allowed',
          detail: {},
        });
      },
      verifySeeded: async (tx) => {
        const rows = await auditRepository(tx).list({ withoutOwnRecordOf: reader, limit: 10 });
        expect(rows.map((row) => row.action)).toEqual(['client.amend']);
        expect((await auditRepository(tx).list({ limit: 10 })).length).toBe(2);
      },
      attempt: async (tx) => ({
        listed: await auditRepository(tx).list({ withoutOwnRecordOf: reader, limit: 10 }),
        counted: await auditRepository(tx).count({ withoutOwnRecordOf: reader }, 10),
      }),
      expectBlocked: (result) => {
        expect(result).toEqual({ listed: [], counted: { count: 0, capped: false } });
      },
    });
  });

  it('counts what the listing lists under the same criteria, capped, and nothing across tenants', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      for (const scope of ['openid', 'openid profile', 'openid email']) {
        await auditRepository(tx).record({
          eventType: 'token',
          action: 'token.issue',
          outcome: 'allowed',
          detail: { grant_type: 'authorization_code', scope },
        });
      }
      expect(await auditRepository(tx).count({ action: 'token.issue' }, 10)).toEqual({
        count: 3,
        capped: false,
      });
      expect(await auditRepository(tx).count({ action: 'token.issue' }, 2)).toEqual({
        count: 2,
        capped: true,
      });
      expect(await auditRepository(tx).count({ action: 'token.refresh' }, 10)).toEqual({
        count: 0,
        capped: false,
      });
    });

    await expectCrossTenantMethodProbe(app.db, {
      seed: async (tx, seededTenant) => {
        await seedTenant(tx, seededTenant);
        await auditRepository(tx).record({
          eventType: 'token',
          action: 'token.issue',
          outcome: 'allowed',
          detail: { grant_type: 'authorization_code', scope: 'openid' },
        });
      },
      verifySeeded: async (tx) => {
        expect((await auditRepository(tx).count({}, 10)).count).toBe(1);
      },
      attempt: (tx) => auditRepository(tx).count({}, 10),
      expectBlocked: (result) => {
        expect(result).toEqual({ count: 0, capped: false });
      },
    });
  });

  it('accepts a plain reason on a no-key action, with no cast needed', async () => {
    // A real literal, not a cast: this is what pnpm typecheck compiles,
    // proving `reason` is not typed as `never` on a no-extra-key action.
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).record({
        eventType: 'admin_access',
        action: 'token.foreign_issuer',
        outcome: 'refused',
        detail: { reason: 'foreign_issuer' },
      });
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows[0]).toMatchObject({
      action: 'token.foreign_issuer',
      detail: { reason: 'foreign_issuer' },
    });
  });

  it('rejects a misspelled action carrying a disallowed key, and writes nothing', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, (tx) => seedTenant(tx, tenantId));

    const misspelled = {
      eventType: 'token',
      action: 'token.isue',
      outcome: 'allowed',
      detail: { client_secret: 's' },
    } as unknown as AuditEventInput;

    await expect(
      withTenant(app.db, tenantId, (tx) => auditRepository(tx).record(misspelled)),
    ).rejects.toThrow(/token\.isue/);

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(0);
  });

  it('rejects an action from a different event type, and writes nothing', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, (tx) => seedTenant(tx, tenantId));

    const mismatched = {
      eventType: 'session',
      action: 'token.issue',
      outcome: 'allowed',
    } as unknown as AuditEventInput;

    await expect(
      withTenant(app.db, tenantId, (tx) => auditRepository(tx).record(mismatched)),
    ).rejects.toThrow(/session/);

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(0);
  });

  it('rejects a refused row with no reason, and writes nothing', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, (tx) => seedTenant(tx, tenantId));

    await expect(
      withTenant(app.db, tenantId, (tx) =>
        auditRepository(tx).record({
          eventType: 'admin_access',
          action: 'capability.refused',
          outcome: 'refused',
          detail: { capability: 'manage-clients' },
        }),
      ),
    ).rejects.toThrow(/reason/);

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(0);
  });

  // One insert binds every column of every row; the protocol allows 65,535
  // parameters, so a long list has to go in chunks.
  it('writes twenty thousand events, which no single statement can bind', async () => {
    const tenantId = newId();
    const events = Array.from({ length: 20_000 }, () => ({
      eventType: 'authentication' as const,
      action: 'login.password' as const,
      outcome: 'refused' as const,
      detail: { factor: 'password', reason: 'bad_credential' as const },
    }));
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).recordAll(events);
    });
    const counted = await owner.db.execute(
      sql`select count(*)::int as n from audit_events where tenant_id = ${tenantId}`,
    );
    expect(Number((counted as unknown as { n: number }[])[0]?.n)).toBe(20_000);
  }, 120_000);

  it('writes an admin_mutation row whose action string collides with a vocabulary action', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).record({
        eventType: 'admin_mutation',
        action: collidingAction,
        outcome: 'allowed',
        detail: { name: { before: 'old', after: 'new' } },
      });
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      eventType: 'admin_mutation',
      action: 'token.revoke',
      outcome: 'allowed',
      detail: { name: { before: 'old', after: 'new' } },
    });
  });
});

describe('recordAll', () => {
  it('writes every event it is given', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).recordAll([
        {
          eventType: 'authentication',
          action: 'login.password',
          outcome: 'refused',
          detail: { factor: 'password', reason: 'bad_credential' },
        },
        {
          eventType: 'authentication',
          action: 'lockout.tripped',
          outcome: 'refused',
          detail: { reason: 'locked_out' },
        },
      ]);
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows.map((row) => row.action).sort()).toEqual(['lockout.tripped', 'login.password']);
  });

  it('writes an admin_mutation row whose action string collides with a vocabulary action', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, async (tx) => {
      await seedTenant(tx, tenantId);
      await auditRepository(tx).recordAll([
        {
          eventType: 'admin_mutation',
          action: collidingAction,
          outcome: 'allowed',
          detail: { name: { before: 'old', after: 'new' } },
        },
      ]);
    });

    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ eventType: 'admin_mutation', action: 'token.revoke' });
  });

  // The failure is caught inside the transaction so that it commits: a
  // valid event written before the invalid one was checked would survive.
  it('rejects the whole batch when one event is invalid, and writes none of it', async () => {
    const tenantId = newId();
    await withTenant(app.db, tenantId, (tx) => seedTenant(tx, tenantId));

    const refusal = await withTenant(app.db, tenantId, async (tx) => {
      try {
        await auditRepository(tx).recordAll([
          {
            eventType: 'authentication',
            action: 'login.password',
            outcome: 'allowed',
            detail: { factor: 'password' },
          },
          {
            eventType: 'authentication',
            action: 'lockout.tripped',
            outcome: 'refused',
            detail: {},
          },
        ]);
        return null;
      } catch (error) {
        return error;
      }
    });

    expect(String(refusal)).toMatch(/reason/);
    const rows = await withTenant(app.db, tenantId, (tx) =>
      auditRepository(tx).list({ limit: 10 }),
    );
    expect(rows).toHaveLength(0);
  });
});
