const INACTIVE_AFTER_DAYS = 60;
const DUE_WITHIN_DAYS = 30;

const FLAG_TYPES = [
  'INACTIVE_SEAT',
  'UNKNOWN_USAGE',
  'RENEWAL_SOON',
  'TRIAL_ENDING',
  'REDUNDANT_TOOLS',
  'SHADOW_IT',
];

const FLAG_STATUSES = ['open', 'resolved', 'dismissed'];
const SEAT_STATUSES = ['inactive', 'unknown', 'active'];

module.exports = {
  INACTIVE_AFTER_DAYS,
  DUE_WITHIN_DAYS,
  FLAG_TYPES,
  FLAG_STATUSES,
  SEAT_STATUSES,
};
