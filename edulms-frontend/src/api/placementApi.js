import axiosClient from './axiosClient'

export const placementApi = {
  downloadTemplate: () =>
    axiosClient.get('/v1/placements/template', { responseType: 'blob' }),

  listBatches: (params) => axiosClient.get('/v1/placements', { params }),

  createBatch: (data) => axiosClient.post('/v1/placements', data),

  getBatchDetail: (id, params) => axiosClient.get(`/v1/placements/${id}`, { params }),

  updateBatch: (id, data) => axiosClient.patch(`/v1/placements/${id}`, data),

  deleteBatch: (id) => axiosClient.delete(`/v1/placements/${id}`),

  previewImport: (id, file) => {
    const formData = new FormData()
    formData.append('file', file)
    return axiosClient.post(`/v1/placements/${id}/preview-import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  },

  importStudents: (id, file, mapping, replaceExisting = true) => {
    const formData = new FormData()
    formData.append('file', file)
    if (mapping) {
      formData.append('mapping', JSON.stringify(mapping))
    }
    formData.append('replaceExisting', String(replaceExisting))
    return axiosClient.post(`/v1/placements/${id}/import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 60000,
    })
  },

  arrangeBatch: (id, data = {}) => axiosClient.post(`/v1/placements/${id}/arrange`, data),

  updateDetail: (id, detailId, data) =>
    axiosClient.patch(`/v1/placements/${id}/details/${detailId}`, data),

  applyBatch: (id, data = {}) =>
    axiosClient.post(`/v1/placements/${id}/apply`, data, { timeout: 120000 }),

  exportBatch: (id) =>
    axiosClient.get(`/v1/placements/${id}/export`, { responseType: 'blob' }),
}

export default placementApi

