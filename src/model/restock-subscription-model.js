const mongoose = require("mongoose");

const restockSubscriptionSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      index: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
    },
    productId: {
      type: String,
      required: true,
      index: true,
    },
    productName: {
      type: String,
      default: "Product",
      trim: true,
    },
    status: {
      type: String,
      enum: ["ACTIVE", "NOTIFIED"],
      default: "ACTIVE",
      index: true,
    },
    lastNotifiedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true },
);

restockSubscriptionSchema.index({ userId: 1, productId: 1 }, { unique: true });
restockSubscriptionSchema.index({ productId: 1, status: 1 });

const RestockSubscription = mongoose.model(
  "RestockSubscription",
  restockSubscriptionSchema,
);

module.exports = RestockSubscription;
