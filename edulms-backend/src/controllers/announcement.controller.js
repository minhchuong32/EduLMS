const announcementService = require("../services/announcement.service");
const { successResponse } = require("../utils/apiResponse");

const createAnnouncement = async (req, res, next) => {
  try {
    const data = await announcementService.createAnnouncement(req.body, req.user);
    return successResponse(res, data, "Tạo thông báo thành công", 201);
  } catch (error) {
    return next(error);
  }
};

const updateAnnouncement = async (req, res, next) => {
  try {
    const data = await announcementService.updateAnnouncement(
      req.params.id,
      req.body,
      req.user
    );
    return successResponse(res, data, "Cập nhật thông báo thành công");
  } catch (error) {
    return next(error);
  }
};

const recallAnnouncement = async (req, res, next) => {
  try {
    const data = await announcementService.recallAnnouncement(req.params.id, req.user);
    return successResponse(res, data, "Đã thu hồi thông báo thành công");
  } catch (error) {
    return next(error);
  }
};

const getSentAnnouncements = async (req, res, next) => {
  try {
    const data = await announcementService.getSentAnnouncements(req.query, req.user);
    return successResponse(res, data, "Lấy danh sách thông báo đã gửi thành công");
  } catch (error) {
    return next(error);
  }
};

const getInboxAnnouncements = async (req, res, next) => {
  try {
    const data = await announcementService.getInboxAnnouncements(req.query, req.user);
    return successResponse(res, data, "Lấy hộp thư thông báo thành công");
  } catch (error) {
    return next(error);
  }
};

const getAnnouncementDetail = async (req, res, next) => {
  try {
    const data = await announcementService.getAnnouncementDetail(req.params.id, req.user);
    return successResponse(res, data, "Lấy chi tiết thông báo thành công");
  } catch (error) {
    return next(error);
  }
};

const markAsRead = async (req, res, next) => {
  try {
    const data = await announcementService.markAnnouncementAsRead(req.params.id, req.user);
    return successResponse(res, data, "Đã đánh dấu thông báo đã đọc");
  } catch (error) {
    return next(error);
  }
};

const getRecipients = async (req, res, next) => {
  try {
    const data = await announcementService.getAnnouncementRecipients(
      req.params.id,
      req.query,
      req.user
    );
    return successResponse(res, data, "Lấy danh sách trạng thái đọc thành công");
  } catch (error) {
    return next(error);
  }
};

const getUnreadCount = async (req, res, next) => {
  try {
    const data = await announcementService.getUnreadAnnouncementCount(req.user);
    return successResponse(res, data, "Lấy số lượng thông báo chưa đọc thành công");
  } catch (error) {
    return next(error);
  }
};

const getAudienceOptions = async (req, res, next) => {
  try {
    const data = await announcementService.getAudienceOptions(req.query, req.user);
    return successResponse(res, data, "Lấy danh sách đối tượng nhận thành công");
  } catch (error) {
    return next(error);
  }
};

const processScheduled = async (_req, res, next) => {
  try {
    const data = await announcementService.processDueScheduledAnnouncements();
    return successResponse(res, data, "Đã xử lý các thông báo hẹn giờ đến hạn");
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  createAnnouncement,
  updateAnnouncement,
  recallAnnouncement,
  getSentAnnouncements,
  getInboxAnnouncements,
  getAnnouncementDetail,
  markAsRead,
  getRecipients,
  getUnreadCount,
  getAudienceOptions,
  processScheduled,
};

