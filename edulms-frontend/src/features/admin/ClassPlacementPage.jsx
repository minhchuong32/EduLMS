import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Lock,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Unlock,
  Upload,
  Users,
} from 'lucide-react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js'
import { Bar } from 'react-chartjs-2'
import placementApi from '@/api/placementApi'
import LoadingSpinner from '@/components/common/LoadingSpinner'
import AdminPagination from '@/components/admin/AdminPagination'

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend)

const STEPS = [
  { id: 1, title: '1. Khai báo đợt & lớp' },
  { id: 2, title: '2. Nhập file & ánh xạ' },
  { id: 3, title: '3. Xếp lớp & tinh chỉnh' },
  { id: 4, title: '4. Áp dụng & xuất file' },
]

const STATUS_BADGE = {
  draft: { label: 'Bản nháp', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  arranged: { label: 'Đã xếp lớp', className: 'bg-amber-50 text-amber-800 border-amber-300' },
  applied: { label: 'Đã áp dụng', className: 'bg-emerald-50 text-emerald-800 border-emerald-300' },
}

const MAPPING_FIELDS = [
  { key: 'examCode', label: 'Số báo danh *' },
  { key: 'fullName', label: 'Họ và tên' },
  { key: 'lastName', label: 'Họ đệm (nếu tách cột)' },
  { key: 'firstName', label: 'Tên (nếu tách cột)' },
  { key: 'dateOfBirth', label: 'Ngày sinh' },
  { key: 'gender', label: 'Giới tính' },
  { key: 'totalScore', label: 'Tổng điểm xét tuyển' },
  { key: 'scoreMath', label: 'Điểm Toán (tùy chọn)' },
  { key: 'scoreLiterature', label: 'Điểm Văn (tùy chọn)' },
  { key: 'scoreEnglish', label: 'Điểm Anh (tùy chọn)' },
  { key: 'wish1', label: 'Nguyện vọng 1 *' },
  { key: 'wish2', label: 'Nguyện vọng 2' },
  { key: 'wish3', label: 'Nguyện vọng 3' },
  { key: 'pinnedClass', label: 'Ghim lớp' },
  { key: 'note', label: 'Ghi chú' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Số điện thoại' },
]

const DEFAULT_PLANNED_CLASSES = [
  { name: '10A1', combination: 'KHTN', capacity: 40, room: 'P101' },
  { name: '10A2', combination: 'KHTN', capacity: 40, room: 'P102' },
  { name: '10A3', combination: 'KHXH', capacity: 40, room: 'P103' },
  { name: '10A4', combination: 'CN', capacity: 40, room: 'P104' },
]

const getErrMsg = (err, fallback) =>
  err?.message || err?.response?.data?.message || fallback

const triggerBlobDownload = (blobData, fileName) => {
  const url = window.URL.createObjectURL(new Blob([blobData]))
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.URL.revokeObjectURL(url)
}

export const ClassPlacementPage = () => {
  const fileInputRef = useRef(null)

  // Danh sách đợt & đợt đang chọn
  const [batches, setBatches] = useState([])
  const [loadingList, setLoadingList] = useState(true)
  const [listError, setListError] = useState('')
  const [activeBatchId, setActiveBatchId] = useState('')
  const [batchDetail, setBatchDetail] = useState(null)
  const [loadingDetail, setLoadingDetail] = useState(false)

  // Wizard step (1..4)
  const [step, setStep] = useState(1)
  const [alert, setAlert] = useState(null)

  // Bước 1: Form đợt & lớp dự kiến
  const [formName, setFormName] = useState('Đợt xếp lớp Khối 10 năm học 2026-2027')
  const [formYear, setFormYear] = useState('2026-2027')
  const [formGrade, setFormGrade] = useState(10)
  const [formSeed, setFormSeed] = useState(202601)
  const [formPlannedClasses, setFormPlannedClasses] = useState(DEFAULT_PLANNED_CLASSES)
  const [savingBatch, setSavingBatch] = useState(false)

  // Bước 2: Upload & Mapping
  const [selectedFile, setSelectedFile] = useState(null)
  const [previewData, setPreviewData] = useState(null)
  const [columnMapping, setColumnMapping] = useState({})
  const [previewing, setPreviewing] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importReport, setImportReport] = useState(null)

  // Bước 3: Arrange & Manual edits
  const [arranging, setArranging] = useState(false)
  const [classFilter, setClassFilter] = useState('ALL')
  const [updatingDetailId, setUpdatingDetailId] = useState('')
  const [detailPage, setDetailPage] = useState(1)
  const [detailPageSize, setDetailPageSize] = useState(15)
  const [errorPage, setErrorPage] = useState(1)

  // Bước 4: Apply & Credentials
  const [ignoreUnassigned, setIgnoreUnassigned] = useState(false)
  const [applying, setApplying] = useState(false)
  const [applyReport, setApplyReport] = useState(null)
  const [exporting, setExporting] = useState(false)

  const showAlert = useCallback((message, type = 'success') => {
    setAlert({ message, type })
  }, [])

  const loadBatches = useCallback(async () => {
    try {
      setLoadingList(true)
      setListError('')
      const res = await placementApi.listBatches({ limit: 50 })
      const payload = res?.data ?? res
      const list = Array.isArray(payload?.batches) ? payload.batches : []
      setBatches(list)
    } catch (err) {
      setListError(getErrMsg(err, 'Không thể tải danh sách đợt xếp lớp.'))
    } finally {
      setLoadingList(false)
    }
  }, [])

  const loadBatchDetail = useCallback(async (id) => {
    if (!id) {
      setBatchDetail(null)
      return
    }
    try {
      setLoadingDetail(true)
      const res = await placementApi.getBatchDetail(id)
      const payload = res?.data ?? res
      setBatchDetail(payload)
      if (payload?.batch) {
        setFormName(payload.batch.name || '')
        setFormYear(payload.batch.academicYear || '2026-2027')
        setFormGrade(payload.batch.gradeLevel || 10)
        setFormSeed(payload.batch.seed || 202601)
        setFormPlannedClasses(
          payload.batch.plannedClasses?.length
            ? payload.batch.plannedClasses.map((c) => ({
                name: c.name,
                combination: c.combination,
                capacity: c.capacity,
                room: c.room || '',
              }))
            : DEFAULT_PLANNED_CLASSES
        )
      }
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể tải chi tiết đợt xếp lớp.'), 'error')
    } finally {
      setLoadingDetail(false)
    }
  }, [showAlert])

  useEffect(() => {
    let active = true
    placementApi
      .listBatches({ limit: 50 })
      .then((res) => {
        if (!active) return
        const payload = res?.data ?? res
        setBatches(Array.isArray(payload?.batches) ? payload.batches : [])
        setListError('')
      })
      .catch((err) => {
        if (!active) return
        setListError(getErrMsg(err, 'Không thể tải danh sách đợt xếp lớp.'))
      })
      .finally(() => {
        if (active) setLoadingList(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSelectBatch = (id) => {
    setActiveBatchId(id)
    setPreviewData(null)
    setSelectedFile(null)
    setImportReport(null)
    setApplyReport(null)
    setAlert(null)
    if (id) {
      loadBatchDetail(id)
    } else {
      setBatchDetail(null)
      setFormName('Đợt xếp lớp Khối 10 năm học 2026-2027')
      setFormYear('2026-2027')
      setFormGrade(10)
      setFormSeed(202601)
      setFormPlannedClasses(DEFAULT_PLANNED_CLASSES)
      setStep(1)
    }
  }

  const batch = batchDetail?.batch || null
  const details = useMemo(() => batchDetail?.details || [], [batchDetail])
  const stats = batchDetail?.stats || null
  const isApplied = batch?.status === 'applied'

  // Bước 1: Tạo mới hoặc cập nhật đợt
  const handleSaveBatch = async (e) => {
    e.preventDefault()
    if (!formName.trim() || !formYear.trim()) {
      showAlert('Vui lòng nhập đầy đủ Tên đợt và Năm học.', 'error')
      return
    }
    if (formPlannedClasses.length === 0) {
      showAlert('Vui lòng khai báo ít nhất 1 lớp dự kiến.', 'error')
      return
    }

    try {
      setSavingBatch(true)
      setAlert(null)
      const payload = {
        name: formName.trim(),
        academicYear: formYear.trim(),
        gradeLevel: Number(formGrade),
        seed: Number(formSeed) || 202601,
        plannedClasses: formPlannedClasses.map((c) => ({
          name: String(c.name).trim(),
          combination: String(c.combination).trim().toUpperCase(),
          capacity: Number(c.capacity) || 40,
          room: String(c.room || '').trim(),
        })),
      }

      let savedId = activeBatchId
      if (activeBatchId) {
        await placementApi.updateBatch(activeBatchId, payload)
        showAlert('Đã cập nhật thông tin đợt xếp lớp.')
      } else {
        const res = await placementApi.createBatch(payload)
        const created = res?.data ?? res
        savedId = created?._id || ''
        setActiveBatchId(savedId)
        showAlert('Đã tạo đợt xếp lớp mới thành công!')
      }
      await loadBatches()
      if (savedId) {
        await loadBatchDetail(savedId)
        setStep(2)
      }
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể lưu đợt xếp lớp.'), 'error')
    } finally {
      setSavingBatch(false)
    }
  }

  const handleDeleteBatch = async () => {
    if (!activeBatchId || isApplied) return
    if (!window.confirm('Bạn có chắc muốn xóa đợt xếp lớp này không?')) return
    try {
      await placementApi.deleteBatch(activeBatchId)
      showAlert('Đã xóa đợt xếp lớp.')
      handleSelectBatch('')
      await loadBatches()
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể xóa đợt xếp lớp.'), 'error')
    }
  }

  // Bước 2: Tải mẫu, xem trước ánh xạ & nhập file
  const handleDownloadTemplate = async () => {
    try {
      const blob = await placementApi.downloadTemplate()
      triggerBlobDownload(blob, 'mau_dot_xep_lop.xlsx')
    } catch (err) {
      showAlert(getErrMsg(err, 'Không tải được file mẫu.'), 'error')
    }
  }

  const handleFileChange = async (file) => {
    setSelectedFile(file || null)
    setPreviewData(null)
    setImportReport(null)
    setAlert(null)
    if (!file || !activeBatchId) return

    const ext = file.name.split('.').pop()?.toLowerCase()
    if (!['xlsx', 'csv'].includes(ext)) {
      showAlert('Chỉ hỗ trợ file Excel (.xlsx) hoặc CSV (.csv).', 'error')
      setSelectedFile(null)
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      showAlert('File vượt quá giới hạn tối đa 5MB.', 'error')
      setSelectedFile(null)
      return
    }

    try {
      setPreviewing(true)
      const res = await placementApi.previewImport(activeBatchId, file)
      const data = res?.data ?? res
      setPreviewData(data)
      setColumnMapping(data?.suggestedMapping || {})
    } catch (err) {
      showAlert(getErrMsg(err, 'Không đọc được xem trước file.'), 'error')
    } finally {
      setPreviewing(false)
    }
  }

  const handleImportFile = async () => {
    if (!activeBatchId || !selectedFile) return
    try {
      setImporting(true)
      setAlert(null)
      const res = await placementApi.importStudents(activeBatchId, selectedFile, columnMapping, true)
      const data = res?.data ?? res
      setImportReport(data)
      showAlert(
        `Đã nhập ${data?.importedCount ?? 0}/${data?.totalRows ?? 0} học sinh hợp lệ.`,
        data?.errorCount > 0 ? 'warning' : 'success'
      )
      await loadBatchDetail(activeBatchId)
      await loadBatches()
    } catch (err) {
      showAlert(getErrMsg(err, 'Nhập dữ liệu học sinh thất bại.'), 'error')
    } finally {
      setImporting(false)
    }
  }

  // Bước 3: Chạy thuật toán & chỉnh tay / ghim
  const handleArrange = async () => {
    if (!activeBatchId) return
    try {
      setArranging(true)
      setAlert(null)
      const res = await placementApi.arrangeBatch(activeBatchId, { seed: Number(formSeed) || undefined })
      const payload = res?.data ?? res
      setBatchDetail(payload)
      showAlert('Đã chạy thuật toán xếp lớp thành công!')
      await loadBatches()
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể chạy thuật toán xếp lớp.'), 'error')
    } finally {
      setArranging(false)
    }
  }

  const handleManualUpdateDetail = async (detail, changes) => {
    if (!activeBatchId || isApplied) return
    try {
      setUpdatingDetailId(detail._id)
      const res = await placementApi.updateDetail(activeBatchId, detail._id, changes)
      const data = res?.data ?? res
      setBatchDetail((prev) => {
        if (!prev) return prev
        return {
          ...prev,
          stats: data?.stats || prev.stats,
          details: (prev.details || []).map((item) =>
            item._id === detail._id ? { ...item, ...(data?.detail || changes) } : item
          ),
        }
      })
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể cập nhật học sinh.'), 'error')
    } finally {
      setUpdatingDetailId('')
    }
  }

  // Bước 4: Áp dụng chính thức & xuất file
  const handleApplyBatch = async () => {
    if (!activeBatchId) return
    try {
      setApplying(true)
      setAlert(null)
      const res = await placementApi.applyBatch(activeBatchId, { ignoreUnassigned })
      const data = res?.data ?? res
      setApplyReport(data)
      if (data?.batchStatus) {
        setBatchDetail((prev) =>
          prev?.batch ? { ...prev, batch: { ...prev.batch, status: data.batchStatus } } : prev
        )
      }
      showAlert(
        res?.message ||
          `Áp dụng thành công ${data?.newlyApplied ?? 0} học sinh (${data?.failedCount ?? 0} lỗi).`,
        data?.failedCount > 0 ? 'warning' : 'success'
      )
      await loadBatchDetail(activeBatchId)
      await loadBatches()
    } catch (err) {
      showAlert(getErrMsg(err, 'Áp dụng đợt xếp lớp thất bại.'), 'error')
    } finally {
      setApplying(false)
    }
  }

  const handleExportExcel = async () => {
    if (!activeBatchId) return
    try {
      setExporting(true)
      const blob = await placementApi.exportBatch(activeBatchId)
      const suffix = isApplied ? 'chinh_thuc' : 'ban_nhap'
      triggerBlobDownload(blob, `xep_lop_${batch?.academicYear || 'moi'}_${suffix}.xlsx`)
    } catch (err) {
      showAlert(getErrMsg(err, 'Không thể xuất file Excel.'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const handleDownloadCredentialsCsv = () => {
    const creds = applyReport?.temporaryCredentials || []
    if (creds.length === 0) return
    const header = ['SoBaoDanh', 'HoTen', 'Lop', 'Email', 'MatKhauTam']
    const rows = creds.map((c) => [
      `"${c.examCode}"`,
      `"${String(c.fullName).replace(/"/g, '""')}"`,
      `"${c.className}"`,
      `"${c.email}"`,
      `"${c.temporaryPassword}"`,
    ])
    const csv = '\uFEFF' + [header.join(','), ...rows.map((r) => r.join(','))].join('\n')
    triggerBlobDownload(csv, `mat_khau_tam_${batch?.academicYear || 'xep_lop'}.csv`)
  }

  const filteredDetails = useMemo(() => {
    if (classFilter === 'ALL') return details
    if (classFilter === '__UNASSIGNED__') return details.filter((d) => !d.assignedClassName)
    return details.filter((d) => d.assignedClassName === classFilter)
  }, [details, classFilter])

  const scoreChartData = useMemo(() => {
    const dist = stats?.scoreDistribution || []
    return {
      labels: dist.map((b) => b.label),
      datasets: [
        {
          label: 'Số học sinh',
          data: dist.map((b) => b.count),
          backgroundColor: 'rgba(37, 99, 235, 0.75)',
          borderRadius: 6,
        },
      ],
    }
  }, [stats])

  return (
    <div className="space-y-6 w-full">
      {/* Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-800 flex items-center gap-2">
              <Layers className="w-6 h-6 text-blue-600 shrink-0" />
              Đợt xếp lớp học sinh mới
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Nhập danh sách trúng tuyển, xếp lớp tự động theo nguyện vọng – phổ điểm – giới tính và áp dụng chính thức.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleSelectBatch('')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4" />
              Tạo đợt mới
            </button>
            <Link
              to="/admin/class-students"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200"
            >
              <Users className="w-4 h-4" />
              Chuyển lớp lẻ
            </Link>
          </div>
        </div>

        {/* Chọn đợt hiện có */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-3 border-t border-slate-100">
          <label htmlFor="batch-selector" className="text-xs font-semibold text-slate-600 shrink-0">
            Đợt đang làm việc:
          </label>
          {loadingList ? (
            <span className="text-xs text-slate-500">Đang tải danh sách đợt...</span>
          ) : listError ? (
            <span role="alert" className="text-xs text-rose-600 font-medium">
              {listError}
            </span>
          ) : (
            <select
              id="batch-selector"
              value={activeBatchId}
              onChange={(e) => handleSelectBatch(e.target.value)}
              className="flex-1 min-w-0 px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl"
            >
              <option value="">-- Tạo đợt xếp lớp mới --</option>
              {batches.map((b) => (
                <option key={b._id} value={b._id}>
                  {b.name} ({b.academicYear} · Khối {b.gradeLevel} · {b.studentCount || 0} HS ·{' '}
                  {STATUS_BADGE[b.status]?.label || b.status})
                </option>
              ))}
            </select>
          )}
          {batch && (
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border self-start sm:self-auto ${
                STATUS_BADGE[batch.status]?.className || ''
              }`}
            >
              {STATUS_BADGE[batch.status]?.label || batch.status}
            </span>
          )}
        </div>

        {/* Thanh 4 bước Wizard */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 pt-2">
          {STEPS.map((s) => {
            const disabled = s.id > 1 && !activeBatchId
            const active = step === s.id
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => setStep(s.id)}
                className={`px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold text-left border transition-colors ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : disabled
                      ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {s.title}
              </button>
            )
          })}
        </div>
      </div>

      {/* Alert Banner */}
      {alert && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-sm ${
            alert.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-800'
              : alert.type === 'warning'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
          }`}
        >
          {alert.type === 'error' ? (
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          )}
          <span className="flex-1">{alert.message}</span>
        </div>
      )}

      {loadingDetail ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner text="Đang tải dữ liệu đợt xếp lớp..." />
        </div>
      ) : (
        <>
          {/* ==================== BƯỚC 1: KHAI BÁO ĐỢT & LỚP DỰ KIẾN ==================== */}
          {step === 1 && (
            <form
              onSubmit={handleSaveBatch}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-5"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="placement-name" className="block text-xs font-semibold text-slate-700 mb-1">
                    Tên đợt xếp lớp *
                  </label>
                  <input
                    id="placement-name"
                    type="text"
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    disabled={isApplied}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="placement-year" className="block text-xs font-semibold text-slate-700 mb-1">
                    Năm học *
                  </label>
                  <input
                    id="placement-year"
                    type="text"
                    value={formYear}
                    onChange={(e) => setFormYear(e.target.value)}
                    disabled={isApplied}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="placement-grade" className="block text-xs font-semibold text-slate-700 mb-1">
                      Khối
                    </label>
                    <select
                      id="placement-grade"
                      value={formGrade}
                      onChange={(e) => setFormGrade(Number(e.target.value))}
                      disabled={isApplied}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    >
                      <option value={10}>Khối 10</option>
                      <option value={11}>Khối 11</option>
                      <option value={12}>Khối 12</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="placement-seed" className="block text-xs font-semibold text-slate-700 mb-1">
                      Seed
                    </label>
                    <input
                      id="placement-seed"
                      type="number"
                      value={formSeed}
                      onChange={(e) => setFormSeed(Number(e.target.value))}
                      disabled={isApplied}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                    />
                  </div>
                </div>
              </div>

              {/* Danh sách lớp dự kiến */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-800">Danh sách lớp dự kiến</h2>
                  {!isApplied && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormPlannedClasses((prev) => [
                          ...prev,
                          { name: `${formGrade}A${prev.length + 1}`, combination: 'KHTN', capacity: 40, room: '' },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Thêm lớp
                    </button>
                  )}
                </div>

                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs sm:text-sm">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="px-3 py-2 text-left">Tên lớp</th>
                        <th className="px-3 py-2 text-left">Tổ hợp môn</th>
                        <th className="px-3 py-2 text-left">Sĩ số tối đa</th>
                        <th className="px-3 py-2 text-left">Phòng</th>
                        {!isApplied && <th className="px-3 py-2 w-12" />}
                      </tr>
                    </thead>
                    <tbody>
                      {formPlannedClasses.map((cls, idx) => (
                        <tr key={idx} className="border-t border-slate-100">
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={cls.name}
                              disabled={isApplied}
                              onChange={(e) =>
                                setFormPlannedClasses((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                                )
                              }
                              className="w-24 px-2 py-1 border border-slate-300 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={cls.combination}
                              disabled={isApplied}
                              onChange={(e) =>
                                setFormPlannedClasses((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, combination: e.target.value.toUpperCase() } : item
                                  )
                                )
                              }
                              className="w-24 px-2 py-1 border border-slate-300 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="number"
                              min={1}
                              max={60}
                              value={cls.capacity}
                              disabled={isApplied}
                              onChange={(e) =>
                                setFormPlannedClasses((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, capacity: Number(e.target.value) } : item
                                  )
                                )
                              }
                              className="w-20 px-2 py-1 border border-slate-300 rounded-lg"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={cls.room || ''}
                              disabled={isApplied}
                              onChange={(e) =>
                                setFormPlannedClasses((prev) =>
                                  prev.map((item, i) => (i === idx ? { ...item, room: e.target.value } : item))
                                )
                              }
                              className="w-24 px-2 py-1 border border-slate-300 rounded-lg"
                            />
                          </td>
                          {!isApplied && (
                            <td className="px-3 py-2">
                              <button
                                type="button"
                                aria-label={`Xóa lớp ${cls.name}`}
                                onClick={() =>
                                  setFormPlannedClasses((prev) => prev.filter((_, i) => i !== idx))
                                }
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                {activeBatchId && !isApplied ? (
                  <button
                    type="button"
                    onClick={handleDeleteBatch}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 rounded-xl"
                  >
                    <Trash2 className="w-4 h-4" />
                    Xóa đợt
                  </button>
                ) : (
                  <div />
                )}
                {!isApplied && (
                  <button
                    type="submit"
                    disabled={savingBatch}
                    className="px-4 py-2.5 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-60"
                  >
                    {savingBatch
                      ? 'Đang lưu...'
                      : activeBatchId
                        ? 'Lưu & sang Bước 2'
                        : 'Tạo đợt & sang Bước 2'}
                  </button>
                )}
              </div>
            </form>
          )}

          {/* ==================== BƯỚC 2: NHẬP EXCEL / CSV & ÁNH XẠ CỘT ==================== */}
          {step === 2 && batch && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-800">Nhập danh sách học sinh trúng tuyển</h2>
                  <p className="text-xs text-slate-500">
                    Hỗ trợ file mẫu chuẩn (.xlsx) hoặc file xuất từ Sở GD&ĐT (.xlsx / .csv ≤ 5MB, ≤ 2000 dòng).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  Tải file Excel mẫu
                </button>
              </div>

              {!isApplied && (
                <div className="border-2 border-dashed border-slate-300 rounded-xl p-5 text-center bg-slate-50">
                  <Upload className="w-7 h-7 text-slate-400 mx-auto mb-2" />
                  <p className="text-sm text-slate-700 font-medium">
                    {selectedFile ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)` : 'Chọn file .xlsx hoặc .csv để kiểm tra và ánh xạ cột'}
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 px-3.5 py-1.5 text-xs sm:text-sm font-semibold bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                  >
                    Chọn file từ máy
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx,.csv"
                    data-testid="placement-file-input"
                    className="hidden"
                    onChange={(e) => {
                      handleFileChange(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                </div>
              )}

              {previewing && <LoadingSpinner text="Đang đọc tiêu đề và gợi ý ánh xạ cột..." />}

              {previewData && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-slate-800">
                      Ánh xạ cột nhanh ({previewData.totalRows} dòng dữ liệu)
                    </h3>
                    <button
                      type="button"
                      onClick={handleImportFile}
                      disabled={importing}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-60"
                    >
                      <FileSpreadsheet className="w-4 h-4" />
                      {importing ? 'Đang nhập...' : 'Xác nhận nhập vào đợt'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {MAPPING_FIELDS.map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`map-${field.key}`}
                          className="block text-xs font-medium text-slate-600 mb-1"
                        >
                          {field.label}
                        </label>
                        <select
                          id={`map-${field.key}`}
                          value={columnMapping[field.key] || ''}
                          onChange={(e) =>
                            setColumnMapping((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="w-full px-2.5 py-1.5 text-xs sm:text-sm bg-white border border-slate-300 rounded-lg"
                        >
                          <option value="">-- Không dùng --</option>
                          {(previewData.headers || []).map((h) => (
                            <option key={h} value={h}>
                              {h}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bảng kết quả kiểm tra / lỗi sau khi import */}
              {importReport && (
                <div className="space-y-3 pt-2 border-t border-slate-100">
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-3 rounded-xl border border-slate-200">
                      <p className="text-xs text-slate-500">Tổng dòng</p>
                      <p className="text-lg font-bold text-slate-800">{importReport.totalRows}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                      <p className="text-xs text-emerald-700">Đã nhập hợp lệ</p>
                      <p className="text-lg font-bold text-emerald-700">{importReport.importedCount}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-rose-200 bg-rose-50/50">
                      <p className="text-xs text-rose-700">Dòng lỗi</p>
                      <p className="text-lg font-bold text-rose-700">{importReport.errorCount}</p>
                    </div>
                  </div>

                  {importReport.errors?.length > 0 && (
                    <div className="overflow-x-auto border border-rose-200 rounded-xl">
                      <table className="w-full text-xs">
                        <thead className="bg-rose-50 text-rose-800">
                          <tr>
                            <th className="px-3 py-2 text-left">Dòng</th>
                            <th className="px-3 py-2 text-left">SBD</th>
                            <th className="px-3 py-2 text-left">Họ tên</th>
                            <th className="px-3 py-2 text-left">Lý do lỗi</th>
                          </tr>
                        </thead>
                        <tbody>
                          {importReport.errors
                            .slice((errorPage - 1) * 15, errorPage * 15)
                            .map((e) => (
                              <tr key={e.row} className="border-t border-rose-100">
                                <td className="px-3 py-2 font-semibold">{e.row}</td>
                                <td className="px-3 py-2">{e.examCode || '—'}</td>
                                <td className="px-3 py-2">{e.fullName || '—'}</td>
                                <td className="px-3 py-2 text-rose-700">{e.messages.join('; ')}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                      <AdminPagination
                        page={errorPage}
                        total={importReport.errors.length}
                        pageSize={15}
                        onPageChange={setErrorPage}
                        itemLabel="dòng lỗi"
                      />
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-between items-center pt-2">
                <span className="text-xs text-slate-500">
                  Hiện có <strong>{details.length}</strong> học sinh trong đợt.
                </span>
                <button
                  type="button"
                  disabled={details.length === 0}
                  onClick={() => setStep(3)}
                  className="px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50"
                >
                  Sang Bước 3: Xếp lớp
                </button>
              </div>
            </div>
          )}

          {/* ==================== BƯỚC 3: CHẠY XẾP LỚP, THỐNG KÊ, CHỈNH TAY & GHIM ==================== */}
          {step === 3 && batch && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-bold text-slate-800">Kết quả xếp lớp & Thống kê</h2>
                    <p className="text-xs text-slate-500">
                      Ưu tiên: NV1 → NV2 → NV3 · Rải điểm kiểu rắn · Cân bằng Nam/Nữ · Giữ nguyên HS đã khóa.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {!isApplied && (
                      <button
                        type="button"
                        onClick={handleArrange}
                        disabled={arranging || details.length === 0}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-60"
                      >
                        {arranging ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        {batch.status === 'arranged' ? 'Chạy lại (HS chưa khóa)' : 'Chạy xếp lớp tự động'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setStep(4)}
                      disabled={batch.status === 'draft'}
                      className="px-4 py-2 text-sm font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Sang Bước 4: Áp dụng
                    </button>
                  </div>
                </div>

                {/* Bảng thống kê từng lớp + Biểu đồ phổ điểm Chart.js */}
                {stats && (
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="lg:col-span-2 overflow-x-auto border border-slate-200 rounded-xl">
                      <table className="w-full text-xs">
                        <thead className="bg-slate-50 text-slate-600">
                          <tr>
                            <th className="px-3 py-2 text-left">Lớp</th>
                            <th className="px-3 py-2 text-left">Tổ hợp</th>
                            <th className="px-3 py-2 text-right">Sĩ số</th>
                            <th className="px-3 py-2 text-right">ĐTB</th>
                            <th className="px-3 py-2 text-right">Min–Max</th>
                            <th className="px-3 py-2 text-right">Nam/Nữ</th>
                            <th className="px-3 py-2 text-right">NV1/2/3</th>
                          </tr>
                        </thead>
                        <tbody>
                          {stats.classStats.map((c) => (
                            <tr key={c.className} className="border-t border-slate-100">
                              <td className="px-3 py-2 font-semibold text-slate-800">{c.className}</td>
                              <td className="px-3 py-2">{c.combination}</td>
                              <td className="px-3 py-2 text-right">
                                {c.count}/{c.capacity}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold">{c.avgScore}</td>
                              <td className="px-3 py-2 text-right">
                                {c.minScore}–{c.maxScore}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {c.maleCount}/{c.femaleCount}
                              </td>
                              <td className="px-3 py-2 text-right">
                                {c.wish1Count}/{c.wish2Count}/{c.wish3Count}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="border border-slate-200 rounded-xl p-3">
                      <p className="text-xs font-bold text-slate-700 mb-2">Phổ điểm đầu vào toàn đợt</p>
                      <div className="h-44">
                        <Bar
                          data={scoreChartData}
                          options={{
                            responsive: true,
                            maintainAspectRatio: false,
                            plugins: { legend: { display: false } },
                            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Bộ lọc theo lớp & Chưa xếp */}
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setClassFilter('ALL')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      classFilter === 'ALL' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Tất cả ({details.length})
                  </button>
                  {(batch.plannedClasses || []).map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setClassFilter(c.name)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                        classFilter === c.name ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {c.name} ({details.filter((d) => d.assignedClassName === c.name).length})
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setClassFilter('__UNASSIGNED__')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      classFilter === '__UNASSIGNED__'
                        ? 'bg-rose-600 text-white'
                        : 'bg-rose-50 text-rose-700'
                    }`}
                  >
                    Chưa xếp ({stats?.unassignedCount ?? 0})
                  </button>
                </div>

                {/* Bảng danh sách học sinh với dropdown Chuyển lớp & nút Ghim/Khóa */}
                {filteredDetails.length === 0 ? (
                  <p className="text-sm text-slate-500 text-center py-6">
                    Không có học sinh nào trong danh sách này.
                  </p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="px-3 py-2 text-left">SBD</th>
                          <th className="px-3 py-2 text-left">Họ tên</th>
                          <th className="px-3 py-2 text-left">GT</th>
                          <th className="px-3 py-2 text-right">Điểm</th>
                          <th className="px-3 py-2 text-left">NV1/2/3</th>
                          <th className="px-3 py-2 text-left">Lớp xếp (Chuyển lớp)</th>
                          <th className="px-3 py-2 text-center">Ghim/Khóa</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredDetails
                          .slice((detailPage - 1) * detailPageSize, detailPage * detailPageSize)
                          .map((d) => (
                          <tr key={d._id} className="border-t border-slate-100">
                            <td className="px-3 py-2 font-mono">{d.examCode}</td>
                            <td className="px-3 py-2 font-medium text-slate-800">
                              {d.fullName}
                              {d.unassignedReason && (
                                <p className="text-[11px] text-rose-600">{d.unassignedReason}</p>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              {d.gender === 'male' ? 'Nam' : d.gender === 'female' ? 'Nữ' : 'Khác'}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold">{d.totalScore}</td>
                            <td className="px-3 py-2">
                              {[d.wish1, d.wish2, d.wish3].filter(Boolean).join(' / ')}
                            </td>
                            <td className="px-3 py-2">
                              <select
                                aria-label={`Chuyển lớp cho ${d.fullName}`}
                                value={d.assignedClassName || ''}
                                disabled={isApplied || updatingDetailId === d._id}
                                onChange={(e) =>
                                  handleManualUpdateDetail(d, {
                                    assignedClassName: e.target.value || null,
                                  })
                                }
                                className="px-2 py-1 border border-slate-300 rounded-lg bg-white"
                              >
                                <option value="">-- Chưa xếp --</option>
                                {(batch.plannedClasses || []).map((c) => (
                                  <option key={c.name} value={c.name}>
                                    {c.name} ({c.combination})
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-3 py-2 text-center">
                              <button
                                type="button"
                                aria-label={`Ghim lớp cho ${d.fullName}`}
                                disabled={isApplied || updatingDetailId === d._id}
                                onClick={() =>
                                  handleManualUpdateDetail(d, { isLocked: !d.isLocked })
                                }
                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-semibold ${
                                  d.isLocked
                                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                }`}
                              >
                                {d.isLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                                {d.isLocked ? 'Đã ghim' : 'Ghim'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <AdminPagination
                      page={detailPage}
                      total={filteredDetails.length}
                      pageSize={detailPageSize}
                      onPageChange={setDetailPage}
                      onPageSizeChange={(size) => {
                        setDetailPageSize(size)
                        setDetailPage(1)
                      }}
                      itemLabel="học sinh"
                    />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ==================== BƯỚC 4: ÁP DỤNG CHÍNH THỨC & XUẤT EXCEL ==================== */}
          {step === 4 && batch && (
            <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-emerald-600" />
                    Áp dụng chính thức & Xuất báo cáo
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Hệ thống sẽ tạo tài khoản học sinh mới (chưa kích hoạt), tạo lớp nếu chưa có, ghi lịch sử xếp lớp và thông báo GVCN.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportExcel}
                  disabled={exporting}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold border border-slate-300 text-slate-700 rounded-xl hover:bg-slate-50"
                >
                  <Download className="w-4 h-4" />
                  {exporting
                    ? 'Đang xuất...'
                    : isApplied
                      ? 'Xuất Excel (Chính thức)'
                      : 'Xuất Excel (Bản nháp)'}
                </button>
              </div>

              {!isApplied && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <p className="text-sm text-slate-700">
                    Tổng học sinh: <strong>{stats?.totalStudents ?? 0}</strong> · Đã xếp lớp:{' '}
                    <strong className="text-emerald-700">{stats?.assignedCount ?? 0}</strong> · Chưa xếp:{' '}
                    <strong className="text-rose-700">{stats?.unassignedCount ?? 0}</strong>
                  </p>

                  {(stats?.unassignedCount ?? 0) > 0 && (
                    <label className="flex items-center gap-2 text-xs sm:text-sm text-amber-800 font-medium">
                      <input
                        type="checkbox"
                        checked={ignoreUnassigned}
                        onChange={(e) => setIgnoreUnassigned(e.target.checked)}
                      />
                      Xác nhận bỏ qua {stats.unassignedCount} học sinh chưa xếp để áp dụng ngay
                    </label>
                  )}

                  <button
                    type="button"
                    onClick={handleApplyBatch}
                    disabled={applying || batch.status === 'draft'}
                    className="px-5 py-2.5 text-sm font-semibold bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {applying ? 'Đang áp dụng vào hệ thống...' : 'Áp dụng chính thức'}
                  </button>
                </div>
              )}

              {applyReport && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
                  <p className="text-sm font-semibold text-emerald-900">
                    Kết quả áp dụng: {applyReport.newlyApplied ?? 0} học sinh mới ·{' '}
                    {applyReport.failedCount ?? 0} lỗi · {applyReport.notifiedTeachers ?? 0} thông báo GVCN.
                  </p>
                  {applyReport.temporaryCredentials?.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs text-emerald-800">
                        Mật khẩu tạm chỉ hiển thị <strong>1 lần duy nhất</strong> sau khi áp dụng (không lưu rõ trong CSDL). Vui lòng tải file ngay:
                      </p>
                      <button
                        type="button"
                        onClick={handleDownloadCredentialsCsv}
                        className="inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold bg-emerald-700 text-white rounded-xl hover:bg-emerald-800"
                      >
                        <Download className="w-4 h-4" />
                        Tải file mật khẩu tạm ({applyReport.temporaryCredentials.length} tài khoản)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}

export default ClassPlacementPage

