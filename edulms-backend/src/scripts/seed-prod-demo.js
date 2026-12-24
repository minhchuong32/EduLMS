/**
 * Script nạp dữ liệu mẫu (giống bộ dữ liệu Docker local) lên MongoDB Production/Atlas Demo.
 *
 * Quy tắc an toàn bắt buộc:
 * 1. KHÔNG hardcode MONGO_URI hay mật khẩu trong mã nguồn — đọc hoàn toàn từ biến môi trường.
 * 2. Bắt buộc xác nhận 2 lớp: cờ `--confirm-prod-demo` VÀ `ALLOW_PROD_DEMO_SEED=YES`.
 * 3. Bắt buộc `SEED_PASSWORD` tối thiểu 8 ký tự (vì cụm Atlas mở công khai).
 * 4. Mặc định chạy chế độ IDEMPOTENT UPSERT (không xóa dữ liệu hiện có).
 *    Chỉ xóa dữ liệu seed cũ khi truyền thêm cả `--reset --confirm-reset`.
 */

const path = require("path");
const mongoose = require("mongoose");
const { getDatabaseName } = require("../utils/mongoUri");

require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });

const { runMasterSeed } = require("./seed");

async function main() {
  const args = process.argv.slice(2);
  const isDryRun = args.includes("--dry-run");
  const hasConfirmFlag = args.includes("--confirm-prod-demo");
  const hasConfirmEnv = process.env.ALLOW_PROD_DEMO_SEED === "YES";
  const wantReset = args.includes("--reset");
  const hasConfirmReset = args.includes("--confirm-reset");

  const uri = process.env.MONGO_URI || process.env.MONGODB_URI || "";
  const seedPassword = process.env.SEED_PASSWORD || "";

  if (!isDryRun) {
    if (!hasConfirmFlag || !hasConfirmEnv) {
      throw new Error(
        "TỪ CHỐI CHẠY: Cần xác nhận 2 lớp để seed lên production/Atlas:\n" +
        "  1) Đặt biến môi trường ALLOW_PROD_DEMO_SEED=YES\n" +
        "  2) Truyền cờ --confirm-prod-demo"
      );
    }

    if (!uri.trim()) {
      throw new Error("Thiếu biến môi trường MONGO_URI.");
    }

    const dbName = getDatabaseName(uri);
    if (!dbName) {
      throw new Error("MONGO_URI không chứa tên database hợp lệ.");
    }

    if (seedPassword.length < 8) {
      throw new Error(
        "SEED_PASSWORD cho môi trường Atlas/production phải có ít nhất 8 ký tự."
      );
    }

    if (wantReset && !hasConfirmReset) {
      throw new Error(
        "Cờ --reset trên production yêu cầu truyền kèm --confirm-reset để tránh xóa nhầm dữ liệu."
      );
    }

    console.log(`[PROD-DEMO SEED] Mục tiêu database: "${dbName}"`);
  }

  await runMasterSeed({
    uri,
    password: seedPassword,
    dryRun: isDryRun,
    reset: wantReset && hasConfirmReset,
    allowProductionOverride: true,
  });
}

if (require.main === module) {
  main().catch(async (err) => {
    console.error("[PROD-DEMO SEED] LỖI:", err.message || err);
    await mongoose.disconnect().catch(() => { });
    process.exit(1);
  });
}

