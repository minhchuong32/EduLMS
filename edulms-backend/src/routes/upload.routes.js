const express = require("express");
const {
  protect,
  uploadFile,
  uploadDocument,
  uploadVideo,
  uploadImage,
} = require("../middlewares");
const {
  uploadSingleFile,
  deleteUploadedFile,
} = require("../controllers/upload.controller");

const router = express.Router();

/**
 * Tất cả các route upload đều yêu cầu người dùng phải đăng nhập bằng JWT.
 * Token JWT được gửi qua Authorization: Bearer <token> hoặc cookie.
 */
router.use(protect);

/**
 * [POST] /api/v1/upload
 * Endpoint upload chính: Tự động phát hiện và hỗ trợ tất cả các định dạng:
 * - Tài liệu: PDF, DOC, DOCX, TXT, RTF (tối đa 10MB)
 * - Bảng tính: XLS, XLSX, CSV (tối đa 10MB)
 * - Trình chiếu: PPT, PPTX (tối đa 10MB)
 * - File nén: ZIP, RAR, 7Z (tối đa 20MB)
 * - Hình ảnh: JPG, JPEG, PNG, WEBP (tối đa 5MB)
 * - Video: MP4, MOV, WEBM (tối đa 30MB)
 */
/**
 * @openapi
 * /upload:
 *   post:
 *     tags: [Upload]
 *     summary: Tải lên một tệp (PDF, DOC, XLSX, PPT, ZIP, ảnh, video) lên Cloudinary
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         multipart/form-data:
 *           schema:
 *             type: object
 *             required: [file]
 *             properties:
 *               file:
 *                 type: string
 *                 format: binary
 *     responses:
 *       200:
 *         description: Tải tệp lên thành công (trả url, publicId, fileType)
 *       400:
 *         $ref: '#/components/responses/BadRequest400'
 *       415:
 *         description: Định dạng tệp hoặc magic bytes không được hỗ trợ
 *   delete:
 *     tags: [Upload]
 *     summary: Xóa tệp đã tải lên trên Cloudinary theo publicId hoặc url
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Xóa tệp thành công
 */
router.post("/", uploadFile, uploadSingleFile);

/**
 * [DELETE] /api/v1/upload và [POST] /api/v1/upload/delete
 * Xóa tài nguyên trên Cloudinary theo publicId hoặc url
 */
router.delete("/", deleteUploadedFile);
router.post("/delete", deleteUploadedFile);

/**
 * Các endpoint tiện ích chuyên dụng (tùy chọn) khi client muốn ràng buộc chặt theo loại file:
 */
router.post("/document", uploadDocument, uploadSingleFile);
router.post("/video", uploadVideo, uploadSingleFile);
router.post("/image", uploadImage, uploadSingleFile);

module.exports = router;
