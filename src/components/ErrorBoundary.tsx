import React from 'react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      errorMessage: error.message || 'خطای غیرمنتظره‌ای در نمایش صفحه رخ داد.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('UI ErrorBoundary caught error:', error, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#FBF8F3] p-6" dir="rtl">
          <div className="max-w-md w-full bg-white border border-[#E6DFD3] rounded-xl p-6 text-right space-y-4">
            <h2 className="text-lg font-bold text-[#143D33]">خطایی در بارگذاری رخ داد</h2>
            <p className="text-sm text-[#4B5550] leading-7">{this.state.errorMessage}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 bg-[#143D33] text-[#FBF8F3] rounded-lg text-sm font-medium hover:bg-[#1B4D3E] transition-colors"
              >
                بارگذاری مجدد صفحه
              </button>
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/';
                }}
                className="px-4 py-2 border border-[#D8CFC0] text-[#142620] rounded-lg text-sm font-medium hover:bg-[#F4EDE2] transition-colors"
              >
                بازگشت به صفحه اصلی
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
