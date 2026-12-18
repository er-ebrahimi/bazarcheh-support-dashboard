import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Clock,
  Headphones,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { analyze } from './api';
import type { AnalyzeResult, AttentionRow } from './types';
import { businessMinutesLeft } from './businessTime';
import { Badge } from '@/components/ui/badge';
import UploadForm from './components/UploadForm';
import SummaryTiles from './components/SummaryTiles';
import CategoryBreakdown from './components/CategoryBreakdown';
import AttentionList from './components/AttentionList';
import MessagesTable from './components/MessagesTable';

const STEPS = [
  {
    icon: Upload,
    title: 'بارگذاری خروجی',
    text: 'فایل CSV پیام‌های پشتیبانی را انتخاب کنید تا تحلیل شروع شود.',
  },
  {
    icon: Clock,
    title: 'محاسبه زمان کاری',
    text: 'فقط ساعت‌های کاری تهران؛ پنجشنبه، جمعه و تعطیلات رسمی حساب نمی‌شوند.',
  },
  {
    icon: ShieldCheck,
    title: 'پاسخ ایمن',
    text: 'پیش‌نویس پاسخ فقط با کلیک شما ساخته می‌شود و هرگز وعده مالی یا تاریخ نمی‌دهد.',
  },
];

export default function App() {
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [runId, setRunId] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleSubmit(file: File, now?: string) {
    setResult(null);
    setLoading(true);
    setError(null);
    try {
      const data = await analyze(file, now);
      setResult(data);
      setNowMs(Date.now());
      setRunId((value) => value + 1);
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const attentionRows: AttentionRow[] = (result?.attention ?? [])
    .map((item) => ({
      ...item,
      minutes_left: businessMinutesLeft(item.received_at, nowMs),
    }))
    .sort(
      (a, b) =>
        a.minutes_left - b.minutes_left ||
        a.message_id.localeCompare(b.message_id),
    );
  const overdueCount = attentionRows.filter(
    (row) => row.minutes_left <= 0,
  ).length;
  const urgentCount = result
    ? Array.isArray(result.attention)
      ? overdueCount
      : result.urgent_message_ids.length
    : 0;

  return (
    <div dir="rtl" className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-card/80 backdrop-blur supports-[backdrop-filter]:bg-card/70">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground shadow-sm">
              <Headphones className="size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-extrabold tracking-tight sm:text-xl">
                داشبورد پشتیبانی بازارچه
              </h1>
              <p className="hidden text-xs text-muted-foreground sm:block">
                پایش پیام‌ها، تعهد پاسخ و پیش‌نویس‌های ایمن
              </p>
            </div>
          </div>
          <Badge
            variant="secondary"
            className="hidden gap-1.5 px-2.5 py-1 text-[11px] sm:inline-flex"
          >
            <Clock className="size-3.5" />
            شنبه تا چهارشنبه، ۹ تا ۱۷
          </Badge>
        </div>
      </header>

      <main dir="rtl" className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <UploadForm onSubmit={handleSubmit} loading={loading} />

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl border border-destructive/25 bg-destructive/5 px-4 py-3 text-sm text-destructive"
          >
            <AlertCircle className="size-4 shrink-0" />
            <p>{error}</p>
          </div>
        )}

        {!result && !error && (
          <section className="grid gap-4 sm:grid-cols-3">
            {STEPS.map((step) => (
              <div
                key={step.title}
                className="rounded-2xl border border-border/70 bg-card/75 p-5 shadow-sm backdrop-blur"
              >
                <div className="mb-3 grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
                  <step.icon className="size-4" />
                </div>
                <h2 className="text-sm font-semibold">{step.title}</h2>
                <p className="mt-1.5 text-xs leading-6 text-muted-foreground">
                  {step.text}
                </p>
              </div>
            ))}
          </section>
        )}

        {result && (
          <>
            <SummaryTiles
              total={result.total_unique_messages}
              urgent={urgentCount}
            />
            <div className="grid items-start gap-6 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <AttentionList key={runId} rows={attentionRows} />
              </div>
              <div className="lg:col-span-4">
                <CategoryBreakdown
                  counts={result.category_counts}
                  total={result.total_unique_messages}
                />
              </div>
            </div>
            <MessagesTable messages={result.messages} />
          </>
        )}
      </main>
    </div>
  );
}
