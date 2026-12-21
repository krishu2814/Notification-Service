const NotificationRepository = require("../repository/notification-repository");
const RestockSubscriptionRepository = require("../repository/restock-subscription-repository");
const { createTransporter } = require("../config/emailConfig");
const { EMAIL_FROM } = require("../config/serverConfig");
const defaultSseHub = require("../utils/sse-hub");

const formatMoney = (amount, currency = "INR") => {
  const code = String(currency || "INR").toUpperCase();
  const symbol = code === "INR" ? "₹" : code === "USD" ? "$" : `${code} `;
  return `${symbol}${Number(amount || 0).toFixed(2)}`;
};

class NotificationService {
  constructor({
    notificationRepository,
    restockSubscriptionRepository,
    sseHub,
    transporterFactory,
  } = {}) {
    this.notificationRepository = notificationRepository || new NotificationRepository();
    this.restockSubscriptionRepository =
      restockSubscriptionRepository || new RestockSubscriptionRepository();
    this.sseHub = sseHub || defaultSseHub;
    this.transporterFactory = transporterFactory || createTransporter;
  }

  /**
   * Helper to dispatch email, persist notification log, and push live SSE frames.
   */
  async _dispatchAndLog({
    userId,
    orderId,
    productId,
    recipientEmail,
    recipientPhone,
    type,
    subject,
    htmlContent,
    correlationId,
    metadata = {},
  }) {
    const notification = await this.notificationRepository.createNotification({
      userId,
      orderId,
      productId,
      recipientEmail,
      recipientPhone,
      channel: "EMAIL",
      type,
      subject,
      content: htmlContent,
      status: "PENDING",
      correlationId,
      metadata,
    });

    try {
      const transporter = await this.transporterFactory();
      await transporter.sendMail({
        from: EMAIL_FROM,
        to: recipientEmail,
        subject,
        html: htmlContent,
      });

      const updated = await this.notificationRepository.updateNotificationStatus(
        notification._id,
        "SENT",
      );

      const finalDoc = updated || notification;
      try {
        this.sseHub.publish(String(userId), "notification", {
          _id: finalDoc._id,
          userId: String(userId),
          orderId: finalDoc.orderId,
          productId: finalDoc.productId || productId,
          type: finalDoc.type || type,
          subject: finalDoc.subject || subject,
          content: finalDoc.content || htmlContent,
          createdAt: finalDoc.createdAt || new Date().toISOString(),
          metadata,
        });
      } catch (sseErr) {
        console.warn("[Notification Service] SSE broadcast warning:", sseErr.message);
      }

      console.log(
        `[${correlationId || "corr_unknown"}] [Notification Service] Dispatched ${type} notification for User ${userId} (Order=${orderId || "N/A"}, Product=${productId || "N/A"})`,
      );

      return finalDoc;
    } catch (err) {
      console.error(
        `[${correlationId || "corr_unknown"}] [Notification Service Error] Failed to send email to ${recipientEmail}:`,
        err.message,
      );

      await this.notificationRepository.updateNotificationStatus(
        notification._id,
        "FAILED",
        err.message,
      );

      throw err;
    }
  }

  /**
   * Handles ORDER_CONFIRMED event.
   */
  async handleOrderConfirmed(event) {
    const { orderId, userId, userEmail, totalAmount, deliveryAddress, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `🎉 Order Confirmed! [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #16a34a; margin: 0; font-size: 24px;">✅ Order Confirmed!</h1>
          <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Thank you for shopping with us.</p>
        </div>
        <div style="background: #f8fafc; padding: 16px; border-radius: 6px; margin-bottom: 20px;">
          <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> <span style="color: #0f172a;">${orderId}</span></p>
          <p style="margin: 6px 0; color: #334155;"><strong>Total Amount:</strong> <span style="color: #16a34a; font-weight: bold;">$${Number(totalAmount || 0).toFixed(2)}</span></p>
          <p style="margin: 6px 0; color: #334155;"><strong>Delivery Address:</strong> ${deliveryAddress || "Standard Address"}</p>
          <p style="margin: 6px 0; color: #334155;"><strong>Status:</strong> <span style="background: #dcfce7; color: #15803d; padding: 2px 8px; border-radius: 4px; font-weight: 600;">CONFIRMED</span></p>
        </div>
        <p style="color: #64748b; font-size: 13px; line-height: 1.5;">Your package is being prepared at our fulfillment center and will be dispatched shortly.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">Trace ID: ${correlationId || "N/A"} • Distributed Ecommerce Platform</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "ORDER_CONFIRMED",
      subject,
      htmlContent,
      correlationId,
      metadata: { totalAmount, deliveryAddress, eventTimestamp: event.timestamp },
    });
  }

  /**
   * Handles ORDER_CANCELLED event.
   */
  async handleOrderCancelled(event) {
    const { orderId, userId, userEmail, reason, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `⚠️ Order Cancelled [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #dc2626; margin: 0; font-size: 24px;">⚠️ Order Cancelled</h1>
          <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Your order has been cancelled and any reserved items released.</p>
        </div>
        <div style="background: #fef2f2; padding: 16px; border-radius: 6px; margin-bottom: 20px; border-left: 4px solid #ef4444;">
          <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
          <p style="margin: 6px 0; color: #991b1b;"><strong>Reason:</strong> ${reason || "Payment declined or unfulfilled reservation"}</p>
          <p style="margin: 6px 0; color: #334155;"><strong>Status:</strong> <span style="background: #fee2e2; color: #b91c1c; padding: 2px 8px; border-radius: 4px; font-weight: 600;">CANCELLED</span></p>
        </div>
        <p style="color: #64748b; font-size: 13px;">If you were charged, a full refund has been initiated to your original payment method.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">Trace ID: ${correlationId || "N/A"} • Distributed Ecommerce Platform</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "ORDER_CANCELLED",
      subject,
      htmlContent,
      correlationId,
      metadata: { reason, eventTimestamp: event.timestamp },
    });
  }

  /**
   * Handles PAYMENT_FAILED event.
   */
  async handlePaymentFailed(event) {
    const { orderId, userId, userEmail, amount, reason, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `❌ Payment Failed [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <div style="text-align: center; margin-bottom: 24px;">
          <h1 style="color: #ea580c; margin: 0; font-size: 24px;">❌ Payment Failed</h1>
          <p style="color: #64748b; font-size: 14px; margin-top: 4px;">We could not process your payment for this transaction.</p>
        </div>
        <div style="background: #fff7ed; padding: 16px; border-radius: 6px; margin-bottom: 20px; border-left: 4px solid #f97316;">
          <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
          <p style="margin: 6px 0; color: #334155;"><strong>Amount:</strong> $${Number(amount || 0).toFixed(2)}</p>
          <p style="margin: 6px 0; color: #c2410c;"><strong>Decline Reason:</strong> ${reason || "Card authorization declined"}</p>
        </div>
        <p style="color: #64748b; font-size: 13px;">Please check your payment method and retry the checkout process.</p>
        <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="color: #94a3b8; font-size: 11px; text-align: center; margin: 0;">Trace ID: ${correlationId || "N/A"} • Distributed Ecommerce Platform</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "PAYMENT_FAILED",
      subject,
      htmlContent,
      correlationId,
      metadata: { amount, reason, eventTimestamp: event.timestamp },
    });
  }

  async getUserNotifications(userId) {
    return await this.notificationRepository.getNotificationsByUserId(userId);
  }

  /**
   * Handles ORDER_DELIVERED event.
   */
  async handleOrderDelivered(event) {
    const { orderId, userId, userEmail, deliveredAt, trackingNumber, totalAmount, currency, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `📦 Order Delivered [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <h1 style="color: #0284c7; margin: 0 0 12px; font-size: 22px;">📦 Your Order Has Been Delivered</h1>
        <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Delivered At:</strong> ${deliveredAt || new Date().toISOString()}</p>
        ${trackingNumber ? `<p style="margin: 6px 0; color: #334155;"><strong>Tracking #:</strong> ${trackingNumber}</p>` : ""}
        <p style="margin: 6px 0; color: #334155;"><strong>Total:</strong> ${formatMoney(totalAmount, currency)}</p>
        <p style="color: #64748b; font-size: 13px;">Return eligibility begins from your delivery timestamp.</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "ORDER_DELIVERED",
      subject,
      htmlContent,
      correlationId,
      metadata: { deliveredAt, trackingNumber, totalAmount, currency, eventTimestamp: event.timestamp },
    });
  }

  /**
   * Handles RETURN_REQUESTED event.
   */
  async handleReturnRequested(event) {
    const { returnId, orderId, userId, userEmail, originalAmount, currency, reason, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `↩️ Return Request Received [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <h1 style="color: #4f46e5; margin: 0 0 12px; font-size: 22px;">↩️ Return Request Received</h1>
        <p style="margin: 6px 0; color: #334155;"><strong>Return ID:</strong> ${returnId || "N/A"}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Amount:</strong> ${formatMoney(originalAmount, currency)}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Reason:</strong> ${reason || "Customer return"}</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "RETURN_REQUESTED",
      subject,
      htmlContent,
      correlationId,
      metadata: { returnId, originalAmount, currency, reason, eventTimestamp: event.timestamp },
    });
  }

  /**
   * Handles REFUND_PROCESSED event.
   */
  async handleRefundProcessed(event) {
    const {
      returnId,
      orderId,
      userId,
      userEmail,
      refundAmount,
      currency,
      refundType,
      refundTransactionId,
      paymentGateway,
      correlationId,
    } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `💸 Refund Processed [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <h1 style="color: #16a34a; margin: 0 0 12px; font-size: 22px;">💸 Refund Processed</h1>
        <p style="margin: 6px 0; color: #334155;"><strong>Return ID:</strong> ${returnId || "N/A"}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Refund Amount:</strong> ${formatMoney(refundAmount, currency)} (${refundType || "FULL"})</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Transaction ID:</strong> ${refundTransactionId || "N/A"}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Gateway:</strong> ${paymentGateway || "Original_Payment"}</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "REFUND_PROCESSED",
      subject,
      htmlContent,
      correlationId,
      metadata: {
        returnId,
        refundAmount,
        currency,
        refundType,
        refundTransactionId,
        paymentGateway,
        eventTimestamp: event.timestamp,
      },
    });
  }

  /**
   * Handles REFUND_ESCALATED event.
   */
  async handleRefundEscalated(event) {
    const { returnId, orderId, userId, userEmail, computedAmount, currency, reasonCode, summary, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `⏳ Refund Under Specialist Review [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <h1 style="color: #d97706; margin: 0 0 12px; font-size: 22px;">⏳ Refund Request Under Review</h1>
        <p style="margin: 6px 0; color: #334155;"><strong>Ticket ID:</strong> ${returnId || "N/A"}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Evaluated Amount:</strong> ${formatMoney(computedAmount, currency)}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Reason Code:</strong> ${reasonCode || "MANUAL_REVIEW"}</p>
        <p style="color: #64748b; font-size: 13px;">${summary || "Our support team will review your request within 24 business hours."}</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "REFUND_ESCALATED",
      subject,
      htmlContent,
      correlationId,
      metadata: { returnId, computedAmount, currency, reasonCode, summary, eventTimestamp: event.timestamp },
    });
  }

  /**
   * Handles REFUND_DENIED event.
   */
  async handleRefundDenied(event) {
    const { returnId, orderId, userId, userEmail, computedAmount, currency, reasonCode, summary, correlationId } = event;
    const email = userEmail || `${userId}@ecommerce-customer.com`;
    const subject = `ℹ️ Refund Request Declined [Order #${orderId || "N/A"}]`;

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
        <h1 style="color: #dc2626; margin: 0 0 12px; font-size: 22px;">Refund Request Declined</h1>
        <p style="margin: 6px 0; color: #334155;"><strong>Ticket ID:</strong> ${returnId || "N/A"}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Order ID:</strong> ${orderId}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Amount:</strong> ${formatMoney(computedAmount, currency)}</p>
        <p style="margin: 6px 0; color: #334155;"><strong>Policy Reason:</strong> ${reasonCode || "POLICY_INELIGIBLE"}</p>
        <p style="color: #64748b; font-size: 13px;">${summary || "This request does not meet our return and refund policy criteria."}</p>
      </div>
    `;

    return await this._dispatchAndLog({
      userId: String(userId || "guest"),
      orderId: String(orderId),
      recipientEmail: email,
      type: "REFUND_DENIED",
      subject,
      htmlContent,
      correlationId,
      metadata: { returnId, computedAmount, currency, reasonCode, summary, eventTimestamp: event.timestamp },
    });
  }

  async getNotificationById(id) {
    return await this.notificationRepository.getNotificationById(id);
  }

  async subscribeRestockAlert({ userId, recipientEmail, productId, productName }) {
    if (!productId) {
      throw new Error("productId is required to subscribe to restock alerts");
    }
    return await this.restockSubscriptionRepository.upsertSubscription({
      userId: String(userId),
      recipientEmail: recipientEmail || `${userId}@ecommerce-customer.com`,
      productId: String(productId),
      productName: productName || "Product",
    });
  }

  async getRestockAlerts(userId) {
    return await this.restockSubscriptionRepository.getByUserId(String(userId));
  }

  async unsubscribeRestockAlert(userId, productId) {
    return await this.restockSubscriptionRepository.removeSubscription(
      String(userId),
      String(productId),
    );
  }

  /**
   * Handles INVENTORY_RESTOCKED event emitted when stock rises from <= 0 to > 0.
   * Notifies all active subscribers via Notification DB, email transport, and real-time SSE.
   */
  async handleInventoryRestocked(event) {
    const productId = String(event?.productId || "");
    if (!productId) {
      throw new Error("Invalid INVENTORY_RESTOCKED event: missing productId");
    }

    const activeSubs = await this.restockSubscriptionRepository.getActiveByProductId(productId);
    if (!Array.isArray(activeSubs) || activeSubs.length === 0) {
      return { notifiedCount: 0, productId };
    }

    let notifiedCount = 0;
    for (const sub of activeSubs) {
      const label = sub.productName || `Item ${productId.slice(-6)}`;
      const available = Number(event.newAvailable ?? event.quantity ?? 1);
      const subject = `🔔 Back in Stock: ${label}`;
      const htmlContent = `
        <div style="font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 8px; background: #ffffff;">
          <h1 style="color: #059669; margin: 0 0 12px; font-size: 22px;">🔔 Good News! Your Saved Item Is Restocked</h1>
          <p style="margin: 6px 0; color: #334155;"><strong>Product:</strong> ${label}</p>
          <p style="margin: 6px 0; color: #334155;"><strong>Available Units:</strong> ${available}</p>
          <p style="margin: 6px 0; color: #334155;"><strong>Trigger:</strong> ${event.source || "RESTOCK"}</p>
          <p style="color: #64748b; font-size: 13px;">Stock is live now on NexStore. Place your order before stock sells out again.</p>
        </div>
      `;

      await this._dispatchAndLog({
        userId: String(sub.userId),
        productId,
        recipientEmail: sub.recipientEmail || `${sub.userId}@ecommerce-customer.com`,
        type: "BACK_IN_STOCK",
        subject,
        htmlContent,
        correlationId: event.correlationId,
        metadata: {
          productId,
          productName: label,
          newAvailable: available,
          source: event.source || "RESTOCK",
          eventTimestamp: event.timestamp,
        },
      });

      await this.restockSubscriptionRepository.markNotified(sub._id);

      try {
        this.sseHub.publish(String(sub.userId), "restock", {
          productId,
          productName: label,
          newAvailable: available,
          source: event.source || "RESTOCK",
          timestamp: new Date().toISOString(),
        });
      } catch {
        // Non-fatal if client has no open stream
      }

      notifiedCount += 1;
    }

    return { notifiedCount, productId };
  }
}

module.exports = NotificationService;
