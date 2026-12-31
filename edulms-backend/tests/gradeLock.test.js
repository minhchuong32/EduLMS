const GradeLock = require("../src/models/GradeLock");
const { lockMatchesContext } = require("../src/services/gradeLock.service");

describe("Phạm vi khóa điểm", () => {
  const context = { classId: "class-a", gradeLevel: 10, academicYear: "2025-2026" };
  test("chỉ áp dụng cho lớp, khối và năm học tương ứng", () => {
    expect(lockMatchesContext({ scope: "class", classId: "class-a" }, context)).toBe(true);
    expect(lockMatchesContext({ scope: "class", classId: "class-b" }, context)).toBe(false);
    expect(lockMatchesContext({ scope: "grade", gradeLevel: 11 }, context)).toBe(false);
    expect(lockMatchesContext({ scope: "grade", gradeLevel: 10 }, context)).toBe(true);
    expect(lockMatchesContext({ scope: "school", academicYear: "2026-2027" }, context)).toBe(false);
    expect(lockMatchesContext({ scope: "school" }, context)).toBe(true);
  });

  test("lịch khóa bắt đầu và kết thúc đúng thời điểm", () => {
    const lock = new GradeLock({
      semester: "HK1", lockAt: new Date("2026-01-01T00:00:00Z"),
      unlockAt: new Date("2026-01-02T00:00:00Z"),
    });
    expect(lock.isCurrentlyLocked(new Date("2025-12-31T23:59:59Z"))).toBe(false);
    expect(lock.isCurrentlyLocked(new Date("2026-01-01T00:00:00Z"))).toBe(true);
    expect(lock.isCurrentlyLocked(new Date("2026-01-02T00:00:00Z"))).toBe(false);
  });
});
