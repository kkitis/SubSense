const request = require('supertest');

jest.mock('../src/detection/run', () => ({
  runDetectionOnDirect: jest.fn(),
}));

const { SEED_NOW } = require('../src/seed/clock');
const { runDetectionOnDirect } = require('../src/detection/run');
const app = require('../src/app');

const CREATED = {
  INACTIVE_SEAT: 5,
  UNKNOWN_USAGE: 1,
  RENEWAL_SOON: 1,
  TRIAL_ENDING: 1,
  REDUNDANT_TOOLS: 1,
  SHADOW_IT: 1,
};

describe('POST /api/detection/run', () => {
  beforeEach(() => {
    runDetectionOnDirect.mockReset();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns the counts from a run at the seed date', async () => {
    runDetectionOnDirect.mockResolvedValue({ created: CREATED });

    const response = await request(app).post('/api/detection/run');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ created: CREATED });
    expect(runDetectionOnDirect).toHaveBeenCalledWith(SEED_NOW);
  });

  it('returns 409 busy without logging a failure when a run is in progress', async () => {
    const busy = new Error('A detection run is already in progress.');
    busy.code = 'DETECTION_BUSY';
    runDetectionOnDirect.mockRejectedValue(busy);

    const response = await request(app).post('/api/detection/run');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      status: 'busy',
      error: 'A detection run is already in progress. Try again shortly.',
    });
    expect(console.error).not.toHaveBeenCalled();
  });

  it('returns 503 without a connection string when the run fails', async () => {
    runDetectionOnDirect.mockRejectedValue(
      new Error('connect failed postgresql://user:secret@host/db'),
    );

    const response = await request(app).post('/api/detection/run');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'degraded' });
    expect(JSON.stringify(response.body)).not.toMatch(/postgres/i);
  });
});
