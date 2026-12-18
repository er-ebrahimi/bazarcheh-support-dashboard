export const NOW_ISO = '2026-08-22T08:00:00Z';

export const ATTENTION = [
  {
    message_id: 'M-OLD',
    received_at: '2026-08-17T05:30:00Z',
    answered_at: null,
    subject: 'Login broken',
    body: 'I cannot log in, the password reset link does not work',
    customer_id: 'C5',
    order_ref: null,
    category: 'account',
    business_minutes_left: -1470,
  },
  {
    message_id: 'M-DUP-1',
    received_at: '2026-08-17T05:45:00Z',
    answered_at: null,
    subject: 'Payment issue',
    body: 'سلام، می‌خواهم پرداخت من بررسی شود',
    customer_id: 'C9',
    order_ref: null,
    category: 'payment',
    business_minutes_left: -1455,
  },
  {
    message_id: 'M-THURSDAY',
    received_at: '2026-08-20T12:30:00Z',
    answered_at: null,
    subject: 'Card charged',
    body: 'My card was charged twice yesterday',
    customer_id: 'C3',
    order_ref: null,
    category: 'payment',
    business_minutes_left: -30,
  },
  {
    message_id: 'M-EXACT',
    received_at: '2026-08-22T06:00:00Z',
    answered_at: null,
    subject: 'Charged twice',
    body: 'I was charged twice for my order',
    customer_id: 'C1',
    order_ref: 'BZ-48219',
    category: 'payment',
    business_minutes_left: 0,
  },
  {
    message_id: 'M-ALMOST',
    received_at: '2026-08-22T06:01:00Z',
    answered_at: null,
    subject: 'Parcel missing',
    body: 'The parcel never arrived and nobody answered',
    customer_id: 'C2',
    order_ref: null,
    category: 'delivery',
    business_minutes_left: 1,
  },
];

export const MESSAGES = ATTENTION.map((a) => ({
  ...a,
  is_urgent: a.business_minutes_left <= 0,
  duplicate_of: null,
  channel: 'email',
  severity: 'high',
  severity_hint: 'high',
}));

export const ANALYZE_RESULT = {
  total_unique_messages: 19,
  category_counts: {
    delivery: 3,
    payment: 6,
    refund: 2,
    product_quality: 0,
    account: 2,
    other: 6,
  },
  urgent_message_ids: ['M-DUP-1', 'M-EXACT', 'M-OLD', 'M-THURSDAY'],
  messages: MESSAGES,
  attention: ATTENTION,
};
