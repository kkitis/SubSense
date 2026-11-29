const request = require('supertest');

jest.mock('../src/db', () => ({
  prisma: {
    $queryRaw: jest.fn(),
  },
}));

const { prisma } = require('../src/db');
const app = require('../src/app');

describe('GET /api/health', () => {
  beforeEach(() => {
    prisma.$queryRaw.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reports ok when the database answers', async () => {
    prisma.$queryRaw.mockResolvedValue([1]);

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok', db: 'up' });
  });

  it('reports degraded when the database is unreachable', async () => {
    prisma.$queryRaw.mockRejectedValue(new Error('connect failed'));

    const response = await request(app).get('/api/health');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded', db: 'down' });
  });
});
