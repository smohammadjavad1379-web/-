import React from 'react';

interface InfoPagesProps {
  page: 'contact' | 'faq' | 'terms' | 'privacy';
  onNavigate: (path: string) => void;
}

export const InfoPages: React.FC<InfoPagesProps> = ({ page, onNavigate }) => {
  if (page === 'contact') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <p className="text-xs text-[#8C7B65]">ارتباط با استودیو طراحی و چاپ</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#143D33]">تماس با کارت عروسی برتر</h1>
          <p className="text-base text-[#4E5E57] leading-8">
            تیم طراحی و مشاوره چاپ ما همه‌روزه به‌جز روزهای تعطیل رسمی، از ساعت ۹ صبح تا ۱۸ به‌وقت تهران پاسخ‌گوی سوالات شما درباره نوع کاغذ، زمان‌بندی آماده‌سازی و سفارشی‌سازی متن است.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-2">
            <h2 className="text-sm font-bold text-[#143D33]">نشانی دفتر طراحی و پذیرش</h2>
            <p className="text-sm text-[#4E5E57] leading-7">
              تهران، خیابان شریعتی، بالاتر از میرداماد، کوچه زیبا، پلاک ۱۴، طبقه دوم (مراجعه حضوری با هماهنگی قبلی)
            </p>
          </div>
          <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-2">
            <h2 className="text-sm font-bold text-[#143D33]">تلفن و پشتیبانی سفارش‌ها</h2>
            <p className="text-sm text-[#4E5E57] tabular-nums" dir="ltr">
              021-2280-4500
            </p>
            <p className="text-xs text-[#4E5E57]">ساعات پاسخ‌گویی: شنبه تا پنج‌شنبه ۹ تا ۱۸</p>
          </div>
          <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-2">
            <h2 className="text-sm font-bold text-[#143D33]">پیگیری آنلاین سفارش</h2>
            <p className="text-sm text-[#4E5E57] leading-7">
              برای مشاهده وضعیت طراحی، تایید پیش‌طرح و پاسخ به پیام طراح، وارد حساب کاربری خود شوید.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/account')}
              className="text-xs font-semibold text-[#143D33] underline"
            >
              ورود به حساب و پیگیری سفارش
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (page === 'faq') {
    const items = [
      {
        q: 'چه زمانی پیش از مراسم باید سفارش کارت عروسی را ثبت کنیم؟',
        a: 'پیشنهاد می‌کنیم حداقل ۲۰ تا ۲۵ روز پیش از تاریخ مراسم ثبت سفارش انجام شود تا زمان کافی برای طراحی اختصاصی، بازبینی نمونه طرح توسط شما، چاپ، طلاکوب و ارسال وجود داشته باشد.',
      },
      {
        q: 'آیا متن واردشده در فرم سفارش بدون تغییر چاپ می‌شود؟',
        a: 'بله. متن روی کارت، داخل کارت، نام عروس و داماد، نام میزبانان و علائم نگارشی عیناً طبق ثبت شما نگهداری می‌شود و بدون تأیید صریح شما روی پیش‌طرح نهایی وارد مرحله چاپ نمی‌شود.',
      },
      {
        q: 'چرا برخی کارت‌ها به‌جای قیمت عدد، وضعیت «نیازمند اعلام قیمت» دارند؟',
        a: 'کارت‌های پلکسی خاص، برش لیزری سفارشی یا سفارش‌هایی با متریال ترکیبی، بسته به تیراژ و جزئیات چاپ توسط مدیر فروشگاه قیمت‌گذاری می‌شوند و سپس مبلغ نهایی در حساب شما ثبت می‌گردد.',
      },
      {
        q: 'اگر بعد از مشاهده پیش‌طرح نیاز به تغییر یا اصلاح داشته باشیم چه می‌شود؟',
        a: 'در صفحه پیگیری سفارش، با انتخاب گزینه «درخواست اصلاح»، موارد مورد نظر خود را یادداشت می‌کنید و طراح نسخه جدید طرح را برای تأیید مجدد شما بارگذاری می‌کند.',
      },
    ];

    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-2">
          <p className="text-xs text-[#8C7B65]">راهنمای مشتریان</p>
          <h1 className="font-display text-3xl font-bold text-[#143D33]">سوالات متداول</h1>
        </div>
        <div className="space-y-4">
          {items.map((item) => (
            <div key={item.q} className="bg-white border border-[#E5DDD0] rounded-xl p-6 space-y-2">
              <h2 className="text-base font-bold text-[#142620]">{item.q}</h2>
              <p className="text-sm text-[#4E5E57] leading-7">{item.a}</p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (page === 'terms') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
        <h1 className="font-display text-3xl font-bold text-[#143D33]">قوانین و مقررات سفارش</h1>
        <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 sm:p-8 space-y-4 text-sm text-[#4E5E57] leading-8">
          <p>
            ۱. مسئولیت صحت املایی نام‌ها، تاریخ شمسی، ساعت و آدرس محل مراسم بر عهده سفارش‌دهنده است و تمامی متون دقیقاً مطابق متن ثبت‌شده و پیش‌طرح تأییدشده چاپ می‌شوند.
          </p>
          <p>
            ۲. هیچ سفارشی بدون تأیید نهایی پیش‌طرح توسط مشتری وارد مرحله چاپ نمی‌شود (مگر در موارد استثنایی با درخواست صریح مشتری و ثبت دلیل در پرونده سفارش).
          </p>
          <p>
            ۳. پس از تأیید نهایی پیش‌طرح و ورود به مرحله چاپ، امکان تغییر متن یا لغو سفارش چاپی وجود نخواهد داشت.
          </p>
          <p>
            ۴. در سفارش‌های دارای زمان محدود تا مراسم، اولویت تولید با هماهنگی تلفنی و اعلام زمان تقریبی تحویل اطلاع‌رسانی می‌گردد.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <h1 className="font-display text-3xl font-bold text-[#143D33]">حریم خصوصی و امنیت اطلاعات</h1>
      <div className="bg-white border border-[#E5DDD0] rounded-xl p-6 sm:p-8 space-y-4 text-sm text-[#4E5E57] leading-8">
        <p>
          ۱. شماره موبایل، اطلاعات تماس تحویل‌گیرنده، آدرس منزل و آدرس تالار شما صرفاً برای هماهنگی طراحی، ارسال پیش‌طرح و تحویل مرسوله استفاده می‌شود.
        </p>
        <p>
          ۲. دسترسی به اطلاعات سفارش و فایل‌های پیوستی هر مشتری فقط از طریق نشست احراز هویت‌شده همان حساب کاربری ممکن است و با دانستن شماره سفارش به‌تنهایی قابل مشاهده نیست.
        </p>
        <p>
          ۳. طراحان صرفاً به سفارش‌هایی دسترسی دارند که توسط مدیریت فروشگاه برای طراحی به آن‌ها ارجاع داده شده است.
        </p>
      </div>
    </div>
  );
};
