const RestockSubscription = require("../model/restock-subscription-model");

class RestockSubscriptionRepository {
  async upsertSubscription({ userId, recipientEmail, productId, productName }) {
    return await RestockSubscription.findOneAndUpdate(
      { userId: String(userId), productId: String(productId) },
      {
        $set: {
          recipientEmail,
          productName: productName || "Product",
          status: "ACTIVE",
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    );
  }

  async getActiveByProductId(productId) {
    return await RestockSubscription.find({
      productId: String(productId),
      status: "ACTIVE",
    });
  }

  async getByUserId(userId) {
    return await RestockSubscription.find({ userId: String(userId) }).sort({
      updatedAt: -1,
    });
  }

  async markNotified(subscriptionId) {
    return await RestockSubscription.findByIdAndUpdate(
      subscriptionId,
      {
        $set: {
          status: "NOTIFIED",
          lastNotifiedAt: new Date(),
        },
      },
      { new: true },
    );
  }

  async removeSubscription(userId, productId) {
    return await RestockSubscription.findOneAndDelete({
      userId: String(userId),
      productId: String(productId),
    });
  }
}

module.exports = RestockSubscriptionRepository;
