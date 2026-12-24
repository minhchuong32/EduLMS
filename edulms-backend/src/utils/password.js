const os = require("os");
const { Worker } = require("worker_threads");
const bcrypt = require("bcryptjs");

const BCRYPT_MODULE_PATH = require.resolve("bcryptjs");

/**
 * Mã hóa mật khẩu plain text với bcrypt
 * @param {string} password Mật khẩu thô
 * @param {number} saltRounds Độ phức tạp salt (mặc định 10, tối thiểu 10)
 * @returns {Promise<string>} Mật khẩu đã hash
 */
const hashPassword = async (password, saltRounds = 10) => {
  const rounds = Math.max(10, Number(saltRounds) || 10);
  const salt = await bcrypt.genSalt(rounds);
  return await bcrypt.hash(password, salt);
};

/**
 * Mã hóa hàng loạt mật khẩu bằng worker_threads giới hạn concurrency (giữ bcrypt cost >= 10)
 * @param {string[]} passwords Danh sách mật khẩu thô
 * @param {number} saltRounds Độ phức tạp salt (mặc định 10, tối thiểu 10)
 * @returns {Promise<string[]>} Mảng mật khẩu đã hash theo đúng thứ tự
 */
const hashPasswordsBatch = async (passwords, saltRounds = 10) => {
  if (!Array.isArray(passwords) || passwords.length === 0) return [];
  const rounds = Math.max(10, Number(saltRounds) || 10);

  if (passwords.length <= 4) {
    return Promise.all(passwords.map((pw) => hashPassword(pw, rounds)));
  }

  const cpuCount = Array.isArray(os.cpus()) ? os.cpus().length : 4;
  const workerCount = Math.max(1, Math.min(cpuCount, 6, passwords.length));
  const chunkSize = Math.ceil(passwords.length / workerCount);

  const workerScript = `
    const { parentPort, workerData } = require("worker_threads");
    const bcrypt = require(workerData.bcryptPath);
    const results = workerData.passwords.map((pw) => {
      const salt = bcrypt.genSaltSync(workerData.rounds);
      return bcrypt.hashSync(pw, salt);
    });
    parentPort.postMessage(results);
  `;

  const jobs = [];
  for (let i = 0; i < passwords.length; i += chunkSize) {
    const slice = passwords.slice(i, i + chunkSize);
    jobs.push(
      new Promise((resolve, reject) => {
        const worker = new Worker(workerScript, {
          eval: true,
          workerData: {
            bcryptPath: BCRYPT_MODULE_PATH,
            passwords: slice,
            rounds,
          },
        });
        worker.once("message", resolve);
        worker.once("error", reject);
        worker.once("exit", (code) => {
          if (code !== 0) {
            reject(new Error(`Password hash worker exited with code ${code}`));
          }
        });
      })
    );
  }

  const chunkResults = await Promise.all(jobs);
  return chunkResults.flat();
};

/**
 * So sánh mật khẩu thô với chuỗi hash trong database
 * @param {string} password Mật khẩu nhập vào
 * @param {string} hashedPassword Mật khẩu lưu trong CSDL
 * @returns {Promise<boolean>}
 */
const comparePassword = async (password, hashedPassword) => {
  return await bcrypt.compare(password, hashedPassword);
};

module.exports = {
  hashPassword,
  hashPasswordsBatch,
  comparePassword,
};
