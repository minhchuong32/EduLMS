const questionService = require("../services/question.service");
const {
  importQuestionsFromExcel,
  generateQuestionTemplate,
} = require("../services/questionImport.service");
const { successResponse, errorResponse } = require("../utils/apiResponse");

/**
 * Controller Tạo mới câu hỏi vào Ngân hàng câu hỏi
 */
const createQuestion = async (req, res, next) => {
  try {
    const question = await questionService.createQuestion(req.body, {
      user: req.user,
      targetSubject: req.targetSubject,
    });
    return successResponse(res, question, "Tạo câu hỏi thành công", 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Lấy danh sách câu hỏi theo bộ lọc (môn học, chương, độ khó, từ khóa)
 */
const getQuestions = async (req, res, next) => {
  try {
    const result = await questionService.getQuestions(req.query, req.user);
    return successResponse(res, result, "Lấy danh sách câu hỏi thành công");
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Lấy chi tiết một câu hỏi theo ID
 */
const getQuestionById = async (req, res, next) => {
  try {
    const question = await questionService.getQuestionById(req.params.id);
    return successResponse(res, question, "Lấy chi tiết câu hỏi thành công");
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Cập nhật thông tin câu hỏi
 */
const updateQuestion = async (req, res, next) => {
  try {
    const updated = await questionService.updateQuestion(
      req.params.id,
      req.body,
      {
        user: req.user,
        preloadedQuestion: req.question,
      }
    );
    return successResponse(res, updated, "Cập nhật câu hỏi thành công");
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Xóa câu hỏi (soft delete)
 */
const deleteQuestion = async (req, res, next) => {
  try {
    const result = await questionService.deleteQuestion(req.params.id, {
      user: req.user,
      preloadedQuestion: req.question,
    });
    return successResponse(res, result, result.message);
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Lấy danh sách các chương của môn học
 */
const getChapters = async (req, res, next) => {
  try {
    const subjectId = req.query.subject || req.params.subjectId;
    const chapters = await questionService.getChaptersBySubject(subjectId);
    return successResponse(res, chapters, "Lấy danh sách chương thành công");
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Thống kê câu hỏi theo độ khó/chương
 */
const getSummary = async (req, res, next) => {
  try {
    const subjectId = req.query.subject || req.params.subjectId;
    const summary = await questionService.getQuestionSummary(subjectId);
    return successResponse(res, summary, "Lấy thống kê câu hỏi thành công");
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Import câu hỏi từ file Excel (.xlsx) vào ngân hàng của 1 môn học
 * - body.subject: mã môn học (đã được canCreateQuestion kiểm tra quyền)
 * - body.dryRun = "true": chỉ kiểm tra dữ liệu, không lưu (xem trước)
 */
const importQuestions = async (req, res, next) => {
  try {
    if (!req.file) {
      return errorResponse(res, "Vui lòng tải lên file Excel (.xlsx)", 400);
    }

    const dryRun = String(req.body.dryRun || "").toLowerCase() === "true";
    const result = await importQuestionsFromExcel(req.file.buffer, {
      subjectId: req.targetSubject?._id || req.body.subject,
      user: req.user,
      dryRun,
    });

    const message = dryRun
      ? `Kiểm tra file: ${result.validCount}/${result.totalRows} câu hỏi hợp lệ`
      : `Import thành công ${result.successCount}/${result.totalRows} câu hỏi`;

    return successResponse(res, result, message, dryRun ? 200 : 201);
  } catch (error) {
    next(error);
  }
};

/**
 * Controller Tải file Excel mẫu import ngân hàng câu hỏi
 */
const downloadQuestionTemplate = async (req, res, next) => {
  try {
    const buffer = await generateQuestionTemplate();
    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    res.setHeader(
      "Content-Disposition",
      "attachment; filename=mau_import_ngan_hang_cau_hoi.xlsx"
    );
    return res.send(Buffer.from(buffer));
  } catch (error) {
    next(error);
  }
};

module.exports = {
  importQuestions,
  downloadQuestionTemplate,
  createQuestion,
  getQuestions,
  getQuestionById,
  updateQuestion,
  deleteQuestion,
  getChapters,
  getSummary,
};
