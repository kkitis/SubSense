const { SEED_NOW, addDays } = require('../src/seed/clock');
const company = require('../src/seed/company');

function subscription(id) {
  return company.subscriptions.find((item) => item.id === id);
}

function tool(id) {
  return company.tools.find((item) => item.id === id);
}

function usageFor(seatId) {
  return company.usageEvents.find((item) => item.seatId === seatId);
}

describe('demo company fixture', () => {
  it('stays inside the demo company size', () => {
    expect(company.tools.length).toBeGreaterThanOrEqual(8);
    expect(company.tools.length).toBeLessThanOrEqual(12);

    const departments = new Set(
      company.subscriptions.map((item) => item.department),
    );
    expect([...departments].sort()).toEqual([
      'Design',
      'Engineering',
      'Finance',
      'Marketing',
    ]);

    const seatEmails = company.seats.map((item) => item.userEmail);
    const uniqueEmails = new Set(seatEmails);
    expect(uniqueEmails.size).toBeGreaterThanOrEqual(40);
    expect(uniqueEmails.size).toBeLessThanOrEqual(80);
    expect(company.people).toHaveLength(uniqueEmails.size);

    for (const person of company.people) {
      expect(person.email.endsWith('@example.com')).toBe(true);
      expect(person.name.endsWith('Example')).toBe(true);
      expect(uniqueEmails.has(person.email)).toBe(true);
    }

    for (const item of company.subscriptions) {
      expect(item.ownerEmail.endsWith('@example.com')).toBe(true);
    }
  });

  it('plants the waste cases and the controls', () => {
    const deadDays = [60, 75, 90, 120, 180];
    for (const days of deadDays) {
      const seatId = `seat_figma_dead_${days}`;
      const usage = usageFor(seatId);
      expect(usage).toBeDefined();
      expect(usage.toolId).toBe('tool_figma');
      expect(usage.lastActiveAt.toISOString()).toBe(
        addDays(SEED_NOW, -days).toISOString(),
      );
    }

    const control = usageFor('seat_figma_control_59');
    expect(control.lastActiveAt.toISOString()).toBe(
      addDays(SEED_NOW, -59).toISOString(),
    );
    expect(control.toolId).toBe('tool_figma');

    const loom = subscription('sub_loom');
    expect(loom.status).toBe('trial');
    expect(loom.trialEndDate.toISOString()).toBe(
      addDays(SEED_NOW, 14).toISOString(),
    );
    expect(loom.renewalDate.toISOString()).toBe(
      addDays(SEED_NOW, 120).toISOString(),
    );

    const linear = subscription('sub_linear');
    const jira = subscription('sub_jira');
    expect(tool(linear.toolId).category).toBe('project-management');
    expect(tool(jira.toolId).category).toBe('project-management');
    expect(linear.department).not.toBe(jira.department);
    expect(linear.status).toBe('active');
    expect(jira.status).toBe('active');

    const github = subscription('sub_github');
    expect(github.renewalDate.toISOString()).toBe(
      addDays(SEED_NOW, 20).toISOString(),
    );
    expect(company.contracts).toEqual([
      expect.objectContaining({
        subscriptionId: 'sub_github',
        noticePeriodDays: 14,
      }),
    ]);

    const workspace = subscription('sub_workspace');
    expect(workspace.renewalDate.toISOString()).toBe(
      addDays(SEED_NOW, 31).toISOString(),
    );

    const unmatched = company.spendRecords.filter(
      (item) => item.matchedSubscriptionId == null,
    );
    expect(unmatched).toEqual([
      expect.objectContaining({ vendorName: 'Northwind Analytics' }),
    ]);
    expect(
      company.tools.some((item) => item.name === 'Northwind Analytics'),
    ).toBe(false);

    const amplitudeSeats = company.seats.filter(
      (item) => item.subscriptionId === 'sub_amplitude',
    );
    expect(amplitudeSeats.length).toBeGreaterThan(0);
    for (const item of amplitudeSeats) {
      expect(usageFor(item.id)).toBeUndefined();
    }
  });

  it('adds six months of matched invoices for active monthly plans', () => {
    const invoices = company.spendRecords.filter((item) =>
      /^spend_sub_.+_\d{4}_\d{2}$/.test(item.id),
    );
    const billed = company.subscriptions.filter(
      (item) => item.status === 'active' && item.billingCycle === 'monthly',
    );

    // One month per plan, less Figma May, which spend_figma covers.
    expect(invoices).toHaveLength(billed.length * 6 - 1);
    expect(company.spendRecords).toHaveLength(invoices.length + 2);

    const months = new Set(
      invoices.map((item) => item.date.toISOString().slice(0, 7)),
    );
    expect([...months].sort()).toEqual([
      '2025-12',
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
    ]);

    for (const item of invoices) {
      const plan = subscription(item.matchedSubscriptionId);
      expect(plan).toBeDefined();
      expect(item.vendorName).toBe(tool(plan.toolId).name);
      expect(item.department).toBe(plan.department);
      expect(item.date < SEED_NOW).toBe(true);
    }

    const slack = company.spendRecords.find(
      (item) => item.id === 'spend_sub_slack_2026_01',
    );
    expect(slack.amount).toBe('175.00');
    expect(
      company.spendRecords.some(
        (item) => item.id === 'spend_sub_figma_2026_05',
      ),
    ).toBe(false);
    expect(
      invoices.some((item) =>
        ['sub_loom', 'sub_github'].includes(item.matchedSubscriptionId),
      ),
    ).toBe(false);
  });

  it('does not plant a second category overlap', () => {
    const departmentsByCategory = new Map();

    for (const item of company.subscriptions) {
      if (item.status !== 'active') continue;
      const category = tool(item.toolId).category;
      if (!departmentsByCategory.has(category)) {
        departmentsByCategory.set(category, new Set());
      }
      departmentsByCategory.get(category).add(item.department);
    }

    expect([...departmentsByCategory.get('project-management')].sort()).toEqual(
      ['Engineering', 'Marketing'],
    );

    for (const [category, departments] of departmentsByCategory) {
      if (category === 'project-management') continue;
      expect(departments.size).toBe(1);
    }
  });
});
