require("dotenv").config();

const mongoose = require("mongoose");
const { validateEnv } = require("./config/env");
const app = require("./app");
const connectDB = require("./config/db");
const { processDueScheduledAnnouncements } = require("./services/announcement.service");

validateEnv();

// Server entry point
const PORT = process.env.PORT || 5000;
let server;
let announcementScheduler = null;
let isShuttingDown = false;

const shutdown = async (signal) => {
  if (isShuttingDown) return;
  isShuttingDown = true;
  console.log(`${signal} received. Shutting down gracefully...`);

  const forceExitTimer = setTimeout(() => {
    console.error("Forced shutdown after timeout");
    process.exit(1);
  }, 5000);
  forceExitTimer.unref();

  try {
    if (announcementScheduler) {
      clearInterval(announcementScheduler);
      announcementScheduler = null;
    }
    if (server) {
      await new Promise((resolve) => {
        server.close(resolve);
        if (typeof server.closeAllConnections === "function") {
          server.closeAllConnections();
        }
      });
    }
    if (mongoose.connection.readyState !== 0) {
      await mongoose.connection.close();
    }
    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (error) {
    console.error(`Error during shutdown: ${error.message}`);
    process.exit(1);
  }
};

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

const startServer = async () => {
  try {
    await connectDB();

    server = app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });

    // Scheduler nhẹ kiểm tra thông báo hẹn giờ mỗi 60 giây
    announcementScheduler = setInterval(() => {
      processDueScheduledAnnouncements().catch(() => {});
    }, 60 * 1000);
    if (typeof announcementScheduler.unref === "function") {
      announcementScheduler.unref();
    }
  } catch (error) {
    console.error(`Server startup error: ${error.message}`);
    process.exit(1);
  }
};

startServer();
