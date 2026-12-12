const mongoose = require("mongoose");
const User = require("../models/User");
const Class = require("../models/Class");
const TeachingAssignment = require("../models/TeachingAssignment");
const Assignment = require("../models/Assignment");
const Submission = require("../models/Submission");
const GradeRecord = require("../models/GradeRecord");
const { classifyAcademicPerformance } = require("../services/gradebook.service");
const { isCloudinaryConfigured } = require("../config/cloudinary");
const { successResponse } = require("../utils/apiResponse");

/**
 * [GET] /api/v1/academic/admin-dashboard
 * Thống kê tổng quan toàn trường dành cho Admin:
 * - Metric tổng quan (tổng user, giáo viên, học sinh, phụ huynh, lớp hoạt động, bài tập, điểm TB toàn trường)
 * - Thống kê theo tháng (tỷ lệ nộp bài đúng hạn & điểm TB theo tháng)
 * - Bảng xếp hạng lớp theo điểm trung bình
 */
const getAdminDashboardStats = async (_req, res, next) => {
  try {
    const [
      userRoleAgg,
      enrollmentByGradeAgg,
      activeClasses,
      totalAssignments,
      classGradeAgg,
      schoolGradeAgg,
      monthlySubmissionAgg,
      monthlyGradeAgg,
    ] = await Promise.all([
      User.aggregate([
        { $match: { isDeleted: { $ne: true } } },
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      Class.aggregate([
        { $match: { isDeleted: false, isActive: true } },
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
      Class.find({ isDeleted: false, isActive: true })
        .populate("grade", "level name")
        .populate("homeroomTeacher", "fullName userCode")
        .lean(),
      Assignment.countDocuments({ isDeleted: false }),
      GradeRecord.aggregate([
        { $match: { isDeleted: false } },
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
          },
        },
      ]),
      GradeRecord.aggregate([
        { $match: { isDeleted: false } },
        {
          $group: {
            _id: null,
            weightedSum: { $sum: { $multiply: ["$value", "$weight"] } },
            weightSum: { $sum: "$weight" },
          },
        },
      ]),
      Submission.aggregate([
        { $match: { isDeleted: false, submittedAt: { $ne: null } } },
        {
          $group: {
            _id: {
              year: { $year: "$submittedAt" },
              month: { $month: "$submittedAt" },
            },
            total: { $sum: 1 },
            onTime: {
              $sum: { $cond: [{ $eq: ["$isLate", false] }, 1, 0] },
            },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
      GradeRecord.aggregate([
        { $match: { isDeleted: false, createdAt: { $ne: null } } },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
            },
            weightedSum: { $sum: { $multiply: ["$value", "$weight"] } },
            weightSum: { $sum: "$weight" },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1 } },
      ]),
    ]);

    const roleCounts = { admin: 0, teacher: 0, student: 0, parent: 0 };
    for (const row of userRoleAgg) {
      if (row._id && roleCounts[row._id] !== undefined) {
        roleCounts[row._id] = row.count;
      }
    }
    const totalUsers =
      roleCounts.admin + roleCounts.teacher + roleCounts.student + roleCounts.parent;

    const classGradeMap = new Map();
    for (const row of classGradeAgg) {
      if (!row._id) continue;
      classGradeMap.set(row._id.toString(), {
        weightedSum: row.weightedSum || 0,
        weightSum: row.weightSum || 0,
        recordCount: row.recordCount || 0,
      });
    }

    const schoolAggRow = schoolGradeAgg[0];
    const schoolAverage =
      schoolAggRow && schoolAggRow.weightSum > 0
        ? Math.round((schoolAggRow.weightedSum / schoolAggRow.weightSum) * 10) / 10
        : null;

    const classRankings = activeClasses
      .map((cls) => {
        const stats = classGradeMap.get(cls._id.toString());
        const averageScore =
          stats && stats.weightSum > 0
            ? Math.round((stats.weightedSum / stats.weightSum) * 10) / 10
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
      })
      .map((item, idx) => ({
        rank: idx + 1,
        ...item,
      }));

    // Gộp dữ liệu theo tháng (nộp bài đúng hạn & điểm TB)
    const monthMap = new Map();
    for (const row of monthlySubmissionAgg) {
      const key = `${row._id.year}-${String(row._id.month).padStart(2, "0")}`;
      monthMap.set(key, {
        monthKey: key,
        label: `T${row._id.month}/${row._id.year}`,
        totalSubmissions: row.total,
        onTimeSubmissions: row.onTime,
        onTimeRate: row.total > 0 ? Math.round((row.onTime / row.total) * 100) : 0,
        averageScore: null,
      });
    }
    for (const row of monthlyGradeAgg) {
      const key = `${row._id.year}-${String(row._id.month).padStart(2, "0")}`;
      const existing = monthMap.get(key) || {
        monthKey: key,
        label: `T${row._id.month}/${row._id.year}`,
        totalSubmissions: 0,
        onTimeSubmissions: 0,
        onTimeRate: 0,
        averageScore: null,
      };
      existing.averageScore =
        row.weightSum > 0
          ? Math.round((row.weightedSum / row.weightSum) * 10) / 10
          : null;
      monthMap.set(key, existing);
    }

    const monthlyStats = Array.from(monthMap.values())
      .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
      .slice(-6);

    const chartData = {
      labels: monthlyStats.map((m) => m.label),
      datasets: [
        {
          label: "Tỷ lệ nộp bài đúng hạn (%)",
          data: monthlyStats.map((m) => m.onTimeRate),
        },
        {
          label: "Điểm TB tháng (thang 100)",
          data: monthlyStats.map((m) =>
            m.averageScore !== null ? Math.round(m.averageScore * 10) : 0
          ),
        },
      ],
    };

    return successResponse(
      res,
      {
        overview: {
          totalUsers,
          totalTeachers: roleCounts.teacher,
          totalStudents: roleCounts.student,
          totalParents: roleCounts.parent,
          activeClasses: activeClasses.length,
          totalAssignments,
          schoolAverage,
        },
        enrollmentByGrade: enrollmentByGradeAgg,
        monthlyStats,
        chartData,
        classRankings,
        systemStatus: {
          database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
          cloudinary: isCloudinaryConfigured(),
        },
      },
      "Lấy thống kê tổng quan Admin thành công"
    );
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getAdminDashboardStats,
};

