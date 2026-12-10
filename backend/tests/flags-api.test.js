const request = require('supertest');

jest.mock('../src/db', () => ({
  prisma: {
    flag: {
      findMany: jest.fn(),
      update: jest.fn(),
    },
  },
}));

const { prisma } = require('../src/db');
const app = require('../src/app');

function storedFlag(overrides = {}) {
  return {
    id: 'flag_1',
    type: 'INACTIVE_SEAT',
    status: 'open',
    reason: 'Inactive for 60 days.',
    estimatedMonthlySavings: '15',
    ownerName: 'Dana Example',
    dueDate: null,
    createdAt: new Date('2026-06-01T00:00:00.000Z'),
    resolvedAt: null,
    dedupeKey: 'INACTIVE_SEAT:seat_figma_dead_60',
    subscriptionId: 'sub_figma',
    seatId: 'seat_figma_dead_60',
    subscription: {
      department: 'Design',
      tool: { name: 'Figma' },
    },
    seat: { userEmail: 'user01@example.com' },
    ...overrides,
  };
}

beforeEach(() => {
  prisma.flag.findMany.mockReset();
  prisma.flag.update.mockReset();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('GET /api/flags', () => {
  it('lists flags with tool, department and seat email', async () => {
    prisma.flag.findMany.mockResolvedValue([
      storedFlag(),
      storedFlag({
        id: 'flag_2',
        type: 'SHADOW_IT',
        estimatedMonthlySavings: null,
        subscriptionId: null,
        seatId: null,
        subscription: null,
        seat: null,
      }),
    ]);

    const response = await request(app).get('/api/flags');

    expect(response.status).toBe(200);
    expect(response.body.flags[0]).toEqual(
      expect.objectContaining({
        id: 'flag_1',
        estimatedMonthlySavings: '15.00',
        toolName: 'Figma',
        department: 'Design',
        userEmail: 'user01@example.com',
      }),
    );
    expect(response.body.flags[1]).toEqual(
      expect.objectContaining({
        estimatedMonthlySavings: null,
        toolName: null,
        userEmail: null,
      }),
    );
    expect(prisma.flag.findMany.mock.calls[0][0].where).toEqual({});
  });

  it('passes valid type and status filters through', async () => {
    prisma.flag.findMany.mockResolvedValue([]);

    const response = await request(app).get(
      '/api/flags?type=RENEWAL_SOON&status=dismissed',
    );

    expect(response.status).toBe(200);
    expect(prisma.flag.findMany.mock.calls[0][0].where).toEqual({
      type: 'RENEWAL_SOON',
      status: 'dismissed',
    });
  });

  it('rejects an unknown type or status', async () => {
    for (const query of [
      'type=CANCEL_NOW',
      'status=closed',
      'type=SHADOW_IT&type=RENEWAL_SOON',
    ]) {
      const response = await request(app).get(`/api/flags?${query}`);
      expect(response.status).toBe(400);
    }
    expect(prisma.flag.findMany).not.toHaveBeenCalled();
  });

  it('returns 503 when the database fails', async () => {
    prisma.flag.findMany.mockRejectedValue(new Error('down'));
    const response = await request(app).get('/api/flags');
    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded' });
  });
});

describe('PATCH /api/flags/:id', () => {
  it.each(['resolved', 'dismissed'])(
    'accepts %s and changes only status and resolvedAt',
    async (status) => {
      prisma.flag.update.mockResolvedValue(
        storedFlag({
          status,
          resolvedAt: new Date('2026-12-08T00:00:00.000Z'),
        }),
      );

      const response = await request(app)
        .patch('/api/flags/flag_1')
        .send({ status });

      expect(response.status).toBe(200);
      expect(response.body.flag.status).toBe(status);
      const call = prisma.flag.update.mock.calls[0][0];
      expect(call.where).toEqual({ id: 'flag_1' });
      expect(Object.keys(call.data).sort()).toEqual(['resolvedAt', 'status']);
      expect(call.data.status).toBe(status);
      expect(call.data.resolvedAt).toBeInstanceOf(Date);
    },
  );

  it('rejects open, unknown values, a missing status and extra keys', async () => {
    const bodies = [
      { status: 'open' },
      { status: 'foo' },
      { status: 'RESOLVED' },
      {},
      { status: 'resolved', reason: 'edited' },
      { status: 'dismissed', estimatedMonthlySavings: '0' },
      ['resolved'],
    ];

    for (const body of bodies) {
      const response = await request(app).patch('/api/flags/flag_1').send(body);
      expect(response.status).toBe(400);
    }

    const noBody = await request(app).patch('/api/flags/flag_1');
    expect(noBody.status).toBe(400);

    const badJson = await request(app)
      .patch('/api/flags/flag_1')
      .set('Content-Type', 'application/json')
      .send('{"status":');
    expect(badJson.status).toBe(400);

    expect(prisma.flag.update).not.toHaveBeenCalled();
  });

  it('returns 404 for an unknown id', async () => {
    const error = new Error('Record not found');
    error.code = 'P2025';
    prisma.flag.update.mockRejectedValue(error);

    const response = await request(app)
      .patch('/api/flags/missing')
      .send({ status: 'resolved' });

    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Flag not found.' });
  });
});
