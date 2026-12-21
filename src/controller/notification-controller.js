const NotificationService = require("../service/notification-service");
const sseHub = require("../utils/sse-hub");
const { UnauthorizedError, ForbiddenError, NotFoundError, BadRequestError } = require("../utils/errors/app-error");

class NotificationController {
  constructor() {
    this.notificationService = new NotificationService();
  }

  async getMyNotifications(req, res, next) {
    try {
      const userId = req.user?.id || req.user?.userId;
      if (!userId) {
        return next(new UnauthorizedError("User ID not found in token"));
      }

      const notifications = await this.notificationService.getUserNotifications(userId);

      return res.status(200).json({
        success: true,
        data: notifications,
        message: "Notifications fetched successfully",
        error: {},
      });
    } catch (error) {
      return next(error);
    }
  }

  async streamNotifications(req, res, next) {
    try {
      const userId = req.user?.id || req.user?.userId || req.user?._id;
      if (!userId) {
        return next(new UnauthorizedError("User ID not found in token"));
      }

      res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.setHeader("X-Accel-Buffering", "no");
      if (typeof res.flushHeaders === "function") {
        res.flushHeaders();
      }

      sseHub.subscribe(String(userId), res, req);
    } catch (error) {
      return next(error);
    }
  }

  async subscribeRestockAlert(req, res, next) {
    try {
      const userId = req.user?.id || req.user?.userId || req.user?._id;
      if (!userId) {
        return next(new UnauthorizedError("User ID not found in token"));
      }

      const { productId, productName } = req.body || {};
      if (!productId || !String(productId).trim()) {
        return next(new BadRequestError("productId is required"));
      }

      const subscription = await this.notificationService.subscribeRestockAlert({
        userId: String(userId),
        recipientEmail: req.user?.email || req.headers["x-user-email"],
        productId: String(productId).trim(),
        productName: productName ? String(productName).trim() : undefined,
      });

      return res.status(201).json({
        success: true,
        data: subscription,
        message: "Subscribed to back-in-stock alerts",
        error: {},
      });
    } catch (error) {
      return next(error);
    }
  }

  async getRestockAlerts(req, res, next) {
    try {
      const userId = req.user?.id || req.user?.userId || req.user?._id;
      if (!userId) {
        return next(new UnauthorizedError("User ID not found in token"));
      }

      const subscriptions = await this.notificationService.getRestockAlerts(String(userId));
      return res.status(200).json({
        success: true,
        data: subscriptions,
        message: "Restock alert subscriptions fetched successfully",
        error: {},
      });
    } catch (error) {
      return next(error);
    }
  }

  async unsubscribeRestockAlert(req, res, next) {
    try {
      const userId = req.user?.id || req.user?.userId || req.user?._id;
      if (!userId) {
        return next(new UnauthorizedError("User ID not found in token"));
      }

      const { productId } = req.params;
      await this.notificationService.unsubscribeRestockAlert(String(userId), String(productId));

      return res.status(200).json({
        success: true,
        data: { productId },
        message: "Restock alert subscription removed",
        error: {},
      });
    } catch (error) {
      return next(error);
    }
  }

  async getNotificationById(req, res, next) {
    try {
      const { id } = req.params;
      const userId = req.user?.id || req.user?.userId || req.user?._id;
      const userRole = req.user?.role;
      const notification = await this.notificationService.getNotificationById(id);

      if (!notification) {
        return next(new NotFoundError("Notification not found"));
      }

      if (userRole !== "admin" && String(notification.userId) !== String(userId)) {
        return next(new ForbiddenError("Unauthorized: You do not have permission to view this notification"));
      }

      return res.status(200).json({
        success: true,
        data: notification,
        message: "Notification fetched successfully",
        error: {},
      });
    } catch (error) {
      return next(error);
    }
  }
}

module.exports = NotificationController;
