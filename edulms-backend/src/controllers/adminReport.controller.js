const mongoose = require("mongoose");
const User = require("../models/User");
const Class = require("../models/Class");
const TeachingAssignment = require("../models/TeachingAssignment");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const GradeRecord = require("../models/GradeRecord");
const Subject = require("../models/Subject");
const { classifyAcademicPerformance } = require("../services/gradebook.service");
const { successResponse } = require("../utils/apiResponse");

const buildReportData = async ({ academicYear, semester, gradeId } = {}) => {
  const classMatch = { isDeleted: false, isActive: true };
  if (academicYear && typeof academicYear === "string") {
    classMatch.academicYear = academicYear.trim();
  }
  if (gradeId && mongoose.Types.ObjectId.isValid(gradeId)) {
    classMatch.grade = new mongoose.Types.ObjectId(gradeId);
  }

  const gradeRecordMatch = { isDeleted: false };
  if (semester && (semester === "HK1" || semester === "HK2")) {
    gradeRecordMatch.semester = semester;
  }

  const [
    availableYears,
    classes,
    userCounts,
    totalAssignments,
    submissionStatsAgg,
    classGradeAgg,
    subjectGradeAgg,
    gradeSummaryAgg,
  ] = await Promise.all([
    Class.distinct("academicYear", { isDeleted: false }),
    Class.find(classMatch)
      .populate("grade", "level name")
      .populate("homeroomTeacher", "fullName userCode")
      .lean(),
    User.aggregate([
      { $match: { isDeleted: { $ne: true } } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    Assignment.countDocuments({ isDeleted: false }),
    Submission.aggregate([
      { $match: { isDeleted: false } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          onTime: { $sum: { $cond: [{ $eq: ["$isLate", false] }, 1, 0] } },
        },
      },
    ]),
    GradeRecord.aggregate([
      { $match: gradeRecordMatch },
      {
        $lookup: {
          from: TeachingAssignment.collection.name,
          localField: "teachingAssignment",
          foreignField: "_id",
          as: "ta",
        },
      },
      { $unwind: "$ta" },
      { $match: { "ta.isDeleted": { $ne: true } } },
      {
        $group: {
          _id: "$ta.class",
          weightedSum: { $sum: { $multiply: ["$value", "$weight"] } },
          weightSum: { $sum: "$weight" },
          recordCount: { $sum: 1 },
          passCount: { $sum: { $cond: [{ $gte: ["$value", 5] }, 1, 0] } },
        },
      },
    ]),
    GradeRecord.aggregate([
      { $match: gradeRecordMatch },
      {
        $lookup: {
          from: TeachingAssignment.collection.name,
          localField: "teachingAssignment",
          foreignField: "_id",
          as: "ta",
        },
      },
      { $unwind: "$ta" },
      { $match: { "ta.isDeleted": { $ne: true } } },
      {
        $group: {
          _id: "$ta.subject",
          weightedSum: { $sum: { $multiply: ["$value", "$weight"] } },
          weightSum: { $sum: "$weight" },
          recordCount: { $sum: 1 },
          passCount: { $sum: { $cond: [{ $gte: ["$value", 5] }, 1, 0] } },
        },
      },
      {
        $lookup: {
          from: Subject.collection.name,
          localField: "_id",
          foreignField: "_id",
          as: "subjectInfo",
        },
      },
      { $unwind: { path: "$subjectInfo", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          subjectId: "$_id",
          subjectName: { $ifNull: ["$subjectInfo.name", "Chưa xác định"] },
          subjectCode: { $ifNull: ["$subjectInfo.code", "—"] },
          recordCount: 1,
          averageScore: {
            $cond: [
              { $gt: ["$weightSum", 0] },
              { $round: [{ $divide: ["$weightedSum", "$weightSum"] }, 1] },
              null,
            ],
          },
          passRate: {
            $cond: [
              { $gt: ["$recordCount", 0] },
              { $round: [{ $multiply: [{ $divide: ["$passCount", "$recordCount"] }, 100] }, 0] },
              0,
            ],
          },
        },
      },
      { $sort: { averageScore: -1, subjectName: 1 } },
    ]),
    Class.aggregate([
      { $match: classMatch },
      {
        $group: {
          _id: "$grade",
          classCount: { $sum: 1 },
          totalStudents: { $sum: { $ifNull: ["$currentStudents", 0] } },
        },
      },
      {
        $lookup: {
          from: "grades",
          localField: "_id",
          foreignField: "_id",
          as: "gradeInfo",
        },
      },
      { $unwind: { path: "$gradeInfo", preserveNullAndEmptyArrays: true } },
      {
        $project: {
          _id: 0,
          gradeId: "$_id",
          gradeLevel: "$gradeInfo.level",
          gradeName: {
            $ifNull: [
              "$gradeInfo.name",
              {
                $cond: [
                  { $ifNull: ["$gradeInfo.level", false] },
                  { $concat: ["Khối ", { $toString: "$gradeInfo.level" }] },
                  "Khác",
                ],
              },
            ],
          },
          classCount: 1,
          totalStudents: 1,
        },
      },
      { $sort: { gradeLevel: 1, gradeName: 1 } },
    ]),
  ]);

  const roleMap = { admin: 0, teacher: 0, student: 0, parent: 0 };
  for (const row of userCounts) {
    if (row._id && roleMap[row._id] !== undefined) {
      roleMap[row._id] = row.count;
    }
  }

  const classGradeMap = new Map();
  let schoolWeighted = 0;
  let schoolWeight = 0;
  for (const row of classGradeAgg) {
    if (!row._id) continue;
    classGradeMap.set(row._id.toString(), row);
    schoolWeighted += row.weightedSum || 0;
    schoolWeight += row.weightSum || 0;
  }

  const classReports = classes
    .map((cls) => {
      const stats = classGradeMap.get(cls._id.toString());
      const averageScore =
        stats && stats.weightSum > 0
          ? Math.round((stats.weightedSum / stats.weightSum) * 10) / 10
          : null;
      const passRate =
        stats && stats.recordCount > 0
          ? Math.round((stats.passCount / stats.recordCount) * 100)
          : null;
      return {
        classId: cls._id,
        className: cls.name,
        gradeName: cls.grade?.name || (cls.grade?.level ? `Khối ${cls.grade.level}` : "—"),
        academicYear: cls.academicYear,
        homeroomTeacherName: cls.homeroomTeacher?.fullName || "Chưa phân công",
        studentCount: cls.currentStudents || 0,
        gradedCount: stats?.recordCount || 0,
        averageScore,
        passRate,
        academicPerformance: classifyAcademicPerformance(averageScore),
      };
    })
    .sort((a, b) => {
      if (a.averageScore === null && b.averageScore === null) {
        return a.className.localeCompare(b.className);
      }
      if (a.averageScore === null) return 1;
      if (b.averageScore === null) return -1;
      return b.averageScore - a.averageScore;
    });

  const subRow = submissionStatsAgg[0] || { total: 0, onTime: 0 };
  const onTimeSubmissionRate =
    subRow.total > 0 ? Math.round((subRow.onTime / subRow.total) * 100) : 0;
  const schoolAverage =
    schoolWeight > 0 ? Math.round((schoolWeighted / schoolWeight) * 10) / 10 : null;

  return {
    filters: {
      academicYears: availableYears.sort().reverse(),
    },
    overview: {
      totalStudents: roleMap.student,
      totalTeachers: roleMap.teacher,
      totalClasses: classes.length,
      totalAssignments,
      totalSubmissions: subRow.total,
      onTimeSubmissionRate,
      schoolAverage,
    },
    gradeSummary: gradeSummaryAgg,
    subjectPerformance: subjectGradeAgg,
    classReports,
  };
};

const sanitizeCsvCell = (value) => {
  const str = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

/**
 * [GET] /api/v1/admin/reports
 * Báo cáo tổng hợp học vụ toàn trường (chỉ Admin)
 */
const getAdminReports = async (req, res, next) => {
  try {
    const data = await buildReportData({
      academicYear: req.query.academicYear,
      semester: req.query.semester,
      gradeId: req.query.gradeId,
    });
    return successResponse(res, data, "Lấy báo cáo thống kê thành công");
  } catch (error) {
    return next(error);
  }
};

/**
 * [GET] /api/v1/admin/reports/export
 * Xuất báo cáo lớp học ra file CSV (UTF-8 BOM, chống CSV Formula Injection)
 */
const exportAdminReportsCsv = async (req, res, next) => {
  try {
    const data = await buildReportData({
      academicYear: req.query.academicYear,
      semester: req.query.semester,
      gradeId: req.query.gradeId,
    });

    const headers = [
      "Hạng",
      "Lớp",
      "Khối",
      "Năm học",
      "Giáo viên chủ nhiệm",
      "Sĩ số",
      "Số đầu điểm",
      "Điểm trung bình",
      "Tỷ lệ đạt (%)",
      "Xếp loại",
    ];

    const rows = data.classReports.map((row, idx) => [
      idx + 1,
      row.className,
      row.gradeName,
      row.academicYear,
      row.homeroomTeacherName,
      row.studentCount,
      row.gradedCount,
      row.averageScore ?? "Chưa có",
      row.passRate !== null ? `${row.passRate}%` : "—",
      row.academicPerformance,
    ]);

    const csvContent =
      "\uFEFF" +
      [headers, ...rows].map((line) => line.map(sanitizeCsvCell).join(",")).join("\r\n");

    res.set("Content-Type", "text/csv; charset=utf-8");
    res.set("Content-Disposition", 'attachment; filename="bao-cao-hoc-vu.csv"');
    res.set("Cache-Control", "no-store");
    return res.status(200).send(csvContent);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAdminReports,
  exportAdminReportsCsv,
};

