import axiosClient from './axiosClient'

export const announcementApi = {
  getUnreadCount: () => axiosClient.get('/v1/announcements/unread-count'),

  getInbox: (params) => axiosClient.get('/v1/announcements/inbox', { params }),

  getSent: (params) => axiosClient.get('/v1/announcements/sent', { params }),

  getAudienceOptions: (params) =>
    axiosClient.get('/v1/announcements/audience-options', { params }),

  createAnnouncement: (data) => axiosClient.post('/v1/announcements', data),

  updateAnnouncement: (id, data) => axiosClient.patch(`/v1/announcements/${id}`, data),

  recallAnnouncement: (id) => axiosClient.delete(`/v1/announcements/${id}`),

  getDetail: (id) => axiosClient.get(`/v1/announcements/${id}`),

  markAsRead: (id) => axiosClient.patch(`/v1/announcements/${id}/read`),

  getRecipients: (id, params) =>
    axiosClient.get(`/v1/announcements/${id}/recipients`, { params }),

  uploadAttachment: (file, onUploadProgress) => {
    const formData = new FormData()
    formData.append('file', file)
    return axiosClient.post('/v1/upload/announcement', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    })
  },
}

export default announcementApi

