import axiosClient from './axiosClient'

const adminApi = {
  // Quản lý người dùng
  getUsers: (params) => axiosClient.get('/v1/admin/users', { params }),
  createUser: (data) => axiosClient.post('/v1/admin/users', data),
  updateUser: (id, data) => axiosClient.put(`/v1/admin/users/${id}`, data),
  resetUserPassword: (id) =>
    axiosClient.post(`/v1/admin/users/${id}/reset-password`),
  deleteUser: (id) => axiosClient.delete(`/v1/admin/users/${id}`),

  // Báo cáo tổng hợp
  getReports: (params) => axiosClient.get('/v1/admin/reports', { params }),
  exportReportsCsv: (params) =>
    axiosClient.get('/v1/admin/reports/export', {
      params,
      responseType: 'blob',
    }),
}

export default adminApi

