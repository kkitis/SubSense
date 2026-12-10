const path = require('path');
const request = require('supertest');

jest.mock('../src/db-direct', () => ({
  TRANSACTION_OPTIONS: {},
  withDirectClient: jest.fn(),
}));

const { withDirectClient } = require('../src/db-direct');
const company = require('../src/seed/company');
const app = require('../src/app');

const SAMPLE_DIR = path.join(__dirname, '../sample-data');

function fakePrisma({ spendRecords = [] } = {}) {
  const prisma = {
    tool: { findMany: jest.fn().mockResolvedValue(company.tools) },
    subscription: {
      findMany: jest.fn().mockResolvedValue(company.subscriptions),
    },
    seat: { findMany: jest.fn().mockResolvedValue(company.seats) },
    spendRecord: {
      findMany: jest.fn().mockResolvedValue(spendRecords),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
    usageEvent: {
      findMany: jest.fn(({ where }) =>
        Promise.resolve(
          company.usageEvents.filter((usage) =>
            where.seatId.in.includes(usage.seatId),
          ),
        ),
      ),
      createMany: jest.fn().mockResolvedValue({ count: 0 }),
      updateMany: jest.fn().mockResolvedValue({ count: 0 }),
    },
  };
  prisma.$transaction = jest.fn((fn) => fn(prisma));
  return prisma;
}

function upload(route, text, filename = 'upload.csv') {
  return request(app)
    .post(route)
    .attach('file', Buffer.from(text, 'utf8'), filename);
}

let prisma;

beforeEach(() => {
  prisma = fakePrisma();
  withDirectClient.mockReset();
  withDirectClient.mockImplementation((fn) => fn(prisma));
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('POST /api/import/spend', () => {
  it('saves the sample file and matches each invoice', async () => {
    const response = await request(app)
      .post('/api/import/spend')
      .attach('file', path.join(SAMPLE_DIR, 'spend.csv'));

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ created: 4, skipped: 0, matched: 4 });
    const { data } = prisma.spendRecord.createMany.mock.calls[0][0];
    expect(data.map((record) => record.matchedSubscriptionId)).toEqual([
      'sub_slack',
      'sub_linear',
      'sub_figma',
      'sub_zoom',
    ]);
    expect(data[0]).toEqual({
      vendorName: 'Slack',
      amount: '175.00',
      date: new Date('2026-06-01T00:00:00.000Z'),
      department: 'Engineering',
      matchedSubscriptionId: 'sub_slack',
    });
  });

  it('skips rows already stored, so a second upload adds nothing', async () => {
    prisma = fakePrisma({
      spendRecords: [
        {
          vendorName: 'Slack',
          amount: '175',
          date: new Date('2026-06-01T00:00:00.000Z'),
          department: 'Engineering',
        },
      ],
    });

    const response = await upload(
      '/api/import/spend',
      'vendor_name,amount,date,department\nslack,175.00,2026-06-01,engineering\nNorthwind Analytics,99.00,2026-06-01,Finance\n',
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ created: 1, skipped: 1, matched: 0 });
    expect(prisma.spendRecord.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ vendorName: 'Northwind Analytics' })],
    });
  });

  it('rejects bad rows with row numbers and saves nothing', async () => {
    const response = await request(app)
      .post('/api/import/spend')
      .attach('file', path.join(SAMPLE_DIR, 'spend-invalid.csv'));

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('Invalid CSV');
    expect(response.body.errors.map((error) => error.row)).toEqual([2, 3, 4]);
    expect(response.body.errors[0].message).toContain('2026-02-30');
    expect(response.body.errors[2].message).toContain('06/01/2026');
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.spendRecord.createMany).not.toHaveBeenCalled();
  });

  it('rejects missing columns before opening a database connection', async () => {
    const response = await upload(
      '/api/import/spend',
      'vendor,amount,date\nSlack,175.00,2026-06-01\n',
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toContain(
      'Missing required columns: vendor_name, department',
    );
    expect(withDirectClient).not.toHaveBeenCalled();
  });

  it('rejects a missing file, the wrong field, and a non-CSV name', async () => {
    const noFile = await request(app).post('/api/import/spend');
    expect(noFile.status).toBe(400);
    expect(noFile.body.error).toContain('"file"');

    const wrongField = await request(app)
      .post('/api/import/spend')
      .attach('upload', Buffer.from('a\n1\n'), 'spend.csv');
    expect(wrongField.status).toBe(400);

    const wrongType = await upload(
      '/api/import/spend',
      'vendor_name,amount,date,department\n',
      'spend.xlsx',
    );
    expect(wrongType.status).toBe(400);
    expect(wrongType.body.error).toContain('.csv');
    expect(withDirectClient).not.toHaveBeenCalled();
  });

  it('returns 413 for a file over 1 MB', async () => {
    const big = `vendor_name,amount,date,department\n${'x'.repeat(1024 * 1024)}`;
    const response = await upload('/api/import/spend', big);

    expect(response.status).toBe(413);
    expect(withDirectClient).not.toHaveBeenCalled();
  });

  it('returns 503 without a connection string when the database fails', async () => {
    withDirectClient.mockRejectedValue(
      new Error('connect failed postgresql://user:secret@host/db'),
    );

    const response = await request(app)
      .post('/api/import/spend')
      .attach('file', path.join(SAMPLE_DIR, 'spend.csv'));

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded' });
    expect(JSON.stringify(console.error.mock.calls)).not.toMatch(/secret/);
  });
});

describe('POST /api/import/usage', () => {
  it('updates newer dates and leaves older ones alone', async () => {
    const response = await request(app)
      .post('/api/import/usage')
      .attach('file', path.join(SAMPLE_DIR, 'usage.csv'));

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ created: 0, updated: 2, unchanged: 2 });
    expect(prisma.usageEvent.createMany).not.toHaveBeenCalled();
    expect(
      prisma.usageEvent.updateMany.mock.calls.map(([call]) => call),
    ).toEqual([
      {
        where: { seatId: { in: ['seat_slack_24'] } },
        data: { lastActiveAt: new Date('2026-06-01T00:00:00.000Z') },
      },
      {
        where: { seatId: { in: ['seat_linear_9'] } },
        data: { lastActiveAt: new Date('2026-05-30T00:00:00.000Z') },
      },
    ]);
  });

  it('creates a usage row for a seat that had none', async () => {
    const response = await upload(
      '/api/import/usage',
      'user_email,tool,last_active_date\nuser47@example.com,Amplitude,2026-05-01\n',
    );

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ created: 1, updated: 0, unchanged: 0 });
    expect(prisma.usageEvent.createMany).toHaveBeenCalledWith({
      data: [
        {
          seatId: 'seat_amplitude_47',
          toolId: 'tool_amplitude',
          lastActiveAt: new Date('2026-05-01T00:00:00.000Z'),
        },
      ],
    });
  });

  it('rejects unknown seats, bad dates and future dates, and saves nothing', async () => {
    const response = await upload(
      '/api/import/usage',
      [
        'user_email,tool,last_active_date',
        'user23@example.com,Slack,2026-05-31',
        'user01@example.com,Slack,2026-05-31',
        'user23@example.com,Slack,31-05-2026',
        'user23@example.com,Slack,2026-07-01',
        'user23@example.com,Basecamp,2026-05-31',
      ].join('\n'),
    );

    expect(response.status).toBe(400);
    expect(response.body.errors.map((error) => error.row)).toEqual([
      3, 4, 5, 6,
    ]);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects bad columns', async () => {
    const response = await upload(
      '/api/import/usage',
      'email,tool,date\nuser23@example.com,Slack,2026-05-31\n',
    );

    expect(response.status).toBe(400);
    expect(response.body.error).toContain(
      'Missing required columns: user_email, last_active_date',
    );
  });
});
