/**
 * Thuật toán xếp lớp tất định (deterministic) cho Đợt xếp lớp:
 * 1. Ràng buộc cứng: không vượt capacity, giữ nguyên học sinh isLocked, đúng tổ hợp môn.
 * 2. Ưu tiên: NV1 -> NV2 -> NV3 -> rải điểm kiểu rắn (snake) -> cân bằng tỷ lệ nam/nữ.
 */

const mulberry32 = (seedInput) => {
  let a = Number(seedInput) || 202601;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/**
 * Tính bảng thống kê chi tiết cho từng lớp và toàn đợt (phục vụ bảng + biểu đồ Chart.js)
 */
const computePlacementStats = (plannedClasses = [], details = [], scoreScale = { min: 0, max: 50 }) => {
  const byClass = new Map();
  plannedClasses.forEach((cls) => {
    byClass.set(cls.name, {
      className: cls.name,
      combination: cls.combination,
      capacity: cls.capacity,
      homeroomTeacher: cls.homeroomTeacher || null,
      room: cls.room || "",
      students: [],
    });
  });

  let unassignedCount = 0;
  let lockedCount = 0;
  let totalWish1 = 0;
  let totalWish2 = 0;
  let totalWish3 = 0;

  details.forEach((d) => {
    if (d.isLocked) lockedCount += 1;
    if (d.assignedClassName && byClass.has(d.assignedClassName)) {
      byClass.get(d.assignedClassName).students.push(d);
      if (d.matchedWish === 1) totalWish1 += 1;
      else if (d.matchedWish === 2) totalWish2 += 1;
      else if (d.matchedWish === 3) totalWish3 += 1;
    } else {
      unassignedCount += 1;
    }
  });

  const classStats = Array.from(byClass.values()).map((entry) => {
    const count = entry.students.length;
    const scores = entry.students.map((s) => Number(s.totalScore) || 0);
    const avgScore =
      count > 0 ? Number((scores.reduce((a, b) => a + b, 0) / count).toFixed(2)) : 0;
    const minScore = count > 0 ? Math.min(...scores) : 0;
    const maxScore = count > 0 ? Math.max(...scores) : 0;

    let maleCount = 0;
    let femaleCount = 0;
    let otherCount = 0;
    let wish1Count = 0;
    let wish2Count = 0;
    let wish3Count = 0;

    entry.students.forEach((s) => {
      if (s.gender === "male") maleCount += 1;
      else if (s.gender === "female") femaleCount += 1;
      else otherCount += 1;

      if (s.matchedWish === 1) wish1Count += 1;
      else if (s.matchedWish === 2) wish2Count += 1;
      else if (s.matchedWish === 3) wish3Count += 1;
    });

    const maleRatio = count > 0 ? Number(((maleCount / count) * 100).toFixed(1)) : 0;
    const femaleRatio = count > 0 ? Number(((femaleCount / count) * 100).toFixed(1)) : 0;

    return {
      className: entry.className,
      combination: entry.combination,
      capacity: entry.capacity,
      room: entry.room,
      count,
      avgScore,
      minScore,
      maxScore,
      maleCount,
      femaleCount,
      otherCount,
      maleRatio,
      femaleRatio,
      wish1Count,
      wish2Count,
      wish3Count,
    };
  });

  // Phổ điểm cho biểu đồ Chart.js (5 khoảng đều nhau theo scoreScale)
  const minVal = Number(scoreScale?.min ?? 0);
  const maxVal = Number(scoreScale?.max ?? 50);
  const step = Math.max(1, (maxVal - minVal) / 5);
  const scoreBuckets = [];
  for (let i = 0; i < 5; i += 1) {
    const low = Number((minVal + i * step).toFixed(1));
    const high = Number((i === 4 ? maxVal : minVal + (i + 1) * step).toFixed(1));
    scoreBuckets.push({
      label: `${low}–${high}`,
      low,
      high,
      count: 0,
    });
  }

  details.forEach((d) => {
    const sc = Number(d.totalScore) || 0;
    const idx = Math.min(4, Math.max(0, Math.floor((sc - minVal) / step)));
    if (scoreBuckets[idx]) scoreBuckets[idx].count += 1;
  });

  return {
    totalStudents: details.length,
    assignedCount: details.length - unassignedCount,
    unassignedCount,
    lockedCount,
    wishSummary: {
      wish1: totalWish1,
      wish2: totalWish2,
      wish3: totalWish3,
    },
    classStats,
    scoreDistribution: scoreBuckets.map(({ label, count }) => ({ label, count })),
  };
};

/**
 * Chạy thuật toán xếp lớp trên danh sách details (trả mảng kết quả cập nhật mới)
 */
const runPlacementAlgorithm = (plannedClasses = [], details = [], seed = 202601) => {
  const rng = mulberry32(seed);

  // Khởi tạo trạng thái từng lớp dự kiến
  const classBuckets = new Map();
  const classesByCombo = new Map();

  plannedClasses.forEach((cls) => {
    const combo = String(cls.combination || "").trim().toUpperCase();
    const state = {
      name: cls.name,
      combination: combo,
      capacity: Number(cls.capacity) || 40,
      count: 0,
      maleCount: 0,
      femaleCount: 0,
      scoreSum: 0,
    };
    classBuckets.set(cls.name, state);
    if (!classesByCombo.has(combo)) classesByCombo.set(combo, []);
    classesByCombo.get(combo).push(state);
  });

  // Sắp xếp danh sách lớp theo tên ổn định để hoàn toàn tất định
  for (const list of classesByCombo.values()) {
    list.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  }

  // Tạo tie-breaker tất định theo seed gắn vào từng học sinh (sắp theo examCode trước khi sinh rng)
  const sortedByCode = [...details].sort((a, b) =>
    String(a.examCode).localeCompare(String(b.examCode))
  );
  const tieBreakerMap = new Map();
  sortedByCode.forEach((d) => {
    tieBreakerMap.set(String(d._id || d.examCode), rng());
  });

  const addStudentToClass = (clsState, student) => {
    clsState.count += 1;
    clsState.scoreSum += Number(student.totalScore) || 0;
    if (student.gender === "male") clsState.maleCount += 1;
    else if (student.gender === "female") clsState.femaleCount += 1;
  };

  // Kết quả cho từng detail
  const assignments = new Map();
  const unlocked = [];

  // Bước 0: Giữ nguyên các học sinh đã khóa (isLocked) có lớp hợp lệ
  details.forEach((d) => {
    const key = String(d._id || d.examCode);
    if (d.isLocked && d.assignedClassName && classBuckets.has(d.assignedClassName)) {
      const clsState = classBuckets.get(d.assignedClassName);
      addStudentToClass(clsState, d);
      const combo = clsState.combination;
      const matchedWish =
        d.wish1 === combo ? 1 : d.wish2 === combo ? 2 : d.wish3 === combo ? 3 : d.matchedWish || null;
      assignments.set(key, {
        assignedClassName: d.assignedClassName,
        matchedWish,
        unassignedReason: "",
        assignmentSource: d.assignmentSource || "manual",
      });
    } else {
      unlocked.push(d);
    }
  });

  // Helper chọn lớp tốt nhất trong 1 nhóm lớp cùng tổ hợp theo snake + cân bằng nam/nữ
  const assignGroupBySnakeAndGender = (groupStudents, comboClasses, wishNumber) => {
    if (groupStudents.length === 0 || comboClasses.length === 0) return [];

    // Sắp theo điểm giảm dần, hòa điểm dùng tie-breaker tất định từ seed
    const ordered = [...groupStudents].sort((a, b) => {
      const diff = (Number(b.totalScore) || 0) - (Number(a.totalScore) || 0);
      if (diff !== 0) return diff;
      const tbA = tieBreakerMap.get(String(a._id || a.examCode)) || 0;
      const tbB = tieBreakerMap.get(String(b._id || b.examCode)) || 0;
      return tbA - tbB;
    });

    const stillUnassigned = [];
    const k = comboClasses.length;
    let snakeRound = 0;

    // Xử lý từng dải (band) tối đa k học sinh để rải điểm kiểu rắn và cân bằng giới tính
    for (let offset = 0; offset < ordered.length; offset += k) {
      const band = ordered.slice(offset, offset + k);
      const direction = snakeRound % 2 === 0 ? 1 : -1;
      snakeRound += 1;

      const availableClasses = comboClasses.filter((c) => c.count < c.capacity);
      if (availableClasses.length === 0) {
        stillUnassigned.push(...band);
        continue;
      }

      // Thứ tự lớp theo chiều rắn (ưu tiên lớp đang ít sĩ số hơn để giữ đều sĩ số)
      const orderedClasses = [...availableClasses].sort((a, b) => {
        if (a.count !== b.count) return a.count - b.count;
        return direction * a.name.localeCompare(b.name, "vi");
      });

      const usedInBand = new Set();

      for (const student of band) {
        const candidates = orderedClasses.filter(
          (c) => c.count < c.capacity && !usedInBand.has(c.name)
        );
        const pool =
          candidates.length > 0
            ? candidates
            : comboClasses.filter((c) => c.count < c.capacity);

        if (pool.length === 0) {
          stillUnassigned.push(student);
          continue;
        }

        // Trong các lớp cùng dải rắn, ưu tiên lớp ít sĩ số nhất và cân bằng tỷ lệ nam/nữ tốt nhất
        const minCount = Math.min(...pool.map((c) => c.count));
        const leastLoaded = pool.filter((c) => c.count <= minCount + 1);

        let chosen = leastLoaded[0];
        if (student.gender === "male" || student.gender === "female") {
          chosen = leastLoaded.reduce((best, curr) => {
            const bestGenderCount = student.gender === "male" ? best.maleCount : best.femaleCount;
            const currGenderCount = student.gender === "male" ? curr.maleCount : curr.femaleCount;
            if (currGenderCount !== bestGenderCount) {
              return currGenderCount < bestGenderCount ? curr : best;
            }
            if (curr.count !== best.count) {
              return curr.count < best.count ? curr : best;
            }
            return best;
          }, leastLoaded[0]);
        }

        addStudentToClass(chosen, student);
        usedInBand.add(chosen.name);
        assignments.set(String(student._id || student.examCode), {
          assignedClassName: chosen.name,
          matchedWish: wishNumber,
          unassignedReason: "",
          assignmentSource: "auto",
        });
      }
    }

    return stillUnassigned;
  };

  // 3 lượt ưu tiên cố định: NV1 -> NV2 -> NV3
  let remaining = unlocked;
  const wishFields = [
    { field: "wish1", num: 1 },
    { field: "wish2", num: 2 },
    { field: "wish3", num: 3 },
  ];

  for (const { field, num } of wishFields) {
    const grouped = new Map();
    const nextRemaining = [];

    for (const student of remaining) {
      const targetCombo = String(student[field] || "").trim().toUpperCase();
      if (!targetCombo || !classesByCombo.has(targetCombo)) {
        nextRemaining.push(student);
        continue;
      }
      if (!grouped.has(targetCombo)) grouped.set(targetCombo, []);
      grouped.get(targetCombo).push(student);
    }

    for (const [combo, studentsInCombo] of grouped.entries()) {
      const leftovers = assignGroupBySnakeAndGender(
        studentsInCombo,
        classesByCombo.get(combo),
        num
      );
      nextRemaining.push(...leftovers);
    }

    remaining = nextRemaining;
  }

  // Học sinh vẫn chưa xếp được -> ghi rõ lý do
  for (const student of remaining) {
    const wishes = [student.wish1, student.wish2, student.wish3].filter(Boolean);
    const offeredWishes = wishes.filter((w) => classesByCombo.has(w));
    const reason =
      offeredWishes.length === 0
        ? `Không có lớp dự kiến nào thuộc tổ hợp đã đăng ký (${wishes.join(", ") || "trống"})`
        : `Hết chỗ ở tất cả các lớp thuộc nguyện vọng (${offeredWishes.join(", ")})`;

    assignments.set(String(student._id || student.examCode), {
      assignedClassName: null,
      matchedWish: null,
      unassignedReason: reason,
      assignmentSource: "auto",
    });
  }

  return assignments;
};

module.exports = {
  mulberry32,
  runPlacementAlgorithm,
  computePlacementStats,
};

