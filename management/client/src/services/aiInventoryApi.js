import api from './api';

export const aiInventoryApi = {
  health: () => api.get('/ai-inventory/health'),
  forecast: ({ horizon = 30, vertical, leadTimeDays = 7, refresh = false } = {}) =>
    api.get('/ai-inventory/forecast', {
      params: {
        horizon,
        ...(vertical ? { vertical } : {}),
        leadTimeDays,
        ...(refresh ? { refresh: '1' } : {}),
      },
    }),
};
