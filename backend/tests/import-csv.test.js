const { CsvImportError, parseCsv } = require('../src/import/csv');
const { parseAmount, parseDate } = require('../src/import/validate');
const { SPEND_COLUMNS, validateSpendRows } = require('../src/import/spend');
const { USAGE_COLUMNS, validateUsageRows } = require('../src/import/usage');
const { SEED_NOW } = require('../src/seed/clock');
const company = require('../src/seed/company');

function csv(text) {
  return Buffer.from(text, 'utf8');
}

function parseError(buffer, columns) {
  try {
    parseCsv(buffer, columns);
  } catch (err) {
    return err;
  }
  throw new Error('Expected parseCsv to throw');
}

describe('parseCsv', () => {
  it('numbers rows like a spreadsheet and lowercases headers', () => {
    const rows = parseCsv(
      csv(
        'Vendor_Name,AMOUNT,date,department\nSlack,1.00,2026-05-01,Engineering\n\nZoom,2.00,2026-05-01,Finance\n',
      ),
      SPEND_COLUMNS,
    );
    expect(rows).toEqual([
      {
        row: 2,
        values: {
          vendor_name: 'Slack',
          amount: '1.00',
          date: '2026-05-01',
          department: 'Engineering',
        },
      },
      expect.objectContaining({ row: 4 }),
    ]);
  });

  it('strips a byte order mark from the header', () => {
    const rows = parseCsv(
      csv(
        '\uFEFFuser_email,tool,last_active_date\nuser01@example.com,Figma,2026-05-01\n',
      ),
      USAGE_COLUMNS,
    );
    expect(rows[0].values.user_email).toBe('user01@example.com');
  });

  it('rejects an empty file, a header-only file, and missing columns', () => {
    expect(parseError(csv(''), SPEND_COLUMNS)).toBeInstanceOf(CsvImportError);
    expect(
      parseError(csv('vendor_name,amount,date,department\n'), SPEND_COLUMNS)
        .message,
    ).toBe('The file has no data rows.');

    const missing = parseError(
      csv('vendor_name,amount\nSlack,1.00\n'),
      SPEND_COLUMNS,
    );
    expect(missing.message).toContain(
      'Missing required columns: date, department',
    );
  });

  it('rejects a row with the wrong number of fields', () => {
    const err = parseError(
      csv('vendor_name,amount,date,department\nSlack,1.00\n'),
      SPEND_COLUMNS,
    );
    expect(err.message).toMatch(/^Could not read the CSV/);
  });
});

describe('parseDate', () => {
  it('accepts real YYYY-MM-DD dates at UTC midnight', () => {
    expect(parseDate('2026-06-01').toISOString()).toBe(
      '2026-06-01T00:00:00.000Z',
    );
    expect(parseDate('2028-02-29').toISOString()).toBe(
      '2028-02-29T00:00:00.000Z',
    );
  });

  it('rejects rollover and other formats', () => {
    for (const text of [
      '2026-02-30',
      '2026-13-01',
      '06/01/2026',
      '2026-6-1',
      '',
      'soon',
    ]) {
      expect(parseDate(text)).toBeNull();
    }
  });
});

describe('parseAmount', () => {
  it('normalises to two decimals', () => {
    expect(parseAmount('150')).toBe('150.00');
    expect(parseAmount('8.5')).toBe('8.50');
    expect(parseAmount('0.01')).toBe('0.01');
    expect(parseAmount('0042.10')).toBe('42.10');
    expect(parseAmount('99999999.99')).toBe('99999999.99');
  });

  it('rejects zero, negatives, extra decimals, text and overflow', () => {
    for (const text of [
      '0',
      '0.00',
      '-5',
      '1.234',
      'abc',
      '1,000',
      '',
      '100000000',
    ]) {
      expect(parseAmount(text)).toBeNull();
    }
  });
});

describe('validateSpendRows', () => {
  function spendRow(row, values) {
    return {
      row,
      values: {
        vendor_name: 'Slack',
        amount: '175.00',
        date: '2026-06-01',
        department: 'Engineering',
        ...values,
      },
    };
  }

  it('matches a known tool only in a department that subscribes to it', () => {
    const { errors, records } = validateSpendRows(
      [
        spendRow(2, {}),
        spendRow(3, { vendor_name: 'slack', department: 'Finance' }),
        spendRow(4, {
          vendor_name: 'Northwind Analytics',
          department: 'Finance',
        }),
      ],
      company.tools,
      company.subscriptions,
    );

    expect(errors).toEqual([]);
    expect(records.map((record) => record.matchedSubscriptionId)).toEqual([
      'sub_slack',
      null,
      null,
    ]);
    expect(records[0]).toEqual({
      vendorName: 'Slack',
      amount: '175.00',
      date: new Date('2026-06-01T00:00:00.000Z'),
      department: 'Engineering',
      matchedSubscriptionId: 'sub_slack',
    });
  });

  it('reports every problem with its row number', () => {
    const { errors, records } = validateSpendRows(
      [
        spendRow(2, {}),
        spendRow(3, { amount: '-5', date: '2026-02-30' }),
        spendRow(4, { vendor_name: '', department: '' }),
      ],
      company.tools,
      company.subscriptions,
    );

    expect(records).toHaveLength(1);
    expect(errors.map((error) => error.row)).toEqual([3, 3, 4, 4]);
    expect(errors[0].message).toContain('amount "-5"');
    expect(errors[1].message).toContain('date "2026-02-30"');
  });
});

describe('validateUsageRows', () => {
  function usageRow(row, values) {
    return {
      row,
      values: {
        user_email: 'user23@example.com',
        tool: 'Slack',
        last_active_date: '2026-05-31',
        ...values,
      },
    };
  }

  it('finds the seat by email and tool, case-insensitively', () => {
    const { errors, records } = validateUsageRows(
      [usageRow(2, { user_email: 'USER23@example.com', tool: 'slack' })],
      company,
      SEED_NOW,
    );
    expect(errors).toEqual([]);
    expect(records).toEqual([
      {
        seatId: 'seat_slack_23',
        toolId: 'tool_slack',
        lastActiveAt: new Date('2026-05-31T00:00:00.000Z'),
      },
    ]);
  });

  it('keeps the later date when a seat appears twice', () => {
    const { records } = validateUsageRows(
      [
        usageRow(2, { last_active_date: '2026-05-10' }),
        usageRow(3, { last_active_date: '2026-05-20' }),
        usageRow(4, { last_active_date: '2026-05-15' }),
      ],
      company,
      SEED_NOW,
    );
    expect(records).toHaveLength(1);
    expect(records[0].lastActiveAt.toISOString()).toBe(
      '2026-05-20T00:00:00.000Z',
    );
  });

  it('rejects an unknown tool, a missing seat, a bad email and a future date', () => {
    const { errors, records } = validateUsageRows(
      [
        usageRow(2, { tool: 'Basecamp' }),
        usageRow(3, { user_email: 'user01@example.com' }),
        usageRow(4, { user_email: 'not-an-email' }),
        usageRow(5, { last_active_date: '2026-06-02' }),
        usageRow(6, { last_active_date: '2026-06-01' }),
      ],
      company,
      SEED_NOW,
    );

    expect(records).toHaveLength(1);
    expect(errors).toEqual([
      { row: 2, message: 'tool "Basecamp" is not a known tool.' },
      { row: 3, message: 'No seat for user01@example.com on Slack.' },
      {
        row: 4,
        message: 'user_email "not-an-email" is not a valid email address.',
      },
      {
        row: 5,
        message:
          'last_active_date 2026-06-02 is after the demo date 2026-06-01.',
      },
    ]);
  });
});
