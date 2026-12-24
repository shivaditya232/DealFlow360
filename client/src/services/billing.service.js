import api from '../lib/api';

// Finance/Admin billing screen (server/src/routes/billing.routes.js).
export const billingService = {
  list: async () => (await api.get('/billing')).data,
  recordPayment: async (invoiceId, data) => (await api.post(`/billing/invoices/${invoiceId}/payments`, data)).data,
  cancelSubscription: async (id) => (await api.post(`/billing/subscriptions/${id}/cancel`)).data,
};

export default billingService;
