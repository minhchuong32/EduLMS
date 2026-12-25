import { describe, it, expect, vi, beforeEach } from 'vitest'
import axiosClient from '@/api/axiosClient'
import placementApi from '@/api/placementApi'

vi.mock('@/api/axiosClient', () => ({
  default: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}))

describe('placementApi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('gọi đúng endpoint cho các thao tác CRUD, arrange, updateDetail, apply, template và export', async () => {
    await placementApi.downloadTemplate()
    expect(axiosClient.get).toHaveBeenCalledWith('/v1/placements/template', { responseType: 'blob' })

    await placementApi.listBatches({ page: 1 })
    expect(axiosClient.get).toHaveBeenCalledWith('/v1/placements', { params: { page: 1 } })

    await placementApi.createBatch({ name: 'Đợt 1' })
    expect(axiosClient.post).toHaveBeenCalledWith('/v1/placements', { name: 'Đợt 1' })

    await placementApi.getBatchDetail('b1', { className: '10A1' })
    expect(axiosClient.get).toHaveBeenCalledWith('/v1/placements/b1', {
      params: { className: '10A1' },
    })

    await placementApi.updateBatch('b1', { name: 'Đợt 1 sửa' })
    expect(axiosClient.patch).toHaveBeenCalledWith('/v1/placements/b1', { name: 'Đợt 1 sửa' })

    await placementApi.deleteBatch('b1')
    expect(axiosClient.delete).toHaveBeenCalledWith('/v1/placements/b1')

    await placementApi.arrangeBatch('b1', { seed: 123 })
    expect(axiosClient.post).toHaveBeenCalledWith('/v1/placements/b1/arrange', { seed: 123 })

    await placementApi.updateDetail('b1', 'd1', { isLocked: true })
    expect(axiosClient.patch).toHaveBeenCalledWith('/v1/placements/b1/details/d1', {
      isLocked: true,
    })

    await placementApi.applyBatch('b1', { ignoreUnassigned: true })
    expect(axiosClient.post).toHaveBeenCalledWith(
      '/v1/placements/b1/apply',
      { ignoreUnassigned: true },
      { timeout: 120000 }
    )

    await placementApi.exportBatch('b1')
    expect(axiosClient.get).toHaveBeenCalledWith('/v1/placements/b1/export', {
      responseType: 'blob',
    })
  })

  it('gửi FormData đúng chuẩn cho previewImport và importStudents', async () => {
    const file = new File(['abc'], 'sample.xlsx')
    await placementApi.previewImport('b1', file)
    expect(axiosClient.post).toHaveBeenCalledWith(
      '/v1/placements/b1/preview-import',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    )

    await placementApi.importStudents('b1', file, { examCode: 'SBD' }, false)
    expect(axiosClient.post).toHaveBeenCalledWith(
      '/v1/placements/b1/import',
      expect.any(FormData),
      expect.objectContaining({ headers: { 'Content-Type': 'multipart/form-data' } })
    )
  })
})

