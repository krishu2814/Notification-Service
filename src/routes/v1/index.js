const express = require("express");
const NotificationController = require("../../controller/notification-controller");
const authentication = require("../../middleware/authentication");

const router = express.Router();
const notificationController = new NotificationController();

// Notification Streams & Inbox (static paths MUST come before /:id)
router.get(
  "/my-notifications",
  authentication,
  notificationController.getMyNotifications.bind(notificationController),
);

router.get(
  "/stream",
  authentication,
  notificationController.streamNotifications.bind(notificationController),
);

router.post(
  "/restock-alerts",
  authentication,
  notificationController.subscribeRestockAlert.bind(notificationController),
);

router.get(
  "/restock-alerts",
  authentication,
  notificationController.getRestockAlerts.bind(notificationController),
);

router.delete(
  "/restock-alerts/:productId",
  authentication,
  notificationController.unsubscribeRestockAlert.bind(notificationController),
);

router.get(
  "/:id",
  authentication,
  notificationController.getNotificationById.bind(notificationController),
);

module.exports = router;
