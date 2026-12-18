import { useEffect, useState } from 'react';
import { analyze } from './api';
import type { AnalyzeResult, AttentionRow } from './types';
import { businessMinutesLeft } from './businessTime';
import UploadForm from './components/UploadForm';
import SummaryTiles from './components/SummaryTiles';
import CategoryBreakdown from './components/CategoryBreakdown';
import AttentionList from './components/AttentionList';
import MessagesTable from './components/MessagesTable';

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
    <main dir="rtl" className="container">
      <h1>داشبورد پشتیبانی بازارچه</h1>
      <p className="muted">
        فایل خروجی پیام‌های پشتیبانی را بارگذاری کنید تا موارد نیازمند توجه را
        ببینید.
      </p>
      <UploadForm onSubmit={handleSubmit} loading={loading} />
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {result && (
        <>
          <SummaryTiles
            total={result.total_unique_messages}
            urgent={urgentCount}
          />
          <CategoryBreakdown
            counts={result.category_counts}
            total={result.total_unique_messages}
          />
          <AttentionList key={runId} rows={attentionRows} />
          <MessagesTable messages={result.messages} />
        </>
      )}
    </main>
  );
}
