/**
 * Firebase Cloud Functions — کارت عروسی برتر
 * این فایل برای استقرار روی Firebase Cloud Functions (طرح Blaze) طراحی شده است.
 * قابلیت‌ها:
 * 1. ایجاد اعلان خودکار مدیر هنگام ثبت سفارش جدید در Firestore
 * 2. یادآور زمان‌بندی‌شده روزانه (Scheduled Function) برای بررسی سفارش‌های دارای تاریخ مراسم نزدیک
 */

import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';

initializeApp();
const db = getFirestore();

export const onOrderCreatedNotify = onDocumentCreated(
  {
    document: 'orders/{orderId}',
    region: 'europe-west1',
  },
  async (event) => {
    const data = event.data?.data();
    if (!data) return;

    await db.collection('notifications').add({
      targetScope: 'admin',
      targetUid: 'admin_team',
      orderId: event.params.orderId,
      title: `سفارش جدید ${data.orderNumber}`,
      message: `سفارش جدید به نام ${data.customerName} ثبت شد.`,
      channel: 'in_app',
      deliveryStatus: 'recorded',
      read: false,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
);

export const dailyWeddingDeadlineReminder = onSchedule(
  {
    schedule: 'every day 08:00',
    timeZone: 'Asia/Tehran',
    region: 'europe-west1',
  },
  async () => {
    const activeStatuses = ['new_order', 'needs_info', 'awaiting_quote', 'in_design', 'revision_requested'];
    const snap = await db
      .collection('orders')
      .where('status', 'in', activeStatuses)
      .limit(200)
      .get();

    const batch = db.batch();
    let count = 0;

    for (const docSnap of snap.docs) {
      const order = docSnap.data();
      if (!order.weddingDateIso) continue;
      const daysRemaining = Math.ceil((new Date(order.weddingDateIso).getTime() - Date.now()) / 86400000);
      if (daysRemaining >= 0 && daysRemaining <= 10) {
        const ref = db.collection('notifications').doc();
        batch.set(ref, {
          targetScope: 'admin',
          targetUid: 'admin_team',
          orderId: docSnap.id,
          title: `هشدار نزدیکی مراسم (${order.orderNumber})`,
          message: `فقط ${daysRemaining} روز تا تاریخ مراسم سفارش ${order.orderNumber} باقی مانده است.`,
          channel: 'in_app',
          deliveryStatus: 'recorded',
          read: false,
          createdAt: FieldValue.serverTimestamp(),
        });
        count++;
      }
    }

    if (count > 0) {
      await batch.commit();
    }
  }
);
