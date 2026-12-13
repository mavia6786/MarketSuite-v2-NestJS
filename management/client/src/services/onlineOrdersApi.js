import api from './api';

export const onlineOrdersApi = {
  getOrders: (params) => api.get('/online-orders', { params }),
  getOrder: (id) => api.get(`/online-orders/${id}`),
  // delivery = { riderName, riderPhone, courier, trackingNumber, expectedDeliveryDate } (optional, usually sent with "Shipped")
  updateStatus: (id, status, note, delivery) => api.patch(`/online-orders/${id}/status`, { status, note, ...(delivery ? { delivery } : {}) }),
  updateDelivery: (id, delivery) => api.patch(`/online-orders/${id}/delivery`, delivery),
};
