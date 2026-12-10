const { detectFlags, seatStatuses } = require('../src/detection/rules');
const { addUtcDays } = require('../src/detection/dates');
const { SEED_NOW, addDays } = require('../src/seed/clock');
const company = require('../src/seed/company');

const NOW = new Date('2026-06-01T00:00:00.000Z');

function companyData(overrides) {
  return {
    tools: [{ id: 'tool_a', name: 'Alpha', category: 'design' }],
    subscriptions: [
      {
        id: 'sub_a',
        toolId: 'tool_a',
        department: 'Design',
        ownerName: 'Dana Example',
        ownerEmail: 'dana.design@example.com',
        costPerSeatMonthly: '15.00',
        status: 'active',
        renewalDate: addUtcDays(NOW, 90),
        trialEndDate: null,
      },
    ],
    seats: [
      {
        id: 'seat_a',
        subscriptionId: 'sub_a',
        userEmail: 'user01@example.com',
      },
    ],
    usageEvents: [
      {
        id: 'usage_a',
        seatId: 'seat_a',
        toolId: 'tool_a',
        lastActiveAt: addUtcDays(NOW, -3),
      },
    ],
    contracts: [],
    spendRecords: [],
    ...overrides,
  };
}

function ofType(flags, type) {
  return flags.filter((flag) => flag.type === type);
}

describe('inactive seats', () => {
  it('flags 60 days and leaves 59 days alone', () => {
    const flags = ofType(
      detectFlags(
        companyData({
          seats: [
            {
              id: 'seat_60',
              subscriptionId: 'sub_a',
              userEmail: 'user01@example.com',
            },
            {
              id: 'seat_59',
              subscriptionId: 'sub_a',
              userEmail: 'user02@example.com',
            },
          ],
          usageEvents: [
            {
              id: 'usage_60',
              seatId: 'seat_60',
              toolId: 'tool_a',
              lastActiveAt: addUtcDays(NOW, -60),
            },
            {
              id: 'usage_59',
              seatId: 'seat_59',
              toolId: 'tool_a',
              lastActiveAt: addUtcDays(NOW, -59),
            },
          ],
        }),
        NOW,
      ),
      'INACTIVE_SEAT',
    );

    expect(flags).toEqual([
      expect.objectContaining({
        dedupeKey: 'INACTIVE_SEAT:seat_60',
        seatId: 'seat_60',
        reason: 'Inactive for 60 days.',
        estimatedMonthlySavings: '15.00',
      }),
    ]);
  });

  it('does not guess a seat that has no usage row when the tool has other usage', () => {
    const flags = detectFlags(
      companyData({
        seats: [
          {
            id: 'seat_a',
            subscriptionId: 'sub_a',
            userEmail: 'user01@example.com',
          },
          {
            id: 'seat_missing',
            subscriptionId: 'sub_a',
            userEmail: 'user02@example.com',
          },
        ],
      }),
      NOW,
    );

    expect(ofType(flags, 'INACTIVE_SEAT')).toHaveLength(0);
    expect(ofType(flags, 'UNKNOWN_USAGE')).toHaveLength(0);
  });
});

describe('seat statuses', () => {
  function statusById(data) {
    return Object.fromEntries(
      seatStatuses(data, NOW).map((entry) => [entry.seatId, entry]),
    );
  }

  it('calls 60 days inactive, 59 days active, and a seat with no row unknown', () => {
    const statuses = statusById(
      companyData({
        seats: [
          { id: 'seat_60', subscriptionId: 'sub_a' },
          { id: 'seat_59', subscriptionId: 'sub_a' },
          { id: 'seat_missing', subscriptionId: 'sub_a' },
        ],
        usageEvents: [
          {
            id: 'usage_60',
            seatId: 'seat_60',
            toolId: 'tool_a',
            lastActiveAt: addUtcDays(NOW, -60),
          },
          {
            id: 'usage_59',
            seatId: 'seat_59',
            toolId: 'tool_a',
            lastActiveAt: addUtcDays(NOW, -59),
          },
        ],
      }),
    );

    expect(statuses.seat_60).toEqual(
      expect.objectContaining({ status: 'inactive', daysInactive: 60 }),
    );
    expect(statuses.seat_59).toEqual(
      expect.objectContaining({ status: 'active', daysInactive: 59 }),
    );
    expect(statuses.seat_missing).toEqual({
      seatId: 'seat_missing',
      status: 'unknown',
      daysInactive: null,
      lastActiveAt: null,
    });
  });

  it('calls every seat unknown when the tool has no usage rows', () => {
    const statuses = seatStatuses(companyData({ usageEvents: [] }), NOW);
    expect(statuses).toEqual([
      expect.objectContaining({ seatId: 'seat_a', status: 'unknown' }),
    ]);
  });

  it('matches the inactive-seat flags on the seeded company', () => {
    const inactive = seatStatuses(company, SEED_NOW)
      .filter((entry) => entry.status === 'inactive')
      .map((entry) => entry.seatId)
      .sort();
    const flagged = detectFlags(company, SEED_NOW)
      .filter((flag) => flag.type === 'INACTIVE_SEAT')
      .map((flag) => flag.seatId)
      .sort();

    expect(inactive).toEqual(flagged);
    const unknown = seatStatuses(company, SEED_NOW).filter(
      (entry) => entry.status === 'unknown',
    );
    expect(unknown.map((entry) => entry.seatId).sort()).toEqual([
      'seat_amplitude_17',
      'seat_amplitude_18',
      'seat_amplitude_47',
      'seat_amplitude_48',
    ]);
  });
});

describe('unknown usage', () => {
  it('marks a tool with no usage rows and does not call those seats inactive', () => {
    const flags = detectFlags(
      companyData({
        usageEvents: [],
        seats: [
          {
            id: 'seat_a',
            subscriptionId: 'sub_a',
            userEmail: 'user01@example.com',
          },
          {
            id: 'seat_b',
            subscriptionId: 'sub_a',
            userEmail: 'user02@example.com',
          },
        ],
      }),
      NOW,
    );

    expect(ofType(flags, 'INACTIVE_SEAT')).toHaveLength(0);
    expect(ofType(flags, 'UNKNOWN_USAGE')).toEqual([
      expect.objectContaining({
        dedupeKey: 'UNKNOWN_USAGE:sub_a',
        seatId: null,
        reason: 'No usage data available.',
        estimatedMonthlySavings: null,
      }),
    ]);
  });
});

describe('renewals', () => {
  function renewal(daysAhead, extra = {}) {
    return detectFlags(
      companyData({
        subscriptions: [
          {
            id: 'sub_a',
            toolId: 'tool_a',
            department: 'Design',
            ownerName: 'Dana Example',
            ownerEmail: 'dana.design@example.com',
            costPerSeatMonthly: '15.00',
            status: extra.status || 'active',
            renewalDate: addUtcDays(NOW, daysAhead),
            trialEndDate: null,
          },
        ],
        contracts: extra.contracts || [],
      }),
      NOW,
    );
  }

  it('includes day 30 and excludes day 31 and past dates', () => {
    expect(ofType(renewal(30), 'RENEWAL_SOON')).toHaveLength(1);
    expect(ofType(renewal(0), 'RENEWAL_SOON')).toHaveLength(1);
    expect(ofType(renewal(31), 'RENEWAL_SOON')).toHaveLength(0);
    expect(ofType(renewal(-1), 'RENEWAL_SOON')).toHaveLength(0);
  });

  it('skips cancelled subscriptions', () => {
    expect(
      ofType(renewal(10, { status: 'cancelled' }), 'RENEWAL_SOON'),
    ).toHaveLength(0);
  });

  it('sets the notice deadline only when that date is still ahead', () => {
    const upcoming = ofType(
      renewal(20, {
        contracts: [{ subscriptionId: 'sub_a', noticePeriodDays: 14 }],
      }),
      'RENEWAL_SOON',
    );
    expect(upcoming[0].dueDate.toISOString()).toBe(
      addUtcDays(NOW, 6).toISOString(),
    );
    expect(upcoming[0].reason).toContain('Owner: Dana Example.');
    expect(upcoming[0].reason).toContain('Notice deadline is 2026-06-07');

    const missed = ofType(
      renewal(10, {
        contracts: [{ subscriptionId: 'sub_a', noticePeriodDays: 14 }],
      }),
      'RENEWAL_SOON',
    );
    expect(missed[0].dueDate).toBeNull();
    expect(missed[0].reason).toContain('Renewal on 2026-06-11.');
    expect(missed[0].reason).toContain('Owner: Dana Example.');
    expect(missed[0].reason).not.toContain('Notice deadline');
  });
});

describe('trials', () => {
  function trial(status, daysAhead) {
    return ofType(
      detectFlags(
        companyData({
          subscriptions: [
            {
              id: 'sub_a',
              toolId: 'tool_a',
              department: 'Design',
              ownerName: 'Dana Example',
              ownerEmail: 'dana.design@example.com',
              costPerSeatMonthly: '15.00',
              status,
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate:
                daysAhead == null ? null : addUtcDays(NOW, daysAhead),
            },
          ],
        }),
        NOW,
      ),
      'TRIAL_ENDING',
    );
  }

  it('includes day 30 for a trial and excludes day 31, past dates, and active rows', () => {
    expect(trial('trial', 30)).toHaveLength(1);
    expect(trial('trial', 0)).toHaveLength(1);
    expect(trial('trial', 31)).toHaveLength(0);
    expect(trial('trial', -1)).toHaveLength(0);
    expect(trial('trial', null)).toHaveLength(0);
    expect(trial('active', 10)).toHaveLength(0);
    expect(trial('trial', 14)[0].reason).toBe(
      'Trial ends on 2026-06-15. Owner: Dana Example.',
    );
  });
});

describe('redundant tools', () => {
  it('flags two departments using different tools in one category', () => {
    const flags = ofType(
      detectFlags(
        companyData({
          tools: [
            {
              id: 'tool_linear',
              name: 'Linear',
              category: 'project-management',
            },
            { id: 'tool_jira', name: 'Jira', category: 'project-management' },
          ],
          subscriptions: [
            {
              id: 'sub_linear',
              toolId: 'tool_linear',
              department: 'Engineering',
              ownerName: 'Reese Example',
              ownerEmail: 'reese.eng@example.com',
              costPerSeatMonthly: '10.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
            {
              id: 'sub_jira',
              toolId: 'tool_jira',
              department: 'Marketing',
              ownerName: 'Morgan Example',
              ownerEmail: 'morgan.mkt@example.com',
              costPerSeatMonthly: '12.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
          ],
          seats: [],
          usageEvents: [],
        }),
        NOW,
      ),
      'REDUNDANT_TOOLS',
    );

    expect(flags).toHaveLength(1);
    expect(flags[0].dedupeKey).toBe('REDUNDANT_TOOLS:project-management');
    expect(flags[0].ownerName).toBe('Multiple');
    expect(flags[0].reason).toContain('possible overlap, review');
    expect(flags[0].reason).toContain('Linear (Engineering)');
    expect(flags[0].reason).toContain('Jira (Marketing)');
    expect(flags[0].estimatedMonthlySavings).toBeNull();
  });

  it('does not flag one tool across departments or two tools in one department', () => {
    const sameTool = ofType(
      detectFlags(
        companyData({
          subscriptions: [
            {
              id: 'sub_a',
              toolId: 'tool_a',
              department: 'Design',
              ownerName: 'Dana Example',
              ownerEmail: 'dana.design@example.com',
              costPerSeatMonthly: '15.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
            {
              id: 'sub_b',
              toolId: 'tool_a',
              department: 'Engineering',
              ownerName: 'Reese Example',
              ownerEmail: 'reese.eng@example.com',
              costPerSeatMonthly: '15.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
          ],
        }),
        NOW,
      ),
      'REDUNDANT_TOOLS',
    );
    expect(sameTool).toHaveLength(0);

    const sameDepartment = ofType(
      detectFlags(
        companyData({
          tools: [
            { id: 'tool_a', name: 'Alpha', category: 'design' },
            { id: 'tool_b', name: 'Beta', category: 'design' },
          ],
          subscriptions: [
            {
              id: 'sub_a',
              toolId: 'tool_a',
              department: 'Design',
              ownerName: 'Dana Example',
              ownerEmail: 'dana.design@example.com',
              costPerSeatMonthly: '15.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
            {
              id: 'sub_b',
              toolId: 'tool_b',
              department: 'Design',
              ownerName: 'Dana Example',
              ownerEmail: 'dana.design@example.com',
              costPerSeatMonthly: '15.00',
              status: 'active',
              renewalDate: addUtcDays(NOW, 90),
              trialEndDate: null,
            },
          ],
        }),
        NOW,
      ),
      'REDUNDANT_TOOLS',
    );
    expect(sameDepartment).toHaveLength(0);
  });
});

describe('shadow IT', () => {
  it('flags unmatched spend whose vendor is not a known tool', () => {
    const flags = ofType(
      detectFlags(
        companyData({
          spendRecords: [
            {
              id: 'spend_northwind',
              vendorName: 'Northwind Analytics',
              amount: '2400.00',
              department: 'Finance',
              matchedSubscriptionId: null,
            },
            {
              id: 'spend_figma',
              vendorName: 'Alpha',
              amount: '150.00',
              department: 'Design',
              matchedSubscriptionId: 'sub_a',
            },
            {
              id: 'spend_named',
              vendorName: 'alpha',
              amount: '10.00',
              department: 'Design',
              matchedSubscriptionId: null,
            },
          ],
        }),
        NOW,
      ),
      'SHADOW_IT',
    );

    expect(flags).toEqual([
      expect.objectContaining({
        dedupeKey: 'SHADOW_IT:spend_northwind',
        ownerName: 'Unknown',
        reason: 'Possible shadow IT. Northwind Analytics, Finance.',
        estimatedMonthlySavings: null,
      }),
    ]);
  });
});

describe('seeded company', () => {
  it('produces the ten planted flags and skips the controls', () => {
    const flags = detectFlags(company, SEED_NOW);
    const keys = flags.map((flag) => flag.dedupeKey);

    expect(flags).toHaveLength(10);
    expect(keys).toEqual([
      'INACTIVE_SEAT:seat_figma_dead_120',
      'INACTIVE_SEAT:seat_figma_dead_180',
      'INACTIVE_SEAT:seat_figma_dead_60',
      'INACTIVE_SEAT:seat_figma_dead_75',
      'INACTIVE_SEAT:seat_figma_dead_90',
      'REDUNDANT_TOOLS:project-management',
      'RENEWAL_SOON:sub_github',
      'SHADOW_IT:spend_northwind',
      'TRIAL_ENDING:sub_loom',
      'UNKNOWN_USAGE:sub_amplitude',
    ]);

    const github = flags.find(
      (flag) => flag.dedupeKey === 'RENEWAL_SOON:sub_github',
    );
    expect(github.dueDate.toISOString()).toBe(
      addDays(SEED_NOW, 6).toISOString(),
    );
    expect(github.reason).toContain('Notice deadline is 2026-06-07');

    expect(keys).not.toContain('INACTIVE_SEAT:seat_figma_control_59');
    expect(flags.some((flag) => flag.subscriptionId === 'sub_workspace')).toBe(
      false,
    );
    expect(keys).not.toContain('SHADOW_IT:spend_figma');

    const savings = flags
      .filter((flag) => flag.type === 'INACTIVE_SEAT')
      .map((flag) => flag.estimatedMonthlySavings);
    expect(savings).toEqual(['15.00', '15.00', '15.00', '15.00', '15.00']);
    expect(
      flags
        .filter((flag) => flag.type !== 'INACTIVE_SEAT')
        .every((flag) => flag.estimatedMonthlySavings == null),
    ).toBe(true);
  });
});
