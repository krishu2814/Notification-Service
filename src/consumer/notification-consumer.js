const { startConsumer } = require("./event-consumer");
const NotificationService = require("../service/notification-service");

class NotificationConsumer {
  constructor() {
    this.notificationService = new NotificationService();
  }

  async start() {
    // 1. ORDER_CONFIRMED Consumer
    await startConsumer({
      queueName: "notification_order_confirmed_queue",
      routingKey: "ORDER_CONFIRMED",
      handler: async (event) => {
        if (
          !event.orderId ||
          !event.userId ||
          event.event !== "ORDER_CONFIRMED" ||
          event.corruptData
        ) {
          throw new Error("Invalid ORDER_CONFIRMED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleOrderConfirmed(event);
      },
    });

    // 2. ORDER_CANCELLED Consumer
    await startConsumer({
      queueName: "notification_order_cancelled_queue",
      routingKey: "ORDER_CANCELLED",
      handler: async (event) => {
        if (
          !event.orderId ||
          !event.userId ||
          event.event !== "ORDER_CANCELLED" ||
          event.corruptData
        ) {
          throw new Error("Invalid ORDER_CANCELLED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleOrderCancelled(event);
      },
    });

    // 3. PAYMENT_FAILED Consumer
    await startConsumer({
      queueName: "notification_payment_failed_queue",
      routingKey: "PAYMENT_FAILED",
      handler: async (event) => {
        if (
          !event.orderId ||
          !event.userId ||
          event.event !== "PAYMENT_FAILED" ||
          event.corruptData
        ) {
          throw new Error("Invalid PAYMENT_FAILED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handlePaymentFailed(event);
      },
    });

    // 4. ORDER_DELIVERED Consumer
    await startConsumer({
      queueName: "notification_order_delivered_queue",
      routingKey: "ORDER_DELIVERED",
      handler: async (event) => {
        if (!event.orderId || !event.userId || event.event !== "ORDER_DELIVERED" || event.corruptData) {
          throw new Error("Invalid ORDER_DELIVERED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleOrderDelivered(event);
      },
    });

    // 5. RETURN_REQUESTED Consumer
    await startConsumer({
      queueName: "notification_return_requested_queue",
      routingKey: "RETURN_REQUESTED",
      handler: async (event) => {
        if (!event.orderId || !event.userId || event.event !== "RETURN_REQUESTED" || event.corruptData) {
          throw new Error("Invalid RETURN_REQUESTED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleReturnRequested(event);
      },
    });

    // 6. REFUND_PROCESSED Consumer
    await startConsumer({
      queueName: "notification_refund_processed_queue",
      routingKey: "REFUND_PROCESSED",
      handler: async (event) => {
        if (!event.orderId || !event.userId || event.event !== "REFUND_PROCESSED" || event.corruptData) {
          throw new Error("Invalid REFUND_PROCESSED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleRefundProcessed(event);
      },
    });

    // 7. REFUND_ESCALATED Consumer
    await startConsumer({
      queueName: "notification_refund_escalated_queue",
      routingKey: "REFUND_ESCALATED",
      handler: async (event) => {
        if (!event.orderId || !event.userId || event.event !== "REFUND_ESCALATED" || event.corruptData) {
          throw new Error("Invalid REFUND_ESCALATED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleRefundEscalated(event);
      },
    });

    // 8. REFUND_DENIED Consumer
    await startConsumer({
      queueName: "notification_refund_denied_queue",
      routingKey: "REFUND_DENIED",
      handler: async (event) => {
        if (!event.orderId || !event.userId || event.event !== "REFUND_DENIED" || event.corruptData) {
          throw new Error("Invalid REFUND_DENIED event: Missing required fields or corrupted payload");
        }
        await this.notificationService.handleRefundDenied(event);
      },
    });

    // 9. INVENTORY_RESTOCKED Consumer (Back-in-Stock Alerts + SSE)
    await startConsumer({
      queueName: "notification_inventory_restocked_queue",
      routingKey: "INVENTORY_RESTOCKED",
      handler: async (event) => {
        if (!event.productId || event.event !== "INVENTORY_RESTOCKED" || event.corruptData) {
          throw new Error("Invalid INVENTORY_RESTOCKED event: Missing productId or corrupted payload");
        }
        await this.notificationService.handleInventoryRestocked(event);
      },
    });

    console.log("[Notification Consumers] All notification queues successfully registered and listening");
  }
}

module.exports = NotificationConsumer;
