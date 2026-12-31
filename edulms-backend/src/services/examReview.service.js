const ExamAttempt = require("../models/ExamAttempt");
const Exam = require("../models/Exam");
const Policy = require("../models/ExamReviewPolicy");
const { checkGradeLocked, getLockContext } = require("./gradeLock.service");
const Notification = require("../models/Notification");
const notify = async (recipient, sender, title, content, link) => {
  try { await Notification.create({ recipient, sender, type: "grade_updated", title, content, link }); }
  catch (error) { console.warn("Unable to send exam review notification:", error.message); }
};
const fail = (message, statusCode = 400) => { throw Object.assign(new Error(message), { statusCode }); };
const getPolicy = async () => (await Policy.findOne({ key: "default" })) || { enabled: true, days: 7, requireAdminApproval: true };
const savePolicy = async (data) => {
  const days = Number(data.days);
  if (!Number.isInteger(days) || days < 1 || days > 90 || typeof data.enabled !== "boolean" || typeof data.requireAdminApproval !== "boolean") fail("Cấu hình không hợp lệ.");
  return Policy.findOneAndUpdate({ key: "default" }, { enabled: data.enabled, days, requireAdminApproval: data.requireAdminApproval }, { upsert: true, new: true, runValidators: true });
};
const load = async (examId, attemptId) => {
  const attempt = await ExamAttempt.findOne({ _id: attemptId, exam: examId, isDeleted: false });
  if (!attempt) fail("Không tìm thấy lượt thi.", 404);
  return attempt;
};
const detail = (examId, attemptId) => ExamAttempt.findOne({ _id: attemptId, exam: examId, isDeleted: false })
  .populate("answers.question").populate("student", "fullName userCode");
const grade = async (examId, attemptId, data, user) => {
  const attempt = await load(examId, attemptId);
  const exam = await Exam.findById(examId);
  const type = exam.assessmentType === "practice" ? "regular" : exam.assessmentType || "regular";
  if ((await checkGradeLocked(exam.semester || "HK1", type, await getLockContext(exam.teachingAssignment))).locked) fail("Sổ điểm đã khóa. Vui lòng liên hệ Admin.", 403);
  const reason = String(data.reason || "").trim();
  if (reason.length > 2000 || !Array.isArray(data.scores)) fail("Điểm hoặc lý do điều chỉnh không hợp lệ.");
  const changes = new Map();
  for (const row of data.scores) {
    const i = row.index;
    const answer = attempt.answers[i];
    const points = row.points;
    if (!Number.isInteger(i) || !answer || typeof points !== "number" || !Number.isFinite(points) || points < 0 || points > answer.maxPoints || changes.has(i)) fail("Điểm câu hỏi không hợp lệ.");
    changes.set(i, { points, feedback: String(row.feedback || "").slice(0, 2000) });
  }
  if (!changes.size) fail("Chưa có điểm cần lưu.");
  const policy = await getPolicy();
  if (user.role === "teacher" && policy.requireAdminApproval && ["pending", "reviewing"].includes(attempt.appeal.status)) {
    attempt.appeal.proposedScores = [...changes].map(([index, row]) => ({ index, ...row }));
    attempt.appeal.proposalReason = reason;
    attempt.appeal.status = "reviewing";
    await attempt.save();
    return detail(examId, attemptId);
  }
  attempt.gradingHistory.push({ actor: user.userId, reason, previousScore: attempt.score, previousAnswers: attempt.answers.map(a => a.toObject()) });
  for (const [i, row] of changes) {
    const a = attempt.answers[i];
    a.earnedPoints = row.points;
    a.isGraded = true;
    a.isCorrect = row.points === a.maxPoints;
    a.teacherFeedback = row.feedback;
  }
  const max = attempt.answers.reduce((sum, a) => sum + (a.maxPoints || 1), 0);
  const earned = attempt.answers.reduce((sum, a) => sum + (a.earnedPoints || 0), 0);
  attempt.score = max ? Math.round(earned / max * attempt.scoreWeight * 100) / 100 : 0;
  attempt.status = attempt.answers.some(a => !a.isGraded) ? "pending_grading" : "completed";
  attempt.correctCount = attempt.answers.filter(a => a.isGraded && a.isCorrect).length;
  attempt.wrongCount = attempt.answers.filter(a => a.isGraded && !a.isCorrect && (a.selectedOption != null || a.selectedOptions.length || a.trueFalseAnswer != null || a.trueFalseAnswers.some(v => v != null) || a.textAnswer || a.matchingAnswers.length || a.orderingAnswers.length)).length;
  attempt.gradingHistory[attempt.gradingHistory.length - 1].score = attempt.score;
  await attempt.save();
  await notify(attempt.student, user.userId, "Điểm bài thi đã cập nhật",
    `Điểm lượt thi của bạn là ${attempt.score}/${attempt.scoreWeight}. Lý do: ${reason}`.slice(0, 2000),
    `/student/exams/${examId}/result?attemptId=${attemptId}`);
  return detail(examId, attemptId);
};
const requestAppeal = async (examId, attemptId, reason, user) => {
  const attempt = await load(examId, attemptId);
  if (String(attempt.student) !== String(user.userId)) fail("Không thể gửi yêu cầu.", 403);
  const policy = await getPolicy();
  if (!policy.enabled || attempt.status !== "completed" || attempt.appeal.status !== "none") fail("Bài chưa đủ điều kiện phúc khảo.");
  const last = attempt.gradingHistory.at(-1)?.at || attempt.submittedAt;
  if (Date.now() > new Date(last).getTime() + policy.days * 86400000) fail("Đã hết thời hạn phúc khảo.");
  reason = String(reason || "").trim();
  if (!reason || reason.length > 2000) fail("Nhập lý do phúc khảo tối đa 2000 ký tự.");
  attempt.appeal = { status: "pending", reason, requestedAt: new Date() };
  await attempt.save();
  const exam = await Exam.findById(examId);
  if (exam?.teacher) await notify(exam.teacher, user.userId, "Có yêu cầu phúc khảo", reason,
    `/teacher/exams/${examId}/grade/${attemptId}`);
  return { status: attempt.appeal.status };
};
const resolveAppeal = async (examId, attemptId, data, user) => {
  const policy = await getPolicy();
  const attempt = await load(examId, attemptId);
  if (!["pending", "reviewing"].includes(attempt.appeal.status)) fail("Không có yêu cầu đang chờ xử lý.");
  if (policy.requireAdminApproval && user.role !== "admin") fail("Cần Admin phê duyệt.", 403);
  const response = String(data.response || "").trim();
  if (!response || response.length > 2000) fail("Cần nhập kết quả phúc khảo.");
  if (!data.rejected && attempt.appeal.proposedScores?.length) {
    await grade(examId, attemptId, { scores: attempt.appeal.proposedScores, reason: attempt.appeal.proposalReason }, user);
  }
  attempt.appeal.status = data.rejected ? "rejected" : "resolved";
  attempt.appeal.response = response;
  attempt.appeal.reviewer = user.userId;
  attempt.appeal.resolvedAt = new Date();
  await attempt.save();
  await notify(attempt.student, user.userId, "Kết quả phúc khảo", response, `/student/exams/${examId}/result?attemptId=${attemptId}`);
  return { status: attempt.appeal.status };
};
module.exports = { getPolicy, savePolicy, detail, grade, requestAppeal, resolveAppeal };
