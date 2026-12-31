const gradeLockService = require("../services/gradeLock.service");

const getEffectiveGradeLocks = async (req, res, next) => {
  try {
    const context = await gradeLockService.getLockContext(req.query.teachingAssignment);
    const types = ["oral", "15min", "regular", "45min", "midterm", "final"];
    const entries = await Promise.all(types.map(async (type) => {
      const { locked, lock } = await gradeLockService.checkGradeLocked(req.query.semester || "HK1", type, context);
      return [type, { locked, note: lock?.note || "", unlockAt: lock?.unlockAt || null }];
    }));
    return res.json({ success: true, data: Object.fromEntries(entries) });
  } catch (err) { return next(err); }
};

const getGradeLocks = async (req, res, next) => {
  try {
    const data = await gradeLockService.getGradeLocks(req.query);
    return res.status(200).json({
      success: true,
      message: "Lấy danh sách cấu hình khóa nhập điểm thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

const upsertGradeLock = async (req, res, next) => {
  try {
    const data = await gradeLockService.upsertGradeLock(req.body, req.user?._id);
    return res.status(200).json({
      success: true,
      message: "Cập nhật cấu hình khóa nhập điểm thành công",
      data,
    });
  } catch (err) {
    return next(err);
  }
};

const syncExamGrades = async (req, res, next) => {
  try {
    const data = await gradeLockService.syncExamGradesToGradebook(
      req.params.id,
      req.body || {},
      req.user
    );
    return res.status(200).json({
      success: true,
      message: `Đã đồng bộ ${data.syncedCount} điểm vào sổ điểm thành công`,
      data,
    });
  } catch (err) {
    return next(err);
  }
};

module.exports = {
  getEffectiveGradeLocks,
  getGradeLocks,
  upsertGradeLock,
  syncExamGrades,
};
