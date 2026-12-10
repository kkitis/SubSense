const request = require('supertest');

jest.mock('../src/db', () => ({
  prisma: {
    tool: { findMany: jest.fn() },
    subscription: { findMany: jest.fn() },
    seat: { findMany: jest.fn() },
    usageEvent: { findMany: jest.fn() },
    contract: { findMany: jest.fn() },
    spendRecord: { findMany: jest.fn() },
  },
}));

const { prisma } = require('../src/db');
const { summarizeSpend } = require('../src/spend/summary');
const company = require('../src/seed/company');
const app = require('../src/app');

beforeEach(() => {
  prisma.tool.findMany.mockResolvedValue(company.tools);
  prisma.subscription.findMany.mockResolvedValue(company.subscriptions);
  prisma.seat.findMany.mockResolvedValue(company.seats);
  prisma.usageEvent.findMany.mockResolvedValue(company.usageEvents);
  prisma.contract.findMany.mockResolvedValue(company.contracts);
  prisma.spendRecord.findMany.mockResolvedValue(company.spendRecords);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  jest.resetAllMocks();
  jest.restoreAllMocks();
});

describe('summarizeSpend', () => {
  const records = [
    {
      vendorName: 'Slack',
      toolName: 'Slack',
      department: 'Engineering',
      amount: '0.10',
      date: new Date('2026-05-01T00:00:00.000Z'),
    },
    {
      vendorName: 'Slack',
      toolName: 'Slack',
      department: 'Engineering',
      amount: '0.20',
      date: new Date('2026-04-01T00:00:00.000Z'),
    },
    {
      vendorName: 'Northwind Analytics',
      toolName: null,
      department: 'Finance',
      amount: '2400.00',
      date: new Date('2026-05-20T00:00:00.000Z'),
    },
    {
      vendorName: 'figma inc',
      toolName: 'Figma',
      department: 'Design',
      amount: '150',
      date: new Date('2026-05-31T23:59:59.000Z'),
    },
  ];

  it('groups by app, using the tool name when matched', () => {
    expect(summarizeSpend(records, 'app')).toEqual({
      groupBy: 'app',
      totals: [
        { key: 'Northwind Analytics', total: '2400.00' },
        { key: 'Figma', total: '150.00' },
        { key: 'Slack', total: '0.30' },
      ],
      grandTotal: '2550.30',
    });
  });

  it('groups by department with cent-exact totals', () => {
    expect(summarizeSpend(records, 'department').totals).toEqual([
      { key: 'Finance', total: '2400.00' },
      { key: 'Design', total: '150.00' },
      { key: 'Engineering', total: '0.30' },
    ]);
  });

  it('groups by UTC month in date order', () => {
    expect(summarizeSpend(records, 'month').totals).toEqual([
      { key: '2026-04', total: '0.20' },
      { key: '2026-05', total: '2550.10' },
    ]);
  });
});

describe('GET /api/subscriptions', () => {
  it('returns cost, owner and renewal details', async () => {
    const toolById = new Map(company.tools.map((tool) => [tool.id, tool]));
    prisma.subscription.findMany.mockResolvedValue(
      company.subscriptions.map((subscription) => ({
        ...subscription,
        tool: toolById.get(subscription.toolId),
        contract:
          company.contracts.find(
            (contract) => contract.subscriptionId === subscription.id,
          ) || null,
        _count: {
          seats: company.seats.filter(
            (seat) => seat.subscriptionId === subscription.id,
          ).length,
        },
      })),
    );

    const response = await request(app).get('/api/subscriptions');

    expect(response.status).toBe(200);
    expect(response.body.subscriptions).toHaveLength(11);
    const github = response.body.subscriptions.find(
      (item) => item.id === 'sub_github',
    );
    expect(github).toEqual(
      expect.objectContaining({
        toolName: 'GitHub',
        department: 'Engineering',
        ownerName: 'Reese Example',
        costPerSeatMonthly: '4.00',
        seatsPaid: 10,
        seatsAssigned: 8,
        monthlyCost: '40.00',
        billingCycle: 'annual',
        renewalDate: '2026-06-21T00:00:00.000Z',
        noticePeriodDays: 14,
      }),
    );
    const slack = response.body.subscriptions.find(
      (item) => item.id === 'sub_slack',
    );
    expect(slack.monthlyCost).toBe('175.00');
    expect(slack.noticePeriodDays).toBeNull();
  });
});

describe('GET /api/spend/summary', () => {
  it('requires a valid groupBy', async () => {
    for (const query of ['', '?groupBy=vendor', '?groupBy=app&groupBy=month']) {
      const response = await request(app).get(`/api/spend/summary${query}`);
      expect(response.status).toBe(400);
    }
    expect(prisma.spendRecord.findMany).not.toHaveBeenCalled();
  });

  it('summarises the seeded spend by month', async () => {
    const response = await request(app).get('/api/spend/summary?groupBy=month');

    expect(response.status).toBe(200);
    expect(response.body.totals.map((item) => item.key)).toEqual([
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
    ]);
  });
});

describe('GET /api/seats', () => {
  it('reports the planted inactive seats from the shared rule', async () => {
    const response = await request(app).get('/api/seats?status=inactive');

    expect(response.status).toBe(200);
    expect(
      response.body.seats.map((seat) => [seat.seatId, seat.daysInactive]),
    ).toEqual([
      ['seat_figma_dead_180', 180],
      ['seat_figma_dead_120', 120],
      ['seat_figma_dead_90', 90],
      ['seat_figma_dead_75', 75],
      ['seat_figma_dead_60', 60],
    ]);
    expect(response.body.seats[0]).toEqual(
      expect.objectContaining({
        userEmail: 'user05@example.com',
        toolName: 'Figma',
        department: 'Design',
        monthlyCost: '15.00',
      }),
    );
  });

  it('keeps the 59-day control active and Amplitude unknown', async () => {
    const all = await request(app).get('/api/seats');
    expect(all.body.seats).toHaveLength(72);
    const control = all.body.seats.find(
      (seat) => seat.seatId === 'seat_figma_control_59',
    );
    expect(control).toEqual(
      expect.objectContaining({ status: 'active', daysInactive: 59 }),
    );

    const unknown = await request(app).get('/api/seats?status=unknown');
    expect(unknown.body.seats.map((seat) => seat.toolName)).toEqual([
      'Amplitude',
      'Amplitude',
      'Amplitude',
      'Amplitude',
    ]);
    expect(unknown.body.seats[0].daysInactive).toBeNull();
  });

  it('rejects an unknown status', async () => {
    const response = await request(app).get('/api/seats?status=idle');
    expect(response.status).toBe(400);
  });
});
