const placementService = require("../services/placement.service");
const { successResponse } = require("../utils/apiResponse");

const downloadTemplate = async (_req, res, next) => {
  try {
    const buffer = await placementService.generatePlacementTemplate();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=mau_dot_xep_lop.xlsx"
    );
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
};

const listBatches = async (req, res, next) => {
  try {
    const data = await placementService.listBatches(req.query);
    return successResponse(res, data, "Lấy danh sách đợt xếp lớp thành công");
  } catch (error) {
    return next(error);
  }
};

const createBatch = async (req, res, next) => {
  try {
    const batch = await placementService.createBatch(req.body, req.user.userId);
    return successResponse(res, batch, "Tạo đợt xếp lớp thành công", 201);
  } catch (error) {
    return next(error);
  }
};

const getBatchDetail = async (req, res, next) => {
  try {
    const data = await placementService.getBatchDetail(req.params.id, req.query);
    return successResponse(res, data, "Lấy chi tiết đợt xếp lớp thành công");
  } catch (error) {
    return next(error);
  }
};

const updateBatch = async (req, res, next) => {
  try {
    const batch = await placementService.updateBatch(req.params.id, req.body);
    return successResponse(res, batch, "Cập nhật đợt xếp lớp thành công");
  } catch (error) {
    return next(error);
  }
};

const deleteBatch = async (req, res, next) => {
  try {
    const result = await placementService.deleteBatch(req.params.id);
    return successResponse(res, result, "Đã xóa đợt xếp lớp thành công");
  } catch (error) {
    return next(error);
  }
};

const previewImport = async (req, res, next) => {
  try {
    const data = await placementService.previewImportFile(req.params.id, req.file);
    return successResponse(res, data, "Đọc xem trước dữ liệu file thành công");
  } catch (error) {
    return next(error);
  }
};

const importStudents = async (req, res, next) => {
  try {
    const replaceExisting =
      req.body?.replaceExisting === undefined
        ? true
        : String(req.body.replaceExisting).toLowerCase() !== "false";
    const data = await placementService.importStudentsToBatch(
      req.params.id,
      req.file,
      req.body?.mapping,
      { replaceExisting }
    );
    return successResponse(
      res,
      data,
      `Đã nhập ${data.importedCount}/${data.totalRows} học sinh hợp lệ`,
      200
    );
  } catch (error) {
    return next(error);
  }
};

const arrangeBatch = async (req, res, next) => {
  try {
    const data = await placementService.arrangeBatch(req.params.id, {
      seed: req.body?.seed,
    });
    return successResponse(res, data, "Chạy thuật toán xếp lớp thành công");
  } catch (error) {
    return next(error);
  }
};

const updateDetail = async (req, res, next) => {
  try {
    const data = await placementService.updatePlacementDetail(
      req.params.id,
      req.params.detailId,
      req.body
    );
    return successResponse(res, data, "Cập nhật xếp lớp học sinh thành công");
  } catch (error) {
    return next(error);
  }
};

const applyBatch = async (req, res, next) => {
  try {
    const data = await placementService.applyBatch(req.params.id, req.user.userId, {
      ignoreUnassigned: Boolean(req.body?.ignoreUnassigned),
    });
    const message = data.alreadyApplied
      ? "Đợt xếp lớp đã được áp dụng trước đó"
      : data.failedCount > 0
        ? `Áp dụng hoàn tất một phần: ${data.newlyApplied} thành công, ${data.failedCount} lỗi (có thể chạy lại để xử lý tiếp)`
        : `Áp dụng chính thức thành công (${data.newlyApplied} học sinh mới, ${data.notifiedTeachers} thông báo GVCN)`;
    return successResponse(res, data, message, 200);
  } catch (error) {
    return next(error);
  }
};

const exportBatch = async (req, res, next) => {
  try {
    const { buffer, fileName } = await placementService.exportBatchToExcel(req.params.id);
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader("Content-Disposition", `attachment; filename=${fileName}`);
    return res.send(buffer);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  downloadTemplate,
  listBatches,
  createBatch,
  getBatchDetail,
  updateBatch,
  deleteBatch,
  previewImport,
  importStudents,
  arrangeBatch,
  updateDetail,
  applyBatch,
  exportBatch,
};

