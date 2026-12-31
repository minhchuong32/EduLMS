import axiosClient from './axiosClient'

export const gradeLockApi = {
  /**
   * Lấy danh sách cấu hình khóa nhập điểm
   * @param {Object} params - { semester, gradeType }
   */
  getGradeLocks: (params) => axiosClient.get('/v1/grade-locks', { params }),
  getEffectiveLocks: (params) => axiosClient.get('/v1/grade-locks/effective', { params }),

  /**
   * Admin tạo/cập nhật cấu hình khóa nhập điểm
   * @param {Object} data - { semester, gradeType, isLocked, lockAt, unlockAt, note }
   */
  upsertGradeLock: (data) => axiosClient.put('/v1/grade-locks', data),
}

export default gradeLockApi
