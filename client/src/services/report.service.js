import api from '../lib/api';

// The date pickers mean whole days where the user is, which the server can't
// know, so they are sent as exact instants.
function toParams({ dateFrom, dateTo, ...rest }) {
  const params = {
    ...rest,
    dateFrom: dateFrom && new Date(`${dateFrom}T00:00:00`).toISOString(),
    dateTo: dateTo && new Date(`${dateTo}T23:59:59.999`).toISOString(),
  };
  return Object.fromEntries(Object.entries(params).filter(([, v]) => v !== '' && v != null));
}

export const reportService = {
  /**
   * Fetches JSON report data for table display
   */
  getReportData: async (filters = {}) => {
    const res = await api.get('/reports/quotations', {
      params: { ...toParams(filters), format: 'json' },
    });
    return res.data?.data || [];
  },

  /**
   * Downloads a PDF or Excel report file
   */
  downloadReport: async (filters = {}, format = 'pdf') => {
    const response = await api.get('/reports/quotations', {
      params: { ...toParams(filters), format },
      responseType: 'blob',
    });

    const blob = new Blob([response.data], {
      type: format === 'pdf' ? 'application/pdf' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `dealflow360-report-${Date.now()}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

export default reportService;
